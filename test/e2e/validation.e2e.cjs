// LMS-10 / LMS-11 (Sprint 2, T9): browser end-to-end tests for email validation on the
// Create account and Add user forms, and due-date validation on the Assign learners form.
// Plans: docs/qa/LMS-10-test-plan.md, docs/qa/LMS-11-test-plan.md. Run: npm run e2e
//
// One server (temp LMS_DB, free port) and one Chromium per file; every test opens its own
// context. Real server 400/409/403 responses are used wherever a browser can produce them;
// page.route is used only where it can't (an email 400 that the client rule already blocks,
// and a due-date 400, since <input type=date> never yields a malformed value).
// Chromium logs "Failed to load resource ... status of 4xx" for every deliberate 4xx: only
// those console lines are filtered out, every other console error or pageerror fails the test.
// Screenshots go to $E2E_SHOTS (default: <os tmpdir>/lms-e2e-shots), never to the repo.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { USERS, startServer, launchBrowser, newPage, loginAs, closePage } = require('./helpers.cjs');

const SHOTS = process.env.E2E_SHOTS || path.join(os.tmpdir(), 'lms-e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });

const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-US' };
const INVALID_EMAIL = 'Enter a valid email address';
const BAD_DATE = 'Due date must be a valid date (YYYY-MM-DD)';
const PAST_HINT = 'This date is in the past, so the course will show as overdue straight away.';
const XSS = '<img src=x onerror="window.__xss=1">';

let srv, browser, adminToken;
const ids = {};
let seq = 0;
const uniq = (tag) => `${tag}${Date.now().toString(36)}${++seq}@test.local`;
/** YYYY-MM-DD n days from today, UTC (what the server and the client's today() use). */
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const fmt = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

async function api(token, p, method = 'GET', body) {
  const r = await fetch(srv.base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}
async function admin(p, method, body) {
  const r = await api(adminToken, p, method, body);
  assert.ok(r.status < 300, `${method || 'GET'} ${p} -> ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}
const userByEmail = async (email) => (await admin('/api/users')).find(u => u.email.toLowerCase() === email.toLowerCase());
async function makeCourse(title) {
  const c = await admin('/api/courses', 'POST', { title, description: 'LMS-11 e2e', published: true });
  const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'Module' });
  await admin(`/api/modules/${m.id}/lessons`, 'POST', { title: 'Lesson', type: 'text', content: 'Read me.' });
  return c.id;
}
async function makeLearner(name, managerId = null) {
  const r = await admin('/api/users', 'POST', { name, email: uniq('l'), password: 'learner123', role: 'learner', manager_id: managerId });
  return r.id ?? (await userByEmail(r.email)).id;
}
const enrollment = async (courseId, userId) => (await admin(`/api/reports/courses/${courseId}`)).learners.find(l => l.id === userId);

/** No page errors except Chromium's own resource line for a deliberate 4xx; no XSS payload ran. */
const EXPECTED_4XX = /^console\.error: Failed to load resource: the server responded with a status of 4\d\d\b/;
async function assertClean(page) {
  const errs = page.errors.filter(e => !EXPECTED_4XX.test(e));
  assert.deepEqual(errs, [], `page errors:\n${errs.join('\n')}`);
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no injected script ran');
}
/** Record API requests whose path and method match. */
function recordRequests(page, pathname, method = 'POST') {
  const seen = [];
  page.on('request', r => { const u = new URL(r.url()); if (u.pathname === pathname && r.method() === method) seen.push(r.postData()); });
  return seen;
}
const navigate = async (page, hash) => {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForFunction(h => location.hash === h, hash);
};
const active = (page) => page.evaluate(() => document.activeElement?.id);
const attr = (loc, a) => loc.getAttribute(a);

async function openRegister(page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'New here? Create an account' }).click();
  await page.locator('h1', { hasText: 'Create account' }).waitFor();
  const f = { name: page.getByLabel('Full name', { exact: true }), email: page.getByLabel('Email', { exact: true }),
    password: page.getByLabel('Password', { exact: true }), submit: page.getByRole('button', { name: 'Create account' }) };
  for (const [k, l] of Object.entries(f)) assert.equal(await l.count(), 1, `register: exactly one "${k}" match`);
  return f;
}
async function openAddUser(page) {
  await navigate(page, '#/people');
  await page.getByRole('button', { name: 'Add user' }).click();
  await page.locator('#uf').waitFor();
  const f = { name: page.getByLabel('Name', { exact: true }), email: page.getByLabel('Email', { exact: true }),
    password: page.getByLabel('Password', { exact: true }), submit: page.locator('#uf').getByRole('button', { name: 'Save' }) };
  for (const [k, l] of Object.entries(f)) assert.equal(await l.count(), 1, `add user: exactly one "${k}" match`);
  return f;
}
async function openAssign(page, courseId) {
  await navigate(page, `#/reports/${courseId}`);
  await page.locator('#assignForm').waitFor({ state: 'attached' });
  await page.locator('summary', { hasText: 'Assign learners' }).click();
  const f = { learners: page.getByLabel('Learners', { exact: true }), due: page.getByLabel('Due date (optional)', { exact: true }),
    submit: page.getByRole('button', { name: 'Assign course' }) };
  assert.equal(await f.learners.count(), 1, 'exactly one "Learners" match');
  assert.equal(await f.due.count(), 1, 'exactly one "Due date (optional)" match');
  await f.due.waitFor();
  return f;
}
async function adminPage(opts = DESKTOP) {
  const page = await newPage(browser, srv.base, opts);
  await loginAs(page, 'admin');
  return page;
}
/** Bounding boxes: error/hint sits below its input, inside the viewport and above the next field. */
async function assertBelowAndInside(page, inputSel, msgSel, width = 375) {
  const geo = await page.evaluate(([i, m]) => {
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
    const input = document.querySelector(i), msg = document.querySelector(m);
    const field = input.closest('.field'), next = field.nextElementSibling;
    return { input: r(input), msg: r(msg), next: next ? r(next) : null, sw: document.documentElement.scrollWidth,
      overflowMsg: msg.scrollWidth > msg.clientWidth };
  }, [inputSel, msgSel]);
  assert.ok(geo.sw <= width, `no horizontal scroll (scrollWidth ${geo.sw})`);
  assert.ok(geo.msg.h > 0, `${msgSel} is visible`);
  assert.ok(geo.msg.y >= geo.input.b - 1, `${msgSel} is below the input`);
  assert.ok(geo.msg.x >= 0 && geo.msg.r <= width, `${msgSel} is inside the viewport (${geo.msg.x}..${geo.msg.r})`);
  assert.ok(!geo.overflowMsg, `${msgSel} text is not clipped`);
  if (geo.next && geo.next.y > geo.input.y) assert.ok(geo.next.y >= geo.msg.b - 1, `${msgSel} does not overlap the next field`);
  return geo;
}

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.admin.email, password: USERS.admin.password })).data.token;
  const users = await admin('/api/users');
  for (const [k, u] of Object.entries(USERS)) ids[k] = users.find(x => x.email === u.email).id;
});
after(async () => {
  await browser?.close();
  await srv?.stop();
});

// ================================================================== LMS-10
describe('LMS-10 email validation (AC6-7, UX)', () => {
  test('LMS-10 AC6: register form blocks an invalid email without calling the API', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    const sent = recordRequests(page, '/api/auth/register');
    const f = await openRegister(page);
    assert.equal(await page.locator('#authForm').evaluate(form => form.noValidate), true, 'form has novalidate');
    await f.name.fill('Ana Silva');
    await f.password.fill('secret1');
    for (const bad of ['ana@lms', 'ana @lms.local', 'a@b@lms.local', '@lms.local', 'ana@', 'ana', 'a'.repeat(245) + '@lms.local']) {
      await f.email.fill(bad);
      await f.submit.click();
      await page.locator('#authEmailErr', { hasText: INVALID_EMAIL }).waitFor();
      assert.equal(await page.locator('#authEmailErr').innerText(), INVALID_EMAIL, bad);
      assert.equal(await attr(f.email, 'aria-invalid'), 'true', bad);
      assert.equal(await attr(f.email, 'aria-describedby'), 'authEmailErr', bad);
      assert.equal(await active(page), 'authEmail', `${bad}: focus moves to the email field`);
      assert.equal(await f.email.inputValue(), bad, 'email kept exactly as typed');
      assert.equal(await f.password.inputValue(), 'secret1', 'password kept');
      assert.equal(await f.name.inputValue(), 'Ana Silva', 'name kept');
      assert.equal((await page.locator('#err').innerText()).trim(), '', '#err alert stays empty');
      assert.equal(await f.submit.isEnabled(), true);
    }
    assert.equal(sent.length, 0, 'no request to /api/auth/register');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-10 AC6: Add user form blocks an invalid email without calling the API', async () => {
    const page = await adminPage();
    const sent = recordRequests(page, '/api/users');
    const f = await openAddUser(page);
    assert.equal(await page.locator('#uf').evaluate(form => form.noValidate), true, 'form has novalidate');
    await f.name.fill('Ana Silva');
    await f.password.fill('secret1');
    for (const bad of ['ana@lms', 'ana@lms .local', 'x'.repeat(250) + '@a.co']) {
      await f.email.fill(bad);
      await f.submit.click();
      await page.locator('#ufEmailErr', { hasText: INVALID_EMAIL }).waitFor();
      assert.equal(await attr(f.email, 'aria-invalid'), 'true');
      assert.equal(await attr(f.email, 'aria-describedby'), 'ufEmailErr');
      assert.equal(await active(page), 'ufEmail');
      assert.equal(await f.email.inputValue(), bad);
      assert.equal(await f.password.inputValue(), 'secret1');
    }
    assert.ok(await page.locator('#uf').isVisible(), 'form stays open');
    assert.equal(await page.locator('.toast', { hasText: 'Saved' }).count(), 0, 'no Saved toast');
    assert.equal(sent.length, 0, 'no POST /api/users');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-10 AC6: an API 400 is shown inline the same way (both forms, forced: the client rule blocks it first)', async () => {
    // Register
    const page = await newPage(browser, srv.base, DESKTOP);
    await page.route('**/api/auth/register', r => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: INVALID_EMAIL }) }));
    let f = await openRegister(page);
    await f.name.fill('Ana'); await f.email.fill('ana@lms.local'); await f.password.fill('secret1');
    await f.submit.click();
    await page.locator('#authEmailErr', { hasText: INVALID_EMAIL }).waitFor();
    assert.equal(await attr(f.email, 'aria-invalid'), 'true');
    assert.equal(await attr(f.email, 'aria-describedby'), 'authEmailErr');
    assert.equal(await active(page), 'authEmail');
    assert.equal((await page.locator('#err').innerText()).trim(), '');
    assert.equal(await f.submit.innerText(), 'Create account', 'button label restored');
    assert.equal(await f.submit.isEnabled(), true, 'button re-enabled');
    assert.equal(await f.password.inputValue(), 'secret1');
    await assertClean(page);
    await closePage(page);
    // Add user
    const p2 = await adminPage();
    await p2.route('**/api/users', r => r.request().method() === 'POST'
      ? r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: INVALID_EMAIL }) }) : r.continue());
    f = await openAddUser(p2);
    await f.name.fill('Ana'); await f.email.fill('ana2@lms.local'); await f.password.fill('secret1');
    await f.submit.click();
    await p2.locator('#ufEmailErr', { hasText: INVALID_EMAIL }).waitFor();
    assert.equal(await attr(f.email, 'aria-invalid'), 'true');
    assert.equal(await active(p2), 'ufEmail');
    assert.equal(await p2.locator('.toast', { hasText: INVALID_EMAIL }).count(), 0, 'not also a toast');
    await assertClean(p2);
    await closePage(p2);
  });

  test('LMS-10 AC6: editing the email clears the error; no validation while typing or on blur', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    const f = await openRegister(page);
    await f.email.fill('ana@lms');
    await f.email.press('Tab');
    assert.equal(await page.locator('#authEmailErr').innerText(), '', 'no error on blur');
    assert.equal(await attr(f.email, 'aria-invalid'), null);
    await f.name.fill('Ana'); await f.password.fill('secret1');
    await f.submit.click();
    await page.locator('#authEmailErr', { hasText: INVALID_EMAIL }).waitFor();
    await f.email.press('End');
    await f.email.pressSequentially('.');
    assert.equal(await page.locator('#authEmailErr').innerText(), '', 'error cleared on input');
    assert.equal(await attr(f.email, 'aria-invalid'), null);
    assert.equal(await attr(f.email, 'aria-describedby'), null);
    assert.equal(await f.email.inputValue(), 'ana@lms.', 'still invalid but not re-validated while typing');
    await assertClean(page);
    await closePage(page);

    const p2 = await adminPage();
    const g = await openAddUser(p2);
    await g.name.fill('Ana'); await g.password.fill('secret1'); await g.email.fill('nope');
    await g.submit.click();
    await p2.locator('#ufEmailErr', { hasText: INVALID_EMAIL }).waitFor();
    await g.email.pressSequentially('x');
    assert.equal(await p2.locator('#ufEmailErr').innerText(), '');
    assert.equal(await attr(g.email, 'aria-invalid'), null);
    assert.equal(await attr(g.email, 'aria-describedby'), null);
    await assertClean(p2);
    await closePage(p2);
  });

  test('LMS-10 AC6: empty email is sent and keeps the real server "required" message', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    const sent = recordRequests(page, '/api/auth/register');
    const f = await openRegister(page);
    await f.name.fill('Ana'); await f.password.fill('secret1');
    await f.submit.click();
    await page.locator('#err .alert', { hasText: 'Name, email and a password of 6+ characters are required' }).waitFor();
    assert.equal(sent.length, 1, 'request is sent');
    assert.equal(await page.locator('#authEmailErr').innerText(), '', 'no inline email error');
    assert.equal(await attr(f.email, 'aria-invalid'), null);
    // Real server 400 for a short password with a valid email: general alert, not inline (required check runs first).
    await f.email.fill(uniq('shortpw')); await f.password.fill('abc');
    await f.submit.click();
    await waitFor(() => sent.length === 2);
    await page.locator('#err .alert', { hasText: 'required' }).waitFor();
    assert.equal(await page.locator('#authEmailErr').innerText(), '');
    await assertClean(page);
    await closePage(page);

    const p2 = await adminPage();
    const sent2 = recordRequests(p2, '/api/users');
    const g = await openAddUser(p2);
    await g.name.fill('Ana'); await g.password.fill('secret1');
    await g.submit.click();
    await p2.locator('.toast', { hasText: 'Name, email and password are required' }).waitFor();
    assert.equal(sent2.length, 1);
    assert.equal(await p2.locator('#ufEmailErr').innerText(), '');
    await assertClean(p2);
    await closePage(p2);
  });

  test('LMS-10 UX: a real 409 is shown inline under Email (case-variant duplicates)', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    const f = await openRegister(page);
    await f.name.fill('Dup'); await f.email.fill('ADMIN@lms.local'); await f.password.fill('secret1');
    await f.submit.click();
    await page.locator('#authEmailErr', { hasText: 'Email already registered' }).waitFor();
    assert.equal(await attr(f.email, 'aria-invalid'), 'true');
    assert.equal(await active(page), 'authEmail');
    assert.equal((await page.locator('#err').innerText()).trim(), '');
    assert.equal(await f.submit.isEnabled(), true);
    await assertClean(page);
    await closePage(page);

    const p2 = await adminPage();
    const before = (await admin('/api/users')).length;
    const g = await openAddUser(p2);
    await g.name.fill('Dup'); await g.email.fill('Learner@LMS.Local'); await g.password.fill('secret1');
    await g.submit.click();
    await p2.locator('#ufEmailErr', { hasText: 'Email already exists' }).waitFor();
    assert.equal(await attr(g.email, 'aria-invalid'), 'true');
    assert.equal(await active(p2), 'ufEmail');
    assert.ok(await p2.locator('#uf').isVisible());
    assert.equal((await admin('/api/users')).length, before, 'no row added');
    await assertClean(p2);
    await closePage(p2);
  });

  test('LMS-10 UX: a valid mixed-case email registers and is listed lower-case (also via Add user)', async () => {
    const local = `New.User${Date.now().toString(36)}`;
    const page = await newPage(browser, srv.base, DESKTOP);
    const sent = recordRequests(page, '/api/auth/register');
    const f = await openRegister(page);
    await f.name.fill('New User'); await f.email.fill(`  ${local}@Test.Local `); await f.password.fill('secret1');
    await f.submit.click();
    await page.locator('#logoutBtn').waitFor({ state: 'attached' });
    await page.waitForFunction(() => location.hash === '#/dashboard');
    assert.equal(sent.length, 1);
    await assertClean(page);
    await closePage(page);

    const p2 = await adminPage();
    await navigate(p2, '#/people');
    await p2.locator('tbody tr', { hasText: `${local.toLowerCase()}@test.local` }).waitFor();
    // Add user with a mixed-case address
    const local2 = `Mixed.Add${Date.now().toString(36)}`;
    const g = await openAddUser(p2);
    await g.name.fill('Mixed Add'); await g.email.fill(`${local2}@Example.COM`); await g.password.fill('secret1');
    await g.submit.click();
    await p2.locator('.toast', { hasText: 'Saved' }).waitFor();
    await p2.locator('tbody tr', { hasText: `${local2.toLowerCase()}@example.com` }).waitFor();
    assert.equal(await p2.locator('#uf').count(), 0, 'form closed after save');
    await assertClean(p2);
    await closePage(p2);
  });

  test('LMS-10 AC7: both forms work at 375px in light and dark with the error showing', async () => {
    for (const colorScheme of ['light', 'dark']) {
      const page = await newPage(browser, srv.base, { ...MOBILE, colorScheme });
      const f = await openRegister(page);
      await f.name.fill('Ana'); await f.email.fill('ana@lms'); await f.password.fill('secret1');
      await f.submit.click();
      await page.locator('#authEmailErr', { hasText: INVALID_EMAIL }).waitFor();
      await assertBelowAndInside(page, '#authEmail', '#authEmailErr');
      assert.ok(await f.submit.isVisible());
      await page.screenshot({ path: path.join(SHOTS, `lms10-register-375-${colorScheme}.png`), fullPage: true });
      await assertClean(page);
      await closePage(page);

      const p2 = await adminPage({ ...MOBILE, colorScheme });
      const g = await openAddUser(p2);
      await g.name.fill('Ana'); await g.email.fill('ana@lms'); await g.password.fill('secret1');
      await g.submit.click();
      await p2.locator('#ufEmailErr', { hasText: INVALID_EMAIL }).waitFor();
      await assertBelowAndInside(p2, '#ufEmail', '#ufEmailErr');
      await p2.locator('#ufEmail').scrollIntoViewIfNeeded();
      await p2.screenshot({ path: path.join(SHOTS, `lms10-adduser-375-${colorScheme}.png`), fullPage: true });
      await assertClean(p2);
      await closePage(p2);
    }
  });

  test('LMS-10 TZ: register flow is unchanged in America/Los_Angeles', async () => {
    const page = await newPage(browser, srv.base, { ...DESKTOP, timezoneId: 'America/Los_Angeles' });
    const f = await openRegister(page);
    await f.name.fill('Tz'); await f.email.fill('tz@lms'); await f.password.fill('secret1');
    await f.submit.click();
    await page.locator('#authEmailErr', { hasText: INVALID_EMAIL }).waitFor();
    await f.email.fill(uniq('TZ'));
    await f.submit.click();
    await page.locator('#logoutBtn').waitFor({ state: 'attached' });
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-10 regression: sign-in accepts case and spaces; wrong password still clears the field', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await page.goto('/');
    assert.equal(await page.locator('#authForm').evaluate(form => form.noValidate), false, 'sign-in form keeps browser validation');
    assert.equal(await page.locator('#authEmailErr').count(), 0, 'no inline email error slot on sign-in');
    const email = page.getByLabel('Email', { exact: true }), pw = page.getByLabel('Password', { exact: true });
    await email.fill(' LEARNER@LMS.LOCAL '); await pw.fill('wrong-pass');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.locator('#err .alert', { hasText: 'Invalid email or password' }).waitFor();
    assert.equal(await pw.inputValue(), '', 'password cleared');
    await pw.fill(USERS.learner.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.locator('#logoutBtn').waitFor({ state: 'attached' });
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-10 security: HTML in name, email and error text renders as text', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    const f = await openRegister(page);
    const evilEmail = `<b>x${Date.now().toString(36)}</b>@x.co`;
    await f.name.fill(XSS); await f.email.fill(evilEmail); await f.password.fill('secret1');
    await f.submit.click();
    await page.locator('#logoutBtn').waitFor({ state: 'attached' });
    await assertClean(page);
    await closePage(page);

    const p2 = await adminPage();
    await navigate(p2, '#/people');
    const row = p2.locator('tbody tr', { hasText: evilEmail });
    await row.waitFor();
    assert.ok((await row.innerText()).includes(XSS), 'name rendered as text');
    assert.equal(await row.locator('b, img').count(), 0, 'no markup injected');
    // Forced 400 whose message is HTML: inline error is text only.
    const evilMsg = `${XSS} ${INVALID_EMAIL}`;
    await p2.route('**/api/users', r => r.request().method() === 'POST'
      ? r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: evilMsg }) }) : r.continue());
    const g = await openAddUser(p2);
    await g.name.fill('A'); await g.email.fill('ok@x.co'); await g.password.fill('secret1');
    await g.submit.click();
    await p2.locator('#ufEmailErr', { hasText: INVALID_EMAIL }).waitFor();
    assert.equal(await p2.locator('#ufEmailErr').innerText(), evilMsg);
    assert.equal(await p2.locator('#ufEmailErr img').count(), 0);
    await assertClean(p2);
    await closePage(p2);
  });

  test('LMS-10 robustness: double-clicking Create account sends one request and creates one user', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    const sent = recordRequests(page, '/api/auth/register');
    const f = await openRegister(page);
    const email = uniq('dbl');
    await f.name.fill('Double'); await f.email.fill(email); await f.password.fill('secret1');
    await f.submit.dblclick();
    await page.locator('#logoutBtn').waitFor({ state: 'attached' });
    assert.equal(sent.length, 1, 'one register request');
    assert.equal((await admin('/api/users')).filter(u => u.email === email).length, 1);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-10 robustness: double-clicking Save on Add user creates one user and shows no stale error', async (t) => {
    const page = await adminPage();
    const sent = recordRequests(page, '/api/users');
    const g = await openAddUser(page);
    const email = uniq('dbladd');
    await g.name.fill('Double Add'); await g.email.fill(email); await g.password.fill('secret1');
    await g.submit.dblclick();
    await page.locator('.toast', { hasText: 'Saved' }).first().waitFor();
    await page.locator('tbody tr', { hasText: email }).waitFor();
    await waitFor(async () => (await page.locator('.toast').count()) >= 1);
    assert.equal((await admin('/api/users')).filter(u => u.email === email).length, 1, 'one user row');
    const toasts = await page.locator('.toast').allInnerTexts();
    // Recorded, not asserted on: the Save button is not disabled while pending (see bugs.md).
    t.diagnostic(`add-user dblclick: ${sent.length} POST(s), toasts ${JSON.stringify(toasts)}`);
    assert.ok(!toasts.some(t => /already exists/.test(t)), 'no "already exists" toast after a successful save');
    await assertClean(page);
    await closePage(page);
  });
});

/** Poll a sync or async predicate (short, for request counters). */
async function waitFor(fn, timeout = 5000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await fn()) return; await new Promise(r => setTimeout(r, 50)); }
  throw new Error('waitFor timed out');
}

// ================================================================== LMS-11
describe('LMS-11 due-date validation (AC6-7, UX, TZ)', () => {
  test('LMS-11 AC6: due-date and learners fields are found by label; a valid date assigns and shows in the report', async () => {
    const course = await makeCourse('Due Date Course A');
    const l1 = await makeLearner('Alice Assign'), l2 = await makeLearner('Bob Assign');
    const page = await adminPage();
    const bodies = recordRequests(page, '/api/enrollments');
    const f = await openAssign(page, course);
    assert.equal(await f.due.getAttribute('type'), 'date');
    assert.equal(await f.learners.evaluate(e => e.tagName), 'SELECT');
    const due = day(30);
    await f.learners.selectOption(String(l1));
    await f.due.fill(due);
    assert.equal(await page.locator('#assignDueHint').innerText(), '', 'no hint for a future date');
    await f.submit.click();
    await page.locator('.toast', { hasText: 'Assigned to 1 learner' }).waitFor();
    assert.deepEqual(JSON.parse(bodies[0]), { user_ids: [l1], course_id: course, due_date: due });
    await page.locator('tbody tr', { hasText: 'Alice Assign' }).filter({ hasText: fmt(due) }).waitFor();
    assert.equal((await enrollment(course, l1)).due_date, due, 'stored exactly as sent');
    // Plural, and empty date = no due date
    const g = await openAssign(page, course);
    await g.learners.selectOption([String(l2), String(ids.lina)]);
    await g.submit.click();
    await page.locator('.toast', { hasText: 'Assigned to 2 learners' }).waitFor();
    assert.equal(JSON.parse(bodies[1]).due_date, null);
    assert.equal((await enrollment(course, l2)).due_date, null);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-11 AC7: forced 400 shows the inline error and keeps the selection; editing the date clears it', async () => {
    const course = await makeCourse('Due Date Course B');
    const l1 = await makeLearner('Cara Keep'), l2 = await makeLearner('Dan Keep');
    const page = await adminPage();
    const bodies = recordRequests(page, '/api/enrollments');
    await page.route('**/api/enrollments', r => r.request().method() === 'POST'
      ? r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: BAD_DATE }) }) : r.continue());
    const f = await openAssign(page, course);
    await f.learners.selectOption([String(l1), String(l2)]);
    await f.due.fill(day(10));
    await f.submit.click();
    await page.locator('#assignDueErr', { hasText: BAD_DATE }).waitFor();
    assert.equal(bodies.length, 1);
    assert.equal(await attr(f.due, 'aria-invalid'), 'true');
    assert.equal((await attr(f.due, 'aria-describedby')).split(' ')[0], 'assignDueErr', 'error id first in aria-describedby');
    assert.equal(await active(page), 'assignDue', 'focus on the date field');
    assert.equal(await page.locator('.toast', { hasText: 'Assigned' }).count(), 0, 'no Assigned toast');
    assert.equal(await page.locator('.toast', { hasText: BAD_DATE }).count(), 0, 'not shown as a toast');
    assert.deepEqual(await f.learners.evaluate(s => [...s.selectedOptions].map(o => Number(o.value))).then(v => v.sort()), [l1, l2].sort(), 'both learners still selected');
    assert.equal(await f.due.inputValue(), day(10), 'date kept');
    assert.equal(await page.locator('details').first().evaluate(d => d.open), true, 'details still open');
    assert.equal(await f.submit.innerText(), 'Assign course');
    assert.equal(await f.submit.isEnabled(), true);
    // Clear on edit
    await f.due.fill(day(11));
    assert.equal(await page.locator('#assignDueErr').innerText(), '');
    assert.equal(await attr(f.due, 'aria-invalid'), null);
    assert.ok(!String(await attr(f.due, 'aria-describedby')).includes('assignDueErr'));
    // Error + past hint together: error id first, hint kept
    await f.due.fill(day(-2));
    await f.submit.click();
    await page.locator('#assignDueErr', { hasText: BAD_DATE }).waitFor();
    assert.equal(await attr(f.due, 'aria-describedby'), 'assignDueErr assignDueHint');
    assert.equal(await page.locator('#assignDueHint').innerText(), PAST_HINT);
    assert.equal(await enrollment(course, l1), undefined, 'nothing written');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-11 UX: a past date shows the non-blocking hint and is accepted as overdue', async () => {
    const course = await makeCourse('Due Date Course C');
    const l1 = await makeLearner('Eve Past');
    const page = await adminPage();
    const f = await openAssign(page, course);
    await f.learners.selectOption(String(l1));
    await f.due.fill(day(-1));
    assert.equal(await page.locator('#assignDueHint').innerText(), PAST_HINT);
    assert.equal(await attr(f.due, 'aria-invalid'), null, 'hint is not an error');
    assert.equal(await attr(f.due, 'aria-describedby'), 'assignDueHint');
    await f.due.fill(day(0));
    assert.equal(await page.locator('#assignDueHint').innerText(), '', 'today is not past');
    assert.equal(await attr(f.due, 'aria-describedby'), null);
    await f.due.fill(day(-1));
    await f.submit.click();
    await page.locator('.toast', { hasText: 'Assigned to 1 learner' }).waitFor();
    const row = page.locator('tbody tr', { hasText: 'Eve Past' });
    await row.locator('.badge.bad', { hasText: 'late' }).waitFor();
    assert.equal(await page.locator('.stat', { hasText: 'Overdue' }).locator('.value').innerText(), '1');
    assert.equal((await enrollment(course, l1)).due_date, day(-1));
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-11 UX: other errors (real 403 from a stale team) are shown as a toast, not inline', async () => {
    const course = await makeCourse('Due Date Course D');
    const mine = await makeLearner('Finn Team', ids.manager);
    const page = await newPage(browser, srv.base, DESKTOP);
    await loginAs(page, 'manager');
    const f = await openAssign(page, course);
    const options = await f.learners.locator('option').allInnerTexts();
    assert.ok(options.some(o => o.startsWith('Finn Team')), 'own report listed');
    assert.ok(!options.some(o => /Ada Admin|Ian Instructor/.test(o)), 'manager sees only the team');
    await f.learners.selectOption(String(mine));
    await f.due.fill(day(5));
    await admin(`/api/users/${mine}`, 'PUT', { manager_id: null }); // moved off the team after the page loaded
    await f.submit.click();
    await page.locator('.toast', { hasText: 'You can only assign your own team' }).waitFor();
    assert.equal(await page.locator('#assignDueErr').innerText(), '');
    assert.equal(await attr(f.due, 'aria-invalid'), null);
    assert.equal(await f.submit.isEnabled(), true);
    assert.equal(await enrollment(course, mine), undefined, 'nothing written');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-11 AC6/AC7: assign form works at 375px in light and dark (error and hint showing)', async () => {
    const course = await makeCourse('Due Date Course E with a fairly long title to wrap on phones');
    await makeLearner('Gil Mobile');
    for (const colorScheme of ['light', 'dark']) {
      const page = await adminPage({ ...MOBILE, colorScheme });
      await page.route('**/api/enrollments', r => r.request().method() === 'POST'
        ? r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: BAD_DATE }) }) : r.continue());
      const f = await openAssign(page, course);
      const w = await page.evaluate(() => [document.querySelector('#assignDue').getBoundingClientRect().width, document.querySelector('#assignUsers').getBoundingClientRect().width]);
      assert.ok(Math.abs(w[0] - w[1]) <= 1, `${colorScheme}: date input width ${w[0]} equals select width ${w[1]}`);
      await f.learners.selectOption({ index: 0 });
      await f.due.fill(day(-3));
      await f.submit.click();
      await page.locator('#assignDueErr', { hasText: BAD_DATE }).waitFor();
      await assertBelowAndInside(page, '#assignDue', '#assignDueErr');
      await assertBelowAndInside(page, '#assignDue', '#assignDueHint');
      const card = await page.locator('details.card').boundingBox();
      const err = await page.locator('#assignDueErr').boundingBox();
      assert.ok(err.x >= card.x && err.x + err.width <= card.x + card.width + 0.5, `${colorScheme}: error inside the card`);
      assert.ok(await f.submit.isVisible());
      await page.locator('#assignDue').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(SHOTS, `lms11-assign-375-${colorScheme}.png`), fullPage: true });
      await assertClean(page);
      await closePage(page);
    }
  });

  test('LMS-11 TZ: date is sent and shown unchanged, and the hint follows the UTC day, in America/Los_Angeles', async () => {
    const course = await makeCourse('Due Date Course F');
    await makeLearner('Hana Pacific');
    const page = await newPage(browser, srv.base, { ...DESKTOP, timezoneId: 'America/Los_Angeles' });
    // 2026-12-01 20:00 in LA = 2026-12-02 04:00 UTC. Only the browser clock is frozen; assertions stay client-side.
    await page.clock.setFixedTime(new Date('2026-12-01T20:00:00-08:00'));
    await loginAs(page, 'admin');
    assert.equal(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone), 'America/Los_Angeles');
    const bodies = recordRequests(page, '/api/enrollments');
    const f = await openAssign(page, course);
    await f.due.fill('2026-12-01'); // the user's local "today", already yesterday in UTC
    assert.equal(await page.locator('#assignDueHint').innerText(), PAST_HINT, 'hint shows for local today (UTC yesterday)');
    await f.due.fill('2026-12-02');
    assert.equal(await page.locator('#assignDueHint').innerText(), '', 'no hint for UTC today');
    await f.due.fill('2026-12-05');
    await f.learners.selectOption({ label: 'Hana Pacific (learner)' });
    await f.submit.click();
    await page.locator('.toast', { hasText: 'Assigned to 1 learner' }).waitFor();
    assert.equal(JSON.parse(bodies[0]).due_date, '2026-12-05', 'sent unchanged');
    const row = page.locator('tbody tr', { hasText: 'Hana Pacific' });
    await row.waitFor();
    assert.match(await row.innerText(), /Dec 5, 2026/, 'shown as 5 Dec, not 4 Dec');
    await assertClean(page);
    await closePage(page);

    // Positive offset: 2026-12-02 08:00 in Tokyo = 2026-12-01 23:00 UTC; local "yesterday" is UTC today.
    const p2 = await newPage(browser, srv.base, { ...DESKTOP, timezoneId: 'Asia/Tokyo' });
    await p2.clock.setFixedTime(new Date('2026-12-02T08:00:00+09:00'));
    await loginAs(p2, 'admin');
    const g = await openAssign(p2, course);
    await g.due.fill('2026-12-01');
    assert.equal(await p2.locator('#assignDueHint').innerText(), '', 'no hint: 2026-12-01 is UTC today');
    await g.due.fill('2026-11-30');
    assert.equal(await p2.locator('#assignDueHint').innerText(), PAST_HINT);
    await assertClean(p2);
    await closePage(p2);
  });

  test('LMS-11 security: HTML in course title and learner name renders as text on the assign form and report', async () => {
    const course = await makeCourse(`Course ${XSS}`);
    const evil = await makeLearner(`Ivy ${XSS}`);
    const page = await adminPage();
    const f = await openAssign(page, course);
    assert.equal(await page.locator('h1').innerText(), `Course ${XSS}`);
    const opt = f.learners.locator(`option[value="${evil}"]`);
    assert.equal(await opt.innerText(), `Ivy ${XSS} (learner)`);
    await f.learners.selectOption(String(evil));
    await f.submit.click();
    await page.locator('.toast', { hasText: 'Assigned to 1 learner' }).waitFor();
    const row = page.locator('tbody tr', { hasText: 'Ivy' });
    assert.ok((await row.innerText()).includes(XSS));
    assert.equal(await page.locator('main img, #root img').count(), 0, 'no injected <img>');
    await assertClean(page);
    await closePage(page);
  });
});
