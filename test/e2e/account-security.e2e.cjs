// T7 (Sprint 3): browser end-to-end tests for LMS-17 (password minimum on Add user), LMS-25 (role 400 inline),
// LMS-18 (admin password change: warning, Save label, toast and real effects) and LMS-19 (whitespace-only passwords).
// Plans: docs/qa/LMS-17-19-25-test-plan.md, docs/qa/LMS-18-test-plan.md. UX: docs/design/LMS-17-18-25-user-forms.md,
// review docs/design/sprint-3-ux-review.md (accepted deviation: the register form blocks only whitespace-only passwords
// inline; short non-blank ones go to the server and show the form-level alert). Run: npm run e2e
//
// One server (temp LMS_DB, free port) and one Chromium per file; every test opens its own context and uses FRESH users
// created through the admin API (never the seeded accounts other files rely on). Server 400s that the client blocks
// first are produced by rewriting the request body with page.route, so the REAL server answers. Chromium logs a
// "Failed to load resource … 4xx" line for each deliberate 4xx: only those lines are filtered; any other console error
// or pageerror fails the test. Screenshots go to $E2E_SHOTS (default <os tmpdir>/lms-e2e-shots), never to the repo.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { USERS, startServer, launchBrowser, newPage, login, loginAs, apiFromPage, waitUntil, closePage } = require('./helpers.cjs');

const SHOTS = process.env.E2E_SHOTS || path.join(os.tmpdir(), 'lms-e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-US' };

const CLIENT_PW = 'Use at least 6 characters.';
const PW_MSG = 'Password must be at least 6 characters';
const ROLE_MSG = 'Role must be learner, instructor, manager or admin';
const REG_MSG = 'Name, email and a password of 6+ characters are required';
const REQ_MSG = 'Name, email and password are required';
const INVALID_LINK = 'This reset link is invalid or has expired. Ask your administrator for a new one.';
const SPACES = '      ';   // six spaces
const XSS = '<img src=x onerror="window.__xss=1">';

let srv, browser, adminToken, seq = 0;
const uniq = (tag) => `${tag}${Date.now().toString(36)}${++seq}@test.local`;

async function api(token, p, method = 'GET', body) {
  const r = await fetch(srv.base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}
const admin = (p, method, body) => api(adminToken, p, method, body);
const userByEmail = async (email) => (await admin('/api/users')).data.find(u => u.email === email.toLowerCase());
async function freshUser(name, extra = {}) {
  const u = { name, email: uniq('u'), password: 'orig-pass1', role: 'learner', ...extra };
  const r = await admin('/api/users', 'POST', u);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { ...u, id: (await userByEmail(u.email)).id };
}
const apiLogin = async (email, password) => (await api(null, '/api/auth/login', 'POST', { email, password }));

/** Page with every toast recorded (toasts leave the DOM after a few seconds). */
async function recPage(opts = DESKTOP) {
  const page = await newPage(browser, srv.base, opts);
  await page.addInitScript(() => {
    window.__toasts = [];
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList?.contains('toast')) window.__toasts.push(n.textContent); })))
      .observe(document, { childList: true, subtree: true });
  });
  return page;
}
const toasts = (page) => page.evaluate(() => window.__toasts.slice());
const EXPECTED_4XX = /^console\.error: Failed to load resource: the server responded with a status of 4\d\d\b/;
async function assertClean(page, { allow4xx = false } = {}) {
  const errs = allow4xx ? page.errors.filter(e => !EXPECTED_4XX.test(e)) : page.errors;
  assert.deepEqual(errs, [], `page errors:\n${errs.join('\n')}`);
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no injected script ran');
}
/** Record requests to an API path (method + parsed body). */
function recordApi(page, pathname, method) {
  const seen = [];
  page.on('request', r => { const u = new URL(r.url()); if (u.pathname === pathname && r.method() === method) seen.push(JSON.parse(r.postData() || 'null')); });
  return seen;
}
/** Rewrite the JSON body of the next matching request so the real server answers to it. */
async function rewriteBody(page, glob, method, patch) {
  await page.route(glob, route => {
    if (route.request().method() !== method) return route.continue();
    const body = JSON.parse(route.request().postData() || '{}');
    return route.continue({ postData: JSON.stringify({ ...body, ...patch }) });
  });
}
const activeId = (page) => page.evaluate(() => document.activeElement?.id);
async function assertFieldError(page, input, errId, text) {
  await page.locator(`#${errId}`).filter({ hasText: text }).waitFor();
  assert.equal(await page.locator(`#${errId}`).innerText(), text);
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  assert.match(await input.getAttribute('aria-describedby') || '', new RegExp(`^${errId}\\b`), `${errId} first in aria-describedby`);
  assert.equal(await activeId(page), await input.getAttribute('id'), 'focus on the invalid field');
}
const noHScroll = async (page, tag) => {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= 375, `${tag}: scrollWidth ${sw} <= 375`);
};

async function adminPage(opts = DESKTOP) {
  const page = await recPage(opts);
  await loginAs(page, 'admin');
  await page.goto('/#/people');
  await page.locator('h1', { hasText: 'People' }).waitFor();
  await page.locator('[data-edit]').first().waitFor();
  return page;
}
/** The Add user / Edit user form, located by labels. */
function userForm(page) {
  const f = page.locator('#uf');
  return {
    form: f,
    name: f.getByLabel('Name', { exact: true }),
    email: f.getByLabel('Email', { exact: true }),
    pw: f.getByLabel('Password', { exact: true }),
    newPw: f.getByLabel('New password (optional)', { exact: true }),
    role: f.getByLabel('Role', { exact: true }),
    save: f.locator('#ufSave'),
    cancel: f.getByRole('button', { name: 'Cancel' }),
  };
}
async function openAdd(page) {
  await page.getByRole('button', { name: /add user/i }).click();
  await page.locator('#uf').waitFor();
  return userForm(page);
}
async function openEdit(page, user) {
  await page.locator(`[data-edit="${user.id}"]`).click();
  await page.locator('#uf').waitFor();
  return userForm(page);
}

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await apiLogin(USERS.admin.email, USERS.admin.password)).data.token;
  assert.ok(adminToken);
});
after(async () => { await browser?.close(); await srv?.stop(); });

// ==================================================================== LMS-17
describe('LMS-17 password minimum on Add user (AC4)', () => {
  test('LMS-17 AC4: a short password is refused inline on Add user without a request; typing clears it', async () => {
    const page = await adminPage();
    const posts = recordApi(page, '/api/users', 'POST');
    const f = await openAdd(page);
    assert.equal(await page.locator('#ufPwHint').innerText(), 'At least 6 characters.');
    const email = uniq('short');
    await f.name.fill('Short Pw'); await f.email.fill(email); await f.pw.fill('abc');
    await f.save.click();
    await assertFieldError(page, f.pw, 'ufPwErr', CLIENT_PW);
    assert.match(await f.pw.getAttribute('aria-describedby'), /ufPwHint/, 'hint stays in the description');
    assert.equal(posts.length, 0, 'no request for a client-side error');
    assert.equal(await userByEmail(email), undefined, 'no user created');
    await f.pw.type('d');
    assert.equal(await page.locator('#ufPwErr').innerText(), '');
    assert.equal(await f.pw.getAttribute('aria-invalid'), null);
    assert.deepEqual(await toasts(page), []);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-17 AC4: a real server 400 "Password must…" is shown inline under Password; nothing is created', async () => {
    const page = await adminPage();
    const f = await openAdd(page);
    await rewriteBody(page, '**/api/users', 'POST', { password: '12345' });
    const statuses = [];
    page.on('response', r => { if (new URL(r.url()).pathname === '/api/users' && r.request().method() === 'POST') statuses.push(r.status()); });
    const email = uniq('srvpw');
    await f.name.fill('Server Pw'); await f.email.fill(email); await f.pw.fill('secret1');
    await f.save.click();
    await assertFieldError(page, f.pw, 'ufPwErr', PW_MSG);
    assert.deepEqual(statuses, [400]);
    assert.equal(await userByEmail(email), undefined, 'nothing created');
    assert.equal(await f.name.inputValue(), 'Server Pw', 'form stays open with its values');
    assert.equal(await f.save.isDisabled(), false);
    assert.deepEqual(await toasts(page), [], 'inline, not a toast');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-17 (order, UX m1): with Name missing the server "required" message wins; no client password error', async () => {
    const page = await adminPage();
    const posts = recordApi(page, '/api/users', 'POST');
    const f = await openAdd(page);
    await f.email.fill(uniq('noname')); await f.pw.fill('abc');
    await f.save.click();
    await waitUntil(async () => (await toasts(page)).includes(REQ_MSG), { message: 'required toast' });
    assert.equal(posts.length, 1, 'the request is sent so the server can apply its order');
    assert.equal(await page.locator('#ufPwErr').innerText(), '', 'no password error before "required"');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-17 UX: Edit user refuses a short new password inline without a request; a valid one saves', async () => {
    const target = await freshUser('Edith Short');
    const page = await adminPage();
    const puts = recordApi(page, `/api/users/${target.id}`, 'PUT');
    const f = await openEdit(page, target);
    assert.equal(await page.locator('#ufPwHint').innerText(), 'At least 6 characters. Leave empty to keep the current password.');
    await f.newPw.fill('12345');
    await f.save.click();
    await assertFieldError(page, f.newPw, 'ufPwErr', CLIENT_PW);
    assert.equal(puts.length, 0);
    assert.equal((await apiLogin(target.email, target.password)).status, 200, 'old password still works');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-17 AC2 (UI): an exactly 6-character password creates the user, who can sign in', async () => {
    const page = await adminPage();
    const f = await openAdd(page);
    const email = uniq('six');
    await f.name.fill('Six Chars'); await f.email.fill(email); await f.pw.fill('abcdef');
    await f.save.click();
    await waitUntil(async () => (await toasts(page)).includes('Saved'), { message: 'Saved toast' });
    assert.equal((await apiLogin(email, 'abcdef')).status, 200);
    await assertClean(page);
    await closePage(page);
  });
});

// ==================================================================== LMS-25
describe('LMS-25 role validation UI', () => {
  test('LMS-25 UX: role options read Learner / Manager / Instructor / Admin and send the raw values; the table shows labels', async () => {
    const page = await adminPage();
    const f = await openAdd(page);
    const opts = await f.role.locator('option').evaluateAll(os => os.map(o => [o.value, o.textContent.trim()]));
    assert.deepEqual(opts, [['learner', 'Learner'], ['manager', 'Manager'], ['instructor', 'Instructor'], ['admin', 'Admin']]);
    const posts = recordApi(page, '/api/users', 'POST');
    const email = uniq('mgr');
    await f.name.fill('Role Label'); await f.email.fill(email); await f.pw.fill('secret1');
    await f.role.selectOption({ label: 'Manager' });
    await f.save.click();
    await page.locator('tbody tr', { hasText: email }).waitFor();
    assert.equal(posts[0].role, 'manager');
    const rowText = await page.locator('tbody tr', { hasText: email }).innerText();
    assert.match(rowText, /\bManager\b/, 'People table shows the readable role (UX m4)');
    assert.doesNotMatch(rowText, /\bmanager\b/);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-25: a real server role 400 on Add is shown inline on the select; nothing is saved', async () => {
    const page = await adminPage();
    const f = await openAdd(page);
    await rewriteBody(page, '**/api/users', 'POST', { role: 'root' });
    const email = uniq('root');
    await f.name.fill('Root Try'); await f.email.fill(email); await f.pw.fill('secret1');
    await f.save.click();
    await assertFieldError(page, f.role, 'ufRoleErr', ROLE_MSG);
    assert.equal(await userByEmail(email), undefined, 'nothing created');
    assert.equal(await f.email.inputValue(), email, 'form open with its values');
    assert.deepEqual(await toasts(page), []);
    await f.role.selectOption('instructor');
    assert.equal(await page.locator('#ufRoleErr').innerText(), '', 'changing the role clears the error');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-25 AC1 (UI): a role 400 on Edit saves no other field either (name, password, sessions)', async () => {
    const target = await freshUser('Rhea Role');
    const targetToken = (await apiLogin(target.email, target.password)).data.token;
    const page = await adminPage();
    const f = await openEdit(page, target);
    await rewriteBody(page, `**/api/users/${target.id}`, 'PUT', { role: 'Admin' });
    await f.name.fill('Renamed Rhea'); await f.newPw.fill('brandnew1');
    await f.save.click();
    await assertFieldError(page, f.role, 'ufRoleErr', ROLE_MSG);
    const row = await userByEmail(target.email);
    assert.deepEqual([row.name, row.role], ['Rhea Role', 'learner'], 'nothing saved');
    assert.equal((await apiLogin(target.email, target.password)).status, 200, 'password unchanged');
    assert.equal((await api(targetToken, '/api/me')).status, 200, 'session not revoked');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-25 AC4 (UI): with several client errors, the first by the order is shown (email before password)', async () => {
    const page = await adminPage();
    const posts = recordApi(page, '/api/users', 'POST');
    const f = await openAdd(page);
    await f.name.fill('Order Check'); await f.email.fill('not-an-email'); await f.pw.fill('abc');
    await f.save.click();
    await assertFieldError(page, f.email, 'ufEmailErr', 'Enter a valid email address');
    assert.equal(await page.locator('#ufPwErr').innerText(), '', 'only the first error is shown');
    assert.equal(posts.length, 0);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-25 UX: the role error fits at 375px in light and dark', async () => {
    for (const colorScheme of ['light', 'dark']) {
      const page = await adminPage({ ...MOBILE, colorScheme });
      const f = await openAdd(page);
      await rewriteBody(page, '**/api/users', 'POST', { role: 'root' });
      await f.name.fill('Mobile Role'); await f.email.fill(uniq('m')); await f.pw.fill('secret1');
      await f.save.click();
      await assertFieldError(page, f.role, 'ufRoleErr', ROLE_MSG);
      await noHScroll(page, `role error ${colorScheme}`);
      const [fg, bg] = await page.locator('#ufRoleErr').evaluate(e => [getComputedStyle(e).color, getComputedStyle(document.body).backgroundColor]);
      assert.notEqual(fg, bg);
      await page.screenshot({ path: path.join(SHOTS, `lms25-role-375-${colorScheme}.png`), fullPage: true });
      await assertClean(page, { allow4xx: true });
      await closePage(page);
    }
  });
});

// ==================================================================== LMS-18
describe('LMS-18 admin password change UI', () => {
  test('LMS-18 UX: the warning and the Save label follow the password field (other user)', async () => {
    const target = await freshUser('Tara Target');
    const page = await adminPage();
    const f = await openEdit(page, target);
    const warn = page.locator('#ufPwWarn');
    assert.equal(await warn.isVisible(), false, 'no warning while the field is empty');
    assert.equal((await f.save.innerText()).trim(), 'Save');
    await f.newPw.fill('n');
    await warn.waitFor();
    assert.equal((await warn.innerText()).trim(),
      "Saving signs Tara out on every device and cancels any reset link you sent them. They'll need this new password to sign in.");
    assert.match(await f.newPw.getAttribute('aria-describedby'), /\bufPwWarn\b/);
    assert.equal(await warn.getAttribute('role'), null, 'not a live region');
    await page.getByRole('button', { name: 'Save and sign out Tara' }).waitFor();
    await f.newPw.fill('');
    assert.equal(await warn.isVisible(), false);
    assert.doesNotMatch(await f.newPw.getAttribute('aria-describedby') || '', /ufPwWarn/);
    assert.equal((await f.save.innerText()).trim(), 'Save');
    // UX m2: Cancel returns focus to the row's Edit button.
    await f.cancel.click();
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.edit), String(target.id));
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-18: saving signs the user out, cancels the reset link, and shows the exact toast', async () => {
    const target = await freshUser('Tom Victim');
    // The user is signed in elsewhere, and a reset link was issued earlier.
    const victim = await newPage(browser, srv.base, DESKTOP);
    await login(victim, target.email, target.password);
    assert.equal((await apiFromPage(victim, '/api/me')).status, 200);
    const link = (await admin(`/api/users/${target.id}/reset-link`, 'POST')).data;
    const token = new URL(link.url).hash.split('/').pop();
    assert.equal((await api(null, '/api/auth/reset/check', 'POST', { token })).status, 200, 'link usable before');

    const page = await adminPage();
    const f = await openEdit(page, target);
    await f.newPw.fill('admin-set-1');
    await page.getByRole('button', { name: 'Save and sign out Tom' }).click();
    const expected = 'Password changed. Tom Victim is signed out everywhere, and any reset link you sent them no longer works.';
    await waitUntil(async () => (await toasts(page)).includes(expected), { message: 'password-changed toast' });
    // UX m2: after Save, focus goes back to that row's Edit button.
    await waitUntil(async () => (await page.evaluate(() => document.activeElement?.dataset?.edit)) === String(target.id), { message: 'focus on Edit' });

    // Real effects: the other session is dead, the link is invalid, the new password works.
    assert.equal((await apiFromPage(victim, '/api/me')).status, 401, "the user's session is revoked");
    assert.equal((await apiLogin(target.email, 'admin-set-1')).status, 200);
    assert.equal((await apiLogin(target.email, target.password)).status, 401);
    const linkPage = await newPage(browser, srv.base, DESKTOP);
    await linkPage.goto(new URL(link.url).hash ? '/' + new URL(link.url).hash : link.url);
    await linkPage.getByText(INVALID_LINK).waitFor();
    linkPage.errors = linkPage.errors.filter(e => !EXPECTED_4XX.test(e));
    await assertClean(linkPage);
    victim.errors = victim.errors.filter(e => !EXPECTED_4XX.test(e));
    await assertClean(page);
    await Promise.all([closePage(page), closePage(victim), closePage(linkPage)]);
  });

  test('LMS-18 UX m5: a locked user gets the combined "unlocked and signed out" toast and is unlocked', async () => {
    const target = await freshUser('Lou Locked');
    for (let i = 0; i < 5; i++) await apiLogin(target.email, 'wrong-pass');
    assert.equal((await apiLogin(target.email, target.password)).status, 423, 'locked');
    const page = await adminPage();
    const f = await openEdit(page, target);
    await f.newPw.fill('unlocked-1');
    await page.getByRole('button', { name: 'Save and sign out Lou' }).click();
    const expected = 'Password changed. Lou Locked is unlocked and signed out everywhere, and any reset link you sent them no longer works.';
    await waitUntil(async () => (await toasts(page)).includes(expected), { message: 'locked-user toast' });
    assert.equal((await apiLogin(target.email, 'unlocked-1')).status, 200, 'unlocked with the new password');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-18 UX: editing yourself shows the self warning with no reset-link text, and Save stays "Save"', async () => {
    const page = await adminPage();
    const me = await userByEmail(USERS.admin.email);
    const f = await openEdit(page, me);
    await f.newPw.fill('x');
    const warn = page.locator('#ufPwWarn');
    await warn.waitFor();
    assert.equal((await warn.innerText()).trim(), 'Saving signs you out on your other devices. You stay signed in here.');
    assert.equal((await f.save.innerText()).trim(), 'Save');
    await f.cancel.click();   // not saved: the suite's admin API session must survive
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-18 UX: the warning fits at 375px in light and dark; HTML in the name renders as text', async () => {
    const target = await freshUser(`<b>Xav</b>ier ${XSS}`);   // first word has markup; the full name (People table) has a payload
    for (const colorScheme of ['light', 'dark']) {
      const page = await adminPage({ ...MOBILE, colorScheme });
      const f = await openEdit(page, target);
      await f.newPw.fill('new-pass-1');
      const warn = page.locator('#ufPwWarn');
      await warn.waitFor();
      assert.match(await warn.innerText(), /^Saving signs <b>Xav<\/b>ier out on every device/, 'first name rendered as text');
      assert.equal(await warn.locator('b').count(), 0, 'no markup injected');
      await noHScroll(page, `warning ${colorScheme}`);
      const box = await warn.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 375, 'warning inside the viewport');
      await page.screenshot({ path: path.join(SHOTS, `lms18-warning-375-${colorScheme}.png`), fullPage: true });
      await f.cancel.click();
      await assertClean(page);
      await closePage(page);
    }
  });
});

// ==================================================================== LMS-19
describe('LMS-19', () => {
  test('LMS-19 AC3: register refuses a whitespace-only password inline without calling the API', async () => {
    const page = await recPage();
    const calls = recordApi(page, '/api/auth/register', 'POST');
    await page.goto('/');
    await page.locator('#switch').click();
    const pw = page.locator('#authForm').getByLabel('Password', { exact: true });
    await page.locator('#authForm').getByLabel('Full name').fill('Space Person');
    await page.locator('#authForm').getByLabel('Email').fill(uniq('space'));
    await pw.fill(SPACES);
    await page.locator('#authBtn').click();
    await assertFieldError(page, pw, 'authPwErr', CLIENT_PW);
    assert.equal(calls.length, 0, 'no API call');
    await pw.type('x');
    assert.equal(await page.locator('#authPwErr').innerText(), '');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-19 (accepted deviation): a short non-blank password on register goes to the server and shows the form-level alert', async () => {
    const page = await recPage();
    const calls = recordApi(page, '/api/auth/register', 'POST');
    await page.goto('/');
    await page.locator('#switch').click();
    const email = uniq('shortreg');
    await page.locator('#authForm').getByLabel('Full name').fill('Short Reg');
    await page.locator('#authForm').getByLabel('Email').fill(email);
    await page.locator('#authForm').getByLabel('Password', { exact: true }).fill('abc');
    await page.locator('#authBtn').click();
    await page.locator('#err .alert', { hasText: REG_MSG }).waitFor();
    assert.equal(calls.length, 1);
    assert.equal(await userByEmail(email), undefined);
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-19 AC1 (UI): a server whitespace 400 on register is shown in the form-level alert; nothing created', async () => {
    const page = await recPage();
    await rewriteBody(page, '**/api/auth/register', 'POST', { password: SPACES });
    await page.goto('/');
    await page.locator('#switch').click();
    const email = uniq('srvspace');
    await page.locator('#authForm').getByLabel('Full name').fill('Server Space');
    await page.locator('#authForm').getByLabel('Email').fill(email);
    await page.locator('#authForm').getByLabel('Password', { exact: true }).fill('secret1');
    await page.locator('#authBtn').click();
    await page.locator('#err .alert', { hasText: REG_MSG }).waitFor();
    assert.equal(await userByEmail(email), undefined);
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-19: Add user refuses a whitespace-only password inline (no request); a server whitespace 400 is inline too', async () => {
    const page = await adminPage();
    const posts = recordApi(page, '/api/users', 'POST');
    const f = await openAdd(page);
    const email = uniq('uspace');
    await f.name.fill('Space Add'); await f.email.fill(email); await f.pw.fill(SPACES);
    await f.save.click();
    await assertFieldError(page, f.pw, 'ufPwErr', CLIENT_PW);
    assert.equal(posts.length, 0);
    await rewriteBody(page, '**/api/users', 'POST', { password: '\t\t\t\t\t\t' });
    await f.pw.fill('secret1');
    await f.save.click();
    await assertFieldError(page, f.pw, 'ufPwErr', PW_MSG);
    assert.equal(await userByEmail(email), undefined, 'nothing created');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-19: Edit user refuses a whitespace-only new password inline without a request', async () => {
    const target = await freshUser('Wendy Space');
    const page = await adminPage();
    const puts = recordApi(page, `/api/users/${target.id}`, 'PUT');
    const f = await openEdit(page, target);
    await f.newPw.fill(SPACES);
    await f.save.click();
    await assertFieldError(page, f.newPw, 'ufPwErr', CLIENT_PW);
    assert.equal(puts.length, 0);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-19 AC3: the reset page refuses a whitespace-only password inline (no request); the link stays usable; a server 400 is inline', async () => {
    const target = await freshUser('Rita Reset');
    const link = (await admin(`/api/users/${target.id}/reset-link`, 'POST')).data;
    const hash = new URL(link.url).hash;
    const token = hash.split('/').pop();
    const page = await recPage();
    const calls = recordApi(page, '/api/auth/reset', 'POST');
    await page.goto('/' + hash);
    const pw = page.getByLabel('New password', { exact: true });
    await pw.waitFor();
    await pw.fill(SPACES);
    await page.getByLabel('Confirm new password').fill(SPACES);
    await page.locator('#setPw').click();
    await assertFieldError(page, pw, 'pwErr', CLIENT_PW);
    assert.equal(calls.length, 0, 'no API call');
    assert.equal((await api(null, '/api/auth/reset/check', 'POST', { token })).status, 200, 'link still usable');
    // Server side: the body is rewritten to whitespace; the real server refuses it and the token survives.
    await rewriteBody(page, '**/api/auth/reset', 'POST', { password: ' \t \n  ' });
    await pw.fill('goodpass1');
    await page.getByLabel('Confirm new password').fill('goodpass1');
    await page.locator('#setPw').click();
    await assertFieldError(page, pw, 'pwErr', PW_MSG);
    assert.equal((await api(null, '/api/auth/reset/check', 'POST', { token })).status, 200, 'link still usable after the 400');
    assert.equal((await apiLogin(target.email, target.password)).status, 200, 'password unchanged');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-19 AC2 (UI): a password with surrounding spaces is sent untrimmed from Add user', async () => {
    const page = await adminPage();
    const posts = recordApi(page, '/api/users', 'POST');
    const f = await openAdd(page);
    const email = uniq('trim');
    await f.name.fill('Trim Test'); await f.email.fill(email); await f.pw.fill(' abc def ');
    await f.save.click();
    await waitUntil(async () => (await toasts(page)).includes('Saved'), { message: 'Saved toast' });
    assert.equal(posts[0].password, ' abc def ');
    assert.equal((await apiLogin(email, ' abc def ')).status, 200);
    assert.equal((await apiLogin(email, 'abc def')).status, 401);
    await assertClean(page, { allow4xx: false });
    await closePage(page);
  });

  test('LMS-19 AC3: the register error fits at 375px in light and dark', async () => {
    for (const colorScheme of ['light', 'dark']) {
      const page = await recPage({ ...MOBILE, colorScheme });
      await page.goto('/');
      await page.locator('#switch').click();
      await page.locator('#authForm').getByLabel('Full name').fill('Mobile Space');
      await page.locator('#authForm').getByLabel('Email').fill(uniq('ms'));
      const pw = page.locator('#authForm').getByLabel('Password', { exact: true });
      await pw.fill(SPACES);
      await page.locator('#authBtn').click();
      await assertFieldError(page, pw, 'authPwErr', CLIENT_PW);
      await noHScroll(page, `register ${colorScheme}`);
      await page.screenshot({ path: path.join(SHOTS, `lms19-register-375-${colorScheme}.png`), fullPage: true });
      await assertClean(page);
      await closePage(page);
    }
  });
});
