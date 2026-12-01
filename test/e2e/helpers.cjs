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
const VIDEO_HOST = 'commondatastorage.googleapis.com';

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

/**
 * Start the LMS on a free port with a fresh temp database (never the repo data.db).
 * Returns { base, port, dbFile, stop, logs }.
 */
async function startServer() {
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lms-e2e-'));
  const dbFile = path.join(dir, 'e2e.db');
  const logs = [];
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), LMS_DB: dbFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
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
  return { base, port, dbFile, stop, logs };
}

/** Launch headless Chromium (one browser per spec file). Tracing is never started. */
async function launchBrowser() {
  const { chromium } = require('playwright');
  return chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
}

/**
 * Serve the local fixture for the external seed-video host (with HTTP Range support so
 * the <video> element can seek), and abort every other non-local request so the suite
 * never depends on the network.
 */
async function routeExternal(context, base) {
  const local = new URL(base).host;
  const video = fs.readFileSync(FIXTURE_VIDEO);
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.host === local || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.host === VIDEO_HOST) {
      const range = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || '');
      if (range) {
        const start = range[1] ? Number(range[1]) : 0;
        const end = range[2] ? Math.min(Number(range[2]), video.length - 1) : video.length - 1;
        return route.fulfill({ status: 206, body: video.subarray(start, end + 1), headers: {
          'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${video.length}`,
          'Access-Control-Allow-Origin': '*' } });
      }
      return route.fulfill({ status: 200, body: video, headers: { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' } });
    }
    return route.abort();
  });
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
  page.on('pageerror', e => page.errors.push(`pageerror: ${e.message}`));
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

module.exports = { ROOT, FIXTURE_VIDEO, USERS, freePort, startServer, launchBrowser, routeExternal, newPage,
  assertNoPageErrors, login, loginAs, apiFromPage, waitUntil, closePage };
