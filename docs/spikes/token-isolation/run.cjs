'use strict';
/**
 * Token-isolation spike (ADR-0008). Google-free: every non-loopback request is aborted.
 * Run:  node docs/spikes/token-isolation/run.cjs        (needs the pre-installed Playwright + Chromium; no npm install)
 * Uses: the real LMS on a temp DB (experiment A) and small mock servers on loopback ports (B, C, D).
 * Cleans up: servers, browser, child process and temp dir, also on SIGINT/SIGTERM/exceptions.
 * Exit code 0 = every expectation held. Prints one PASS/FAIL line per claim.
 */
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  [' + detail + ']' : ''}`); };
const cleanups = [];
let cleaned = false;
async function cleanup() { if (cleaned) return; cleaned = true; for (const f of cleanups.reverse()) { try { await f(); } catch {} } }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => cleanup().then(() => process.exit(130)));
process.on('uncaughtException', (e) => { console.error(e); cleanup().then(() => process.exit(1)); });

const listen = (srv, port, host = '127.0.0.1') => new Promise((res, rej) => { srv.once('error', rej); srv.listen(port, host, () => res(srv.address().port)); });
const freePort = () => new Promise((res) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const html = (res, body, headers = {}) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...headers }); res.end(body); };

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lms-spike-'));
  cleanups.push(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const browser = await chromium.launch({ headless: true });
  cleanups.push(() => browser.close());
  const newPage = async () => {
    const ctx = await browser.newContext();
    // Google-free guarantee: only loopback is reachable.
    await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); return ['localhost', '127.0.0.1'].includes(u.hostname) || u.protocol === 'data:' ? r.continue() : r.abort(); });
    return { ctx, page: await ctx.newPage() };
  };

  // ------------------------------------------------------------------ A: the real LMS today
  const lmsPort = await freePort();
  const child = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env: { ...process.env, LMS_DB: path.join(tmp, 'a.db'), PORT: String(lmsPort) }, stdio: 'ignore' });
  cleanups.push(() => child.kill('SIGKILL'));
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${lmsPort}/api/me`)).status) break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  {
    const { ctx, page } = await newPage();
    await page.goto(`http://localhost:${lmsPort}/#/login`);
    await page.locator('#authForm [name=email]').fill('learner@lms.local');
    await page.locator('#authForm [name=password]').fill('learner123');
    await page.locator('#authForm [type=submit], #authBtn').first().click();
    await page.waitForFunction(() => !!localStorage.getItem('lms_token'));
    // Simulate "third-party script running in the LMS origin" by injecting an inline script (no CSP exists today).
    const stolen = await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__stolen = localStorage.getItem("lms_token")'; document.head.appendChild(s); return window.__stolen; });
    check('A1 real LMS: a script in the page origin reads localStorage.lms_token', typeof stolen === 'string' && stolen.length >= 32, `length ${stolen && stolen.length}`);
    const me = await page.evaluate(async (t) => (await fetch('/api/me', { headers: { Authorization: 'Bearer ' + t } })).status, stolen);
    check('A2 the stolen token is a working credential (/api/me with it = 200)', me === 200, `status ${me}`);
    const hdr = await (await fetch(`http://localhost:${lmsPort}/`)).headers;
    check('A3 real LMS sends no CSP / frame / referrer / nosniff headers today', ['content-security-policy', 'x-frame-options', 'referrer-policy', 'x-content-type-options'].every(h => !hdr.has(h)));
    await ctx.close();
  }

  // ------------------------------------------------------------------ B: mock LMS with HttpOnly cookie auth
  const seen = [];   // what each mock server received
  const TOKEN = 'secret-session-token-0123456789abcdef';
  const mock = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    seen.push({ method: req.method, path: u.pathname, cookie: req.headers.cookie || '', origin: req.headers.origin || '', site: req.headers['sec-fetch-site'] || '' });
    if (u.pathname === '/login') { res.writeHead(200, { 'Set-Cookie': `lms_session=${TOKEN}; HttpOnly; Path=/; SameSite=Strict`, 'Content-Type': 'text/html' }); return res.end('<script>localStorage.setItem("lms_token_legacy","x")</script>ok'); }
    if (u.pathname === '/whoami') { const ok = (req.headers.cookie || '').includes(TOKEN); res.writeHead(ok ? 200 : 401, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    if (u.pathname === '/csrf-target') {   // state-changing endpoint relying on the cookie only
      const ok = (req.headers.cookie || '').includes(TOKEN);
      const guarded = u.searchParams.get('guard') === '1';
      const sameOrigin = req.headers['sec-fetch-site'] === 'same-origin' || (req.headers.origin === `http://localhost:${mockPort}`);
      res.writeHead(ok && (!guarded || sameOrigin) ? 200 : (ok ? 403 : 401)); return res.end();
    }
    if (u.pathname === '/login-secure') { res.writeHead(200, { 'Set-Cookie': `lms_secure=${TOKEN}; HttpOnly; Secure; Path=/; SameSite=Strict`, 'Content-Type': 'text/html' }); return res.end('ok'); }
    if (u.pathname === '/whoami-secure') { const ok = (req.headers.cookie || '').includes('lms_secure=' + TOKEN); res.writeHead(ok ? 200 : 401); return res.end(); }
    if (u.pathname === '/page') return html(res, '<h1>lms-mock</h1>');
    if (u.pathname === '/lib.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end('window.__thirdPartyRead = localStorage.getItem("lms_token_legacy")'); }
    res.writeHead(404); res.end();
  });
  const mockPort = await listen(mock, 0, '127.0.0.1');
  cleanups.push(() => new Promise(r => mock.close(r)));
  // The LMS-mock page is served on "localhost" and on "127.0.0.1" (same server) = two different hosts.
  const L = `http://localhost:${mockPort}`;

  {
    const { ctx, page } = await newPage();
    await page.goto(`${L}/login`);
    await page.evaluate(() => localStorage.setItem('lms_token', 'legacy-localstorage-token'));
    const r = await page.evaluate(async () => ({ cookie: document.cookie, ls: localStorage.getItem('lms_session'), who: (await fetch('/whoami', { credentials: 'same-origin' })).status }));
    check('B1 HttpOnly cookie is invisible to page script (document.cookie has no session)', !r.cookie.includes('lms_session'), JSON.stringify(r.cookie));
    check('B2 the cookie still authenticates same-origin fetch (/whoami = 200)', r.who === 200);
    await page.goto(`${L}/page`);
    await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__x = document.cookie + "|" + document.cookie.length'; document.head.appendChild(s); });
    check('B3 an injected script cannot copy the cookie value either', !(await page.evaluate(() => window.__x)).includes('secret-session'));
    await ctx.close();
  }

  // ------------------------------------------------------------------ C: third-party origin frame / script
  const third = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    seen.push({ server: 'third', path: u.pathname, cookie: req.headers.cookie || '' });
    if (u.pathname === '/frame') return html(res, `<script>
      const out = {};
      try { out.parentStorage = parent.localStorage.getItem('lms_token'); } catch (e) { out.parentStorage = 'BLOCKED ' + e.name; }
      try { out.parentDom = parent.document.title; } catch (e) { out.parentDom = 'BLOCKED ' + e.name; }
      out.ownStorage = (() => { try { localStorage.setItem('k', 'v'); return 'ok'; } catch (e) { return 'BLOCKED ' + e.name; } })();
      fetch('${L}/whoami', { credentials: 'include' }).then(r => out.fetchRead = 'READ ' + r.status).catch(e => out.fetchRead = 'BLOCKED ' + e.name).finally(() => parent.postMessage({ hello: 'from-frame', out, origin: location.origin }, '*'));
    </script>`);
    if (u.pathname === '/lib.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end('window.__thirdPartyRead = localStorage.getItem("lms_token")'); }
    res.writeHead(404); res.end();
  });
  const thirdPort = await listen(third, 0, '127.0.0.1');
  cleanups.push(() => new Promise(r => third.close(r)));
  const T = `http://127.0.0.1:${thirdPort}`;     // a different host (stands for a different site)
  const sameHostOtherPort = http.createServer((req, res) => { seen.push({ server: 'sameHostOtherPort', cookie: req.headers.cookie || '' }); res.writeHead(200); res.end('x'); });
  const shPort = await listen(sameHostOtherPort, 0, '127.0.0.1');
  cleanups.push(() => new Promise(r => sameHostOtherPort.close(r)));

  {
    const { ctx, page } = await newPage();
    await page.goto(`${L}/login`);
    await page.evaluate(() => localStorage.setItem('lms_token', 'legacy-localstorage-token'));
    await page.goto(`${L}/page`);
    await page.evaluate(() => localStorage.setItem('lms_token', 'legacy-localstorage-token'));
    // C1: cross-origin iframe
    const msg = page.evaluate(() => new Promise((res) => addEventListener('message', (e) => e.data && e.data.hello && res({ origin: e.origin, data: e.data }), { once: true })));
    await page.evaluate((src) => { const f = document.createElement('iframe'); f.src = src; document.body.appendChild(f); }, `${T}/frame`);
    const m = await msg;
    check('C1 cross-origin frame cannot read the parent localStorage', String(m.data.out.parentStorage).startsWith('BLOCKED'), m.data.out.parentStorage);
    check('C2 cross-origin frame cannot read the parent DOM', String(m.data.out.parentDom).startsWith('BLOCKED'), m.data.out.parentDom);
    check('C3 frame cannot read an API response from the LMS (CORS) even if credentials were sent', String(m.data.out.fetchRead).startsWith('BLOCKED'), m.data.out.fetchRead);
    check('C4 our handler can authenticate the sender: event.origin is the third-party origin', m.origin === T, m.origin);
    // C5: loading a third-party SCRIPT into the LMS page = full access
    await page.addScriptTag({ url: `${T}/lib.js` });
    const tp = await page.evaluate(() => window.__thirdPartyRead);
    check('C5 a third-party <script src> loaded into the LMS origin DOES read localStorage (why iframe_api must not run there)', tp === 'legacy-localstorage-token', String(tp));
    // C6: CSP script-src 'self' blocks it
    await ctx.close();
  }
  {
    // C6 CSP demonstration on a page served with script-src 'self'
    const cspSrv = http.createServer((req, res) => {
      if (req.url === '/p') return html(res, `<script>window.v=[];addEventListener('securitypolicyviolation',e=>v.push(e.violatedDirective+' '+e.blockedURI))</script><script src="${T}/lib.js"></script><iframe src="${T}/frame"></iframe>`, { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; frame-src 'none'" });
      res.writeHead(404); res.end();
    });
    const cspPort = await listen(cspSrv, 0, '127.0.0.1'); cleanups.push(() => new Promise(r => cspSrv.close(r)));
    const { ctx, page } = await newPage();
    await page.goto(`http://localhost:${cspPort}/p`);
    await page.waitForTimeout(300);
    const v = await page.evaluate(() => ({ viol: window.v, ran: window.__thirdPartyRead }));
    check('C6 CSP script-src blocks a foreign script and reports securitypolicyviolation', v.viol.some(x => x.startsWith('script-src')) && v.ran === undefined, v.viol.join(' ; '));
    check('C7 CSP frame-src none blocks a foreign frame (what "no provider approved" looks like)', v.viol.some(x => x.startsWith('frame-src')), v.viol.join(' ; '));
    await ctx.close();
  }
  {
    // C8 sandboxed opaque-origin frame (srcdoc): no access to parent storage, origin is "null"
    const { ctx, page } = await newPage();
    await page.goto(`${L}/page`);
    await page.evaluate(() => localStorage.setItem('lms_token', 'legacy-localstorage-token'));
    const r = await page.evaluate(() => new Promise((res) => {
      addEventListener('message', (e) => res({ origin: e.origin, d: e.data }), { once: true });
      const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts');
      f.srcdoc = '<script>let a;try{a=parent.localStorage.getItem("lms_token")}catch(e){a="BLOCKED "+e.name}let b;try{localStorage.getItem("x");b="ok"}catch(e){b="BLOCKED "+e.name}parent.postMessage({a,b},"*")<\/script>';
      document.body.appendChild(f);
    }));
    check('C8 sandbox="allow-scripts" frame: cannot read parent storage, has origin "null", has no own storage', String(r.d.a).startsWith('BLOCKED') && r.origin === 'null' && String(r.d.b).startsWith('BLOCKED'), `origin=${r.origin} parent=${r.d.a} own=${r.d.b}`);
    await ctx.close();
  }

  // ------------------------------------------------------------------ D: cookie scope and CSRF
  {
    const { ctx, page } = await newPage();
    await page.goto(`${L}/login`);   // cookie set for host "localhost"
    seen.length = 0;
    await page.goto(`http://localhost:${shPort}/`);
    await page.goto(`${T}/frame`).catch(() => {});
    const sh = seen.find(s => s.server === 'sameHostOtherPort');
    const th = seen.find(s => s.server === 'third' && s.path === '/frame');
    check('D1 cookies are NOT port-scoped: a different port on the same host receives the LMS cookie (relay must be on a different host/site)', !!sh && sh.cookie.includes(TOKEN), sh && sh.cookie.slice(0, 30));
    check('D2 a different host (127.0.0.1 vs localhost) does not receive the host-only cookie', !!th && !th.cookie.includes(TOKEN));
    await ctx.close();
  }
  {
    // D3-D6 CSRF: "evil" page on another port of the same host (same-site, cross-origin) and on a different host (cross-site)
    const evil = http.createServer((req, res) => {
      const guard = req.url.includes('guard=1') ? '&guard=1' : '';
      html(res, `<script>fetch('${L}/csrf-target?x=1${guard}',{method:'POST',mode:'no-cors',credentials:'include',headers:{'Content-Type':'text/plain'},body:'a=b'}).finally(()=>document.title='done')</script>`);
    });
    const evilPort = await listen(evil, 0, '127.0.0.1'); cleanups.push(() => new Promise(r => evil.close(r)));
    const run = async (evilHost, guard) => {
      const { ctx, page } = await newPage();
      await page.goto(`${L}/login`);      // victim signed in, cookie SameSite=Strict
      seen.length = 0;
      await page.goto(`http://${evilHost}:${evilPort}/${guard ? '?guard=1' : ''}`);
      await page.waitForFunction(() => document.title === 'done');
      const hit = seen.find(s => s.path === '/csrf-target');
      await ctx.close();
      return hit;
    };
    const sameSite = await run('localhost', false);
    check('D3 SameSite=Strict alone does NOT stop a same-site cross-origin POST (other port on the same host): cookie arrives', !!sameSite && sameSite.cookie.includes(TOKEN) && sameSite.site === 'same-site', `Sec-Fetch-Site=${sameSite && sameSite.site}`);
    const crossSite = await run('127.0.0.1', false);
    check('D4 SameSite=Strict stops a cross-site POST (cookie not sent)', !!crossSite && !crossSite.cookie.includes(TOKEN), `Sec-Fetch-Site=${crossSite && crossSite.site}`);
    const guarded = await run('localhost', true);
    check('D5 an Origin / Sec-Fetch-Site check rejects the same-site cross-origin POST that SameSite lets through (server logic: only same-origin passes)', !!guarded && guarded.site === 'same-site' && guarded.origin !== L, `Origin=${guarded && guarded.origin}`);
  }

  {
    // E1 Secure cookie over plain http on loopback (the dev/e2e setup): does Chromium store and send it?
    const { ctx, page } = await newPage();
    await page.goto(`${L}/login-secure`);
    const st = await page.evaluate(async () => (await fetch('/whoami-secure')).status);
    check('E1 Chromium accepts a Secure cookie on http://localhost (dev and e2e keep working); production must be https', st === 200, `status ${st}`);
    await ctx.close();
  }

  console.log(`\n${results.filter(Boolean).length}/${results.length} claims held`);
  return results.every(Boolean) ? 0 : 1;
}
main().then(async (code) => { await cleanup(); process.exit(code); }, async (e) => { console.error(e); await cleanup(); process.exit(1); });
