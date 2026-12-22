// Shared Playwright e2e harness (LMS-2, ADR-0001). CommonJS so require('playwright')
// resolves through the global NODE_PATH install. Owned by QA (T4): other spec files
// import it; if they need an extra helper they define it locally.
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURE_VIDEO = path.join(__dirname, 'fixtures', 'sample.mp4');

/** Demo accounts seeded by server/db.js. */
const USERS = {
  admin: { email: 'admin@lms.local', password: 'admin123', name: 'Ada Admin' },
  instructor: { email: 'instructor@lms.local', password: 'instructor123', name: 'Ian Instructor' },
  manager: { email: 'manager@lms.local', password: 'manager123', name: 'Maya Manager' },
  learner: { email: 'learner@lms.local', password: 'learner123', name: 'Leo Learner' },
  lina: { email: 'lina@lms.local', password: 'learner123', name: 'Lina Lee' },
};

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function waitForServer(base, child, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`LMS server exited early with code ${child.exitCode}`);
    try {
      const r = await fetch(base + '/api/health');
      if (r.status === 200) return;
      // Fallback until LMS-1's /api/health exists: any HTTP answer from /api/me means "up".
      if (r.status === 404) { await (await fetch(base + '/api/me')).text(); return; }
    } catch { /* not listening yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('LMS server did not become ready in time');
}

/*
 * No orphan servers (T20). A spec file's `after` hook does not run when the test process is killed
 * (runner SIGTERM/SIGINT, CI or agent timeout, SIGKILL, crash), and the server child then lives on
 * with parent PID 1. Two layers stop that:
 *  1. Parent-death watchdog, preloaded into the server process with --import (server/ is untouched):
 *     the server's stdin is a pipe from this process, and the OS closes it however this process
 *     dies (even SIGKILL), so the server sees EOF and exits.
 *  2. In this process: on 'exit' and on SIGINT/SIGTERM/SIGHUP, SIGKILL every live server we started,
 *     then let the signal take its normal course.
 */
const PARENT_WATCHDOG = 'data:text/javascript,' + encodeURIComponent(
  "process.stdin.on('end',()=>process.exit(0));process.stdin.on('error',()=>process.exit(0));process.stdin.resume();");
const liveServers = new Set();
const killAll = () => { for (const c of liveServers) { try { c.kill('SIGKILL'); } catch { /* already gone */ } } liveServers.clear(); };
let hooksInstalled = false;
function installExitHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  process.on('exit', killAll);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.once(sig, () => { killAll(); process.kill(process.pid, sig); });
  }
}

/**
 * Start the LMS on a free port with a fresh temp database (never the repo data.db).
 * Returns { base, port, dbFile, stop, logs, pid }.
 */
async function startServer() {
  installExitHooks();
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lms-e2e-'));
  const dbFile = path.join(dir, 'e2e.db');
  const logs = [];
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', `--import=${PARENT_WATCHDOG}`, 'server/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), LMS_DB: dbFile },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  liveServers.add(child);
  child.once('exit', () => liveServers.delete(child));
  child.stdin.on('error', () => {});   // EPIPE if the server dies first: nothing to report
  child.stdout.on('data', d => logs.push(String(d)));
  child.stderr.on('data', d => logs.push(String(d)));
  const base = `http://127.0.0.1:${port}`;
  try { await waitForServer(base, child); }
  catch (e) { child.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); e.message += '\n' + logs.join(''); throw e; }
  const stop = async () => {
    if (child.exitCode === null) {
      const exited = new Promise(r => child.once('exit', r));
      child.kill('SIGTERM');
      await Promise.race([exited, new Promise(r => setTimeout(r, 3000))]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { base, port, dbFile, stop, logs, pid: child.pid };
}

/** Launch headless Chromium (one browser per spec file). Tracing is never started. */
async function launchBrowser() {
  const { chromium } = require('playwright');
  return chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
}

/** Fulfil a request with a video file, with HTTP Range support so the <video> element can seek. */
function fulfillVideo(route, video) {
  const range = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || '');
  const base = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), video.length - 1) : video.length - 1;
    return route.fulfill({ status: 206, body: video.subarray(start, end + 1), headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${video.length}` } });
  }
  return route.fulfill({ status: 200, body: video, headers: base });
}

/**
 * Explicitly stub an external video URL (glob, e.g. 'https://media.example.test/**') on a page or context,
 * serving test/e2e/fixtures/sample.mp4 (or `file`). Only explicitly stubbed external hosts are allowed (LMS-42).
 * Page-level stubs take precedence over the harness's context-level guard below.
 */
async function stubVideo(target, glob, file = FIXTURE_VIDEO) {
  const video = fs.readFileSync(file);
  await target.route(glob, route => fulfillVideo(route, video));
}

/**
 * Network guard (LMS-42): the app, its seed and the suite must never depend on the network.
 * Local requests (the harness server, data:, blob:) pass. ANY other request that a test has not stubbed
 * explicitly (with stubVideo() or its own page.route) is aborted AND recorded as an error on every page of
 * the context, so the per-test no-error check (assertNoPageErrors, or a spec's own check of page.errors)
 * fails with a message naming the host. Requests seen are also kept in context.externalRequests.
 */
async function routeExternal(context, base) {
  const local = new URL(base).host;
  context.externalRequests = [];
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.host === local || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    const msg = `external request to non-local host "${url.host}" (not stubbed by the test): ${url.href}`;
    context.externalRequests.push(url.href);
    for (const p of context.pages()) p.errors?.push(msg);
    process.stderr.write(`[e2e network guard] ${msg}\n`);   // visible in the run output even if the test then times out
    return route.abort();
  });
}

/**
 * CI-2: an uncaught page error with where it happened, so a CI annotation is enough to find the line.
 * `pageerror: <message> @ <up to 4 top frames>`, frames as `fn (/app.js:553:20)` with the origin stripped,
 * control characters removed, at most 600 characters.
 */
function describePageError(e, base) {
  const origin = new URL(base).origin;
  const frames = String(e.stack || '').split('\n').map(l => l.trim()).filter(l => l.startsWith('at ')).slice(0, 4)
    .map(l => l.slice(3).split(origin).join(''));
  const text = `pageerror: ${e.message}${frames.length ? ' @ ' + frames.join(' < ') : ''}`;
  return text.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, 600);
}

/**
 * CI-2: E2E_CPU_THROTTLE=<n> (n > 1) slows every page's CPU n times through CDP (Emulation.setCPUThrottlingRate),
 * to surface timing races that only show on slower CI runners. Off by default.
 */
async function throttleCpu(page) {
  const rate = Number(process.env.E2E_CPU_THROTTLE || 0);
  if (!(rate > 1)) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
}

/**
 * New isolated context + page with error collectors attached (LMS-2 AC2).
 * Call assertNoPageErrors(page) at the end of every test.
 */
async function newPage(browser, base, opts = {}) {
  const context = await browser.newContext({ baseURL: base, ...opts });
  await routeExternal(context, base);
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(describePageError(e, base)));
  await throttleCpu(page);
  page.on('console', m => { if (m.type() === 'error') page.errors.push(`console.error: ${m.text()}`); });
  page.on('dialog', d => d.accept());
  return page;
}

function assertNoPageErrors(page) {
  assert.deepEqual(page.errors, [], `page errors:\n${page.errors.join('\n')}`);
}

/** Sign in through the login form (selects by field names, not copy, which LMS-7 changes). */
async function login(page, email, password) {
  await page.goto('/');
  await page.locator('#authForm [name=email]').fill(email);
  await page.locator('#authForm [name=password]').fill(password);
  await page.locator('#authForm [name=password]').press('Enter');
  await page.locator('#logoutBtn').waitFor({ state: 'attached' });
}

/** Sign in as a seeded demo role (key of USERS). */
const loginAs = (page, who) => login(page, USERS[who].email, USERS[who].password);

/** Call the API from inside the page with the page's own session token. */
function apiFromPage(page, url, method = 'GET', body) {
  return page.evaluate(async ([url, method, body]) => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('lms_token')}` },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => null) };
  }, [url, method, body]);
}

/** Poll fn until it returns a truthy value (avoids fixed sleeps). */
async function waitUntil(fn, { timeout = 20000, interval = 250, message = 'condition' } = {}) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    last = await fn();
    if (last) return last;
    await new Promise(r => setTimeout(r, interval));
  }
  throw new Error(`Timed out waiting for ${message} (last value: ${JSON.stringify(last)})`);
}

async function closePage(page) { await page.context().close(); }

module.exports = { ROOT, FIXTURE_VIDEO, USERS, freePort, startServer, launchBrowser, routeExternal, stubVideo, newPage, describePageError, throttleCpu,
  assertNoPageErrors, login, loginAs, apiFromPage, waitUntil, closePage };
