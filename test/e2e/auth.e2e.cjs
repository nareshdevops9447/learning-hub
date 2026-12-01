// LMS-7 (T10): browser end-to-end tests for account lockout and admin-issued password reset,
// acceptance criteria 15-17. Run: npm run e2e
// One server (temp LMS_DB, free port) and one Chromium per file. Lockout tests always use FRESH
// users created through the admin API, never the seeded demo accounts (shared by journeys).
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { USERS, startServer, launchBrowser, newPage, assertNoPageErrors, login, loginAs, apiFromPage,
  closePage } = require('./helpers.cjs');

const LOCK_MSG = 'Account locked. Try again later or ask your administrator to reset your password.';
const INVALID_MSG = 'This reset link is invalid or has expired. Ask your administrator for a new one.';
const FORGOT_MSG = 'Forgot your password? Ask your administrator for a reset link.';

let srv, browser, adminToken, seq = 0;

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  const r = await fetch(srv.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: USERS.admin.email, password: USERS.admin.password }) });
  adminToken = (await r.json()).token;
  assert.ok(adminToken, 'admin API token');
});
after(async () => {
  await browser?.close();
  await srv?.stop();
});

/** Admin API call from Node (no browser). */
async function adminApi(path, method = 'GET', body) {
  const r = await fetch(srv.base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}

/** Create a fresh learner through the admin API. */
async function freshUser(name) {
  seq += 1;
  const u = { name: name || `Fresh User ${seq}`, email: `fresh${seq}.${Date.now()}@lms.local`, password: 'orig-pass1', role: 'learner' };
  const r = await adminApi('/api/users', 'POST', u);
  assert.ok(r.status === 200 || r.status === 201, `create user: ${r.status} ${JSON.stringify(r.data)}`);
  const id = (await adminApi('/api/users')).data.find(x => x.email === u.email).id;
  return { ...u, id };
}

async function apiLogin(email, password) {
  const r = await fetch(srv.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }) });
  return r.status;
}

/** Chromium logs expected 4xx API answers as "Failed to load resource"; drop only those statuses. */
function dropExpectedHttpErrors(page, statuses) {
  const re = new RegExp(`status of (${statuses.join('|')})`);
  page.errors = page.errors.filter(e => !(/Failed to load resource/.test(e) && re.test(e)));
}

/** Record every /api/ request the page makes (to prove client-side validation never calls the API). */
function recordApi(page) {
  const calls = [];
  page.on('request', q => { if (new URL(q.url()).pathname.startsWith('/api/')) calls.push(`${q.method()} ${new URL(q.url()).pathname}`); });
  return calls;
}

async function submitLogin(page, email, password) {
  await page.locator('#authForm [name=email]').fill(email);
  await page.locator('#authForm [name=password]').fill(password);
  const resp = page.waitForResponse(r => r.url().endsWith('/api/auth/login'));
  await page.locator('#authBtn').click();
  return (await resp).status();
}

/** Admin page with clipboard permissions granted for the app origin. */
async function adminPage() {
  const page = await newPage(browser, srv.base);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.base });
  await loginAs(page, 'admin');
  return page;
}

async function openPeople(page) {
  await page.goto('/#/people');
  await page.locator('h1', { hasText: 'People' }).waitFor();
  await page.locator('[data-edit]').first().waitFor();
}

describe('LMS-7 lockout and password reset UI', () => {
  test('AC17: login page shows the "Forgot your password?" hint', async () => {
    const page = await newPage(browser, srv.base);
    await page.goto('/');
    await page.locator('#authForm').waitFor();
    assert.equal((await page.locator('#forgotHint').innerText()).trim(), FORGOT_MSG);
    assert.ok(await page.locator('#forgotHint').isVisible());
    assertNoPageErrors(page);
    await closePage(page);
  });

  let locked; // fresh user locked through the UI, reused by the AC15 unlock test
  test('AC17: 5 wrong passwords through the UI lock a fresh user; the 6th (correct) attempt shows the 423 lock message with minutes', async () => {
    locked = await freshUser();
    const page = await newPage(browser, srv.base);
    await page.goto('/');
    for (let i = 1; i <= 5; i++) {
      assert.equal(await submitLogin(page, locked.email, `wrong-${i}`), 401, `attempt ${i} is 401`);
      await page.locator('#err .alert.bad').waitFor();
      assert.match(await page.locator('#err .alert').innerText(), /Invalid email or password/);
      assert.equal(await page.locator('#authForm [name=password]').inputValue(), '', 'password field cleared');
    }
    // correct password now: locked
    assert.equal(await submitLogin(page, locked.email, locked.password), 423);
    const alert = page.locator('#err .alert.warn');
    await alert.waitFor();
    const text = await alert.innerText();
    assert.ok(text.includes(LOCK_MSG), `lock message shown: ${text}`);
    assert.match(text, /You can try again in about 1[45] minutes\./);
    assert.equal(await page.locator('#logoutBtn').count(), 0, 'not signed in');
    assert.equal(await page.locator('#authForm [name=password]').inputValue(), '', 'password cleared after 423');
    dropExpectedHttpErrors(page, [401, 423]);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC15: admin sees the Locked badge and one Unlock button; Unlock clears it and the user can sign in', async () => {
    assert.ok(locked, 'depends on the lockout test');
    const page = await adminPage();
    await openPeople(page);
    const row = page.locator('tbody tr', { hasText: locked.email });
    await row.locator('.badge.bad', { hasText: 'Locked' }).waitFor();
    assert.match(await row.locator('.badge.bad', { hasText: 'Locked' }).getAttribute('title'), /^Locked until /);
    assert.equal(await page.locator('[data-unlock]').count(), 1, 'only the locked user has an Unlock button');
    assert.equal(await row.locator(`[data-unlock="${locked.id}"]`).count(), 1);
    // users that are not locked show no badge
    const adminRow = page.locator('tbody tr', { hasText: USERS.admin.email });
    assert.equal(await adminRow.locator('.badge.bad', { hasText: 'Locked' }).count(), 0);

    await row.locator(`[data-unlock="${locked.id}"]`).click();
    await page.locator('.toast', { hasText: 'is unlocked and can sign in now.' }).waitFor();
    await page.locator(`[data-unlock="${locked.id}"]`).waitFor({ state: 'detached' });
    assert.equal(await page.locator('tbody tr', { hasText: locked.email }).locator('.badge.bad', { hasText: 'Locked' }).count(), 0);
    assert.equal((await adminApi('/api/users')).data.find(u => u.id === locked.id).locked, false);

    // the user signs in at once with the original password (separate context)
    const user = await newPage(browser, srv.base);
    await login(user, locked.email, locked.password);
    assert.match(await user.locator('.userbox').innerText(), new RegExp(locked.name));
    assertNoPageErrors(user);
    await closePage(user);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC15 (neg): instructor and manager see no Create reset link or Unlock', async () => {
    const victim = await freshUser();
    for (let i = 0; i < 5; i++) await apiLogin(victim.email, 'bad');
    assert.equal(await apiLogin(victim.email, victim.password), 423, 'victim locked via API');
    for (const role of ['instructor', 'manager']) {
      const page = await newPage(browser, srv.base);
      await loginAs(page, role);
      await page.goto('/#/people');
      await page.locator('#view h1, main h1').first().waitFor();
      await page.locator('table').first().waitFor();
      assert.equal(await page.locator('[data-reset]').count(), 0, `${role}: no reset buttons`);
      assert.equal(await page.locator('[data-unlock]').count(), 0, `${role}: no unlock buttons`);
      assert.equal(await page.getByText('Create reset link').count(), 0);
      assertNoPageErrors(page);
      await closePage(page);
    }
    await adminApi(`/api/users/${victim.id}/unlock`, 'POST');
  });

  test('AC15 + AC16: Create reset link -> Copy -> open in a new context -> client validation -> reset -> sign in; old links invalid', async () => {
    const user = await freshUser();
    const page = await adminPage();
    await openPeople(page);

    // first link (will be superseded by the second)
    await page.locator(`[data-reset="${user.id}"]`).click();
    await page.locator('#resetDialog[open]').waitFor();
    const firstUrl = await page.locator('#resetUrl').inputValue();
    await page.locator('#resetDone').click();
    await page.locator('#resetDialog').waitFor({ state: 'detached' });

    // second link: dialog with link, Copy button and expiry
    await page.locator(`[data-reset="${user.id}"]`).click();
    const dialog = page.locator('#resetDialog[open]');
    await dialog.waitFor();
    assert.match(await dialog.locator('#resetTitle').innerText(), new RegExp(`Reset link for ${user.name}`));
    const url = await page.locator('#resetUrl').inputValue();
    assert.match(url, new RegExp(`^${srv.base.replace(/[.]/g, '\\.')}/#/reset/[0-9a-f]{64}$`));
    assert.notEqual(url, firstUrl, 'a new token each time');
    assert.equal(await page.locator('#resetUrl').getAttribute('readonly'), '', 'link box is read-only');
    assert.match(await dialog.innerText(), /Expires .+\(in 2[34] hours\)\./);
    await page.locator('#copyLink').click();
    await page.locator('#copyLink', { hasText: 'Copied' }).waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copied, url, 'clipboard holds the link');
    await page.locator('#resetDone').click();
    await page.locator('#resetDialog').waitFor({ state: 'detached' });

    // open the copied link in a NEW, signed-out context
    const r = await newPage(browser, srv.base);
    const calls = recordApi(r);
    await r.goto(copied);
    await r.locator('#resetForm').waitFor();
    assert.match(await r.locator('h1').innerText(), /Set a new password/);
    assert.equal(await r.locator('.sidebar, #sidebar').count(), 0, 'bare page, no app shell');
    assert.equal(await r.locator('#resetForm input[type=password]').count(), 2, 'two password fields');

    // too short: inline error, no API call
    calls.length = 0;
    await r.locator('#pw').fill('abc');
    await r.locator('#pw2').fill('abc');
    await r.locator('#setPw').click();
    assert.equal(await r.locator('#pwErr').innerText(), 'Use at least 6 characters.');
    assert.equal(await r.locator('#pw').getAttribute('aria-invalid'), 'true');
    // mismatch: inline error, no API call
    await r.locator('#pw').fill('newpass1');
    await r.locator('#pw2').fill('newpass2');
    await r.locator('#setPw').click();
    assert.equal(await r.locator('#pw2Err').innerText(), "Passwords don't match.");
    assert.equal(await r.locator('#pw2').getAttribute('aria-invalid'), 'true');
    await r.waitForTimeout(300); // give any (wrong) request time to fire
    assert.deepEqual(calls, [], 'client-side validation makes no API request');

    // valid submit
    await r.locator('#pw2').fill('newpass1');
    const resp = r.waitForResponse(q => q.url().endsWith('/api/auth/reset'));
    await r.locator('#setPw').click();
    assert.equal((await resp).status(), 200);
    assert.deepEqual(calls, ['POST /api/auth/reset'], 'the listener does see API requests (guards the no-call assertion)');
    await r.locator('h1', { hasText: 'Password updated' }).waitFor();
    assert.match(await r.locator('.alert.ok').innerText(), /Your password has been changed/);
    await r.locator('#toSignIn').click();
    await r.locator('#authForm').waitFor();
    await r.locator('#authForm [name=email]').fill(user.email);
    await r.locator('#authForm [name=password]').fill('newpass1');
    await r.locator('#authBtn').click();
    await r.locator('#logoutBtn').waitFor({ state: 'attached' });
    assert.match(await r.locator('.userbox').innerText(), new RegExp(user.name));
    assert.equal(await apiLogin(user.email, user.password), 401, 'old password no longer works');

    // the used link and the superseded first link both show the invalid state
    for (const old of [url, firstUrl]) {
      const o = await newPage(browser, srv.base);
      await o.goto(old);
      await o.locator('h1', { hasText: 'Link not valid' }).waitFor();
      assert.equal((await o.locator('.alert.bad').innerText()).trim(), INVALID_MSG);
      assert.equal(await o.locator('#resetForm').count(), 0);
      dropExpectedHttpErrors(o, [400]);
      assertNoPageErrors(o);
      await closePage(o);
    }
    assertNoPageErrors(r);
    await closePage(r);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC16: a malformed token shows the invalid state straight away without any API call', async () => {
    const page = await newPage(browser, srv.base);
    const calls = recordApi(page);
    for (const bad of ['abc', 'A'.repeat(64), 'g'.repeat(64), 'a'.repeat(63), '%3Cscript%3E']) {
      await page.goto(`/#/reset/${bad}`);
      await page.locator('h1', { hasText: 'Link not valid' }).waitFor();
      assert.equal((await page.locator('.alert.bad').innerText()).trim(), INVALID_MSG, `token ${bad}`);
      assert.ok(await page.locator('a[href="#/dashboard"]').isVisible(), 'link back to sign in');
    }
    assert.deepEqual(calls.filter(c => c.includes('/api/auth/reset')), [], 'no reset API call for malformed tokens');
    // a well-formed but unknown token is checked by the server and shows the same state
    await page.goto(`/#/reset/${'a'.repeat(64)}`);
    await page.locator('h1', { hasText: 'Link not valid' }).waitFor();
    assert.ok(calls.includes('POST /api/auth/reset/check'));
    dropExpectedHttpErrors(page, [400, 401]);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC16 (edge): the reset page works while another user is signed in in the same browser', async () => {
    const user = await freshUser();
    const page = await adminPage();
    const { url } = (await apiFromPage(page, `/api/users/${user.id}/reset-link`, 'POST')).data;
    await page.goto(url);
    await page.locator('#resetForm').waitFor();
    assert.equal(await page.locator('#logoutBtn').count(), 0, 'bare page even when signed in');
    await page.locator('#pw').fill('changed1');
    await page.locator('#pw2').fill('changed1');
    await page.locator('#setPw').click();
    await page.locator('h1', { hasText: 'Password updated' }).waitFor();
    assert.equal(await apiLogin(user.email, 'changed1'), 200);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC16 at 375px: reset form and errors fit without horizontal scroll (light and dark)', async () => {
    const user = await freshUser();
    for (const colorScheme of ['light', 'dark']) {
      const { url } = (await adminApi(`/api/users/${user.id}/reset-link`, 'POST')).data;
      const page = await newPage(browser, srv.base, { viewport: { width: 375, height: 740 }, colorScheme });
      await page.goto(url);
      await page.locator('#resetForm').waitFor();
      await page.locator('#pw').fill('abc');
      await page.locator('#pw2').fill('abd');
      await page.locator('#setPw').click();
      await page.locator('#pwErr', { hasText: 'Use at least 6 characters.' }).waitFor();
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(sw <= 375, `${colorScheme}: scrollWidth ${sw} <= 375`);
      assertNoPageErrors(page);
      await closePage(page);
    }
  });

  test('security: a user name with HTML is escaped on People, in the reset dialog and on the reset page', async () => {
    const evil = '<img src=x onerror="window.__xss=1">';
    const user = await freshUser(evil);
    for (let i = 0; i < 5; i++) await apiLogin(user.email, 'bad'); // locked, so the Unlock label renders too
    const page = await adminPage();
    await openPeople(page);
    const row = page.locator('tbody tr', { hasText: user.email });
    assert.ok((await row.innerText()).includes(evil), 'name rendered as text');
    await row.locator('.badge.bad', { hasText: 'Locked' }).waitFor();
    await page.locator(`[data-reset="${user.id}"]`).click();
    await page.locator('#resetDialog[open]').waitFor();
    assert.ok((await page.locator('#resetTitle').innerText()).includes(evil));
    const url = await page.locator('#resetUrl').inputValue();
    await page.locator('#resetDone').click();
    const r = await newPage(browser, srv.base);
    await r.goto(url);
    await r.locator('#resetForm').waitFor();
    for (const p of [page, r]) {
      assert.equal(await p.evaluate(() => window.__xss), undefined, 'no script ran');
      assert.equal(await p.locator('img[src="x"]').count(), 0, 'no injected <img>');
    }
    assertNoPageErrors(r);
    await closePage(r);
    assertNoPageErrors(page);
    await closePage(page);
    await adminApi(`/api/users/${user.id}/unlock`, 'POST');
  });
});
