// LMS-3 (T11): browser end-to-end tests for the notifications bell and panel, acceptance
// criteria 7-8 (plus the AC6 completion path seen through the UI). Run: npm run e2e
// One server (temp LMS_DB, free port) and one Chromium per file. Tests run in order and build on
// each other's state. Due dates are set as admin through POST /api/enrollments, relative to the
// server's UTC "today", using courses created by this file (seeded due dates are cleared first).
// Every test asserts there were no page/console errors (LMS-2 AC2).
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { USERS, startServer, launchBrowser, newPage, assertNoPageErrors, loginAs, waitUntil,
  closePage } = require('./helpers.cjs');

const XSS_TITLE = 'Safety <img src=x onerror="window.__xss=1"> rules';
const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, locale: 'en-US' };

let srv, browser, adminToken;
const ids = {};      // user ids by USERS key
const C = {};        // course ids by key
const L = {};        // the single text lesson id of each course

/** YYYY-MM-DD n days from today (UTC, as the server computes it). */
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
/** How the panel formats a due date (en-US locale, UTC). */
const fmt = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

async function api(token, path, method = 'GET', body) {
  const r = await fetch(srv.base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await r.json().catch(() => null);
  assert.ok(r.ok, `${method} ${path} -> ${r.status} ${JSON.stringify(data)}`);
  return data;
}
async function tokenFor(who) {
  const r = await fetch(srv.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: USERS[who].email, password: USERS[who].password }) });
  return (await r.json()).token;
}
const admin = (path, method, body) => api(adminToken, path, method, body);
const assign = (who, course, due) => admin('/api/enrollments', 'POST', { user_ids: [ids[who]], course_id: C[course], due_date: due });

/** A published course with one module and one text lesson (so completing the lesson = 100%). */
async function makeCourse(key, title) {
  const c = await admin('/api/courses', 'POST', { title, description: 'LMS-3 e2e', published: true });
  const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'Module' });
  const l = await admin(`/api/modules/${m.id}/lessons`, 'POST', { title: `${key} lesson`, type: 'text', content: 'Read me.' });
  C[key] = c.id; L[key] = l.id;
}

const bell = (p) => p.locator('.bell-btn:visible');
const badge = (p) => p.locator('.bell-btn:visible .bell-count');
const items = (p) => p.locator('#notifPanel a.item');
async function openPanel(p) {
  await bell(p).click();
  await p.locator('#notifPanel').waitFor();
  await p.locator('#notifPanel a.item, #notifPanel .notif-empty').first().waitFor();
}
/** Wait until the visible bell's label says the notifications fetch finished with n items. */
async function waitForCount(p, n) {
  const want = n ? `Notifications, ${n} item${n === 1 ? '' : 's'}` : 'Notifications, none';
  await waitUntil(async () => (await bell(p).getAttribute('aria-label')) === want,
    { message: `bell label "${want}"`, timeout: 10000 });
}
const navigate = async (p, hash) => {
  await p.evaluate(h => { location.hash = h; }, hash);
  await p.waitForFunction(h => location.hash === h, hash);
};

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = await tokenFor('admin');
  const users = await admin('/api/users');
  for (const [k, u] of Object.entries(USERS)) ids[k] = users.find(x => x.email === u.email).id;
  // Neutralise seeded due dates so the counts below depend only on this file's data.
  const seeded = (await admin('/api/courses')).find(c => c.title === 'Workplace Safety Essentials');
  await admin('/api/enrollments', 'POST', { user_ids: [ids.learner, ids.lina], course_id: seeded.id, due_date: '' });

  await makeCourse('A', 'Anti-Bribery Basics');      // Leo -5 (overdue), Lina -3 (team_overdue for Maya)
  await makeCourse('B', 'Business Continuity');      // Leo today (due_soon, "Due today")
  await makeCourse('X', XSS_TITLE);                  // Leo +1 ("Due in 1 day"), title must render as text
  await makeCourse('D', 'Data Handling');            // Leo +2 ("Due in 2 days")
  await makeCourse('F', 'Fire Marshal Refresher');   // Leo +4: outside the 3-day window, no item
  await assign('learner', 'A', day(-5));
  await assign('learner', 'B', day(0));
  await assign('learner', 'X', day(1));
  await assign('learner', 'D', day(2));
  await assign('learner', 'F', day(4));
  await assign('lina', 'A', day(-3));
});
after(async () => {
  await browser?.close();
  await srv?.stop();
});

describe('LMS-3 notifications bell (AC7-8)', () => {
  test('AC7: learner sees the bell with a badge equal to the API count', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await loginAs(page, 'learner');
    await waitForCount(page, 4);
    assert.equal((await badge(page).textContent()).trim(), '4');
    assert.ok(await badge(page).isVisible());
    // desktop: the sidebar bell is the visible one, the topbar bell is hidden
    assert.ok(await page.locator('.sidebar .bell-btn').isVisible());
    assert.equal(await page.locator('.topbar .bell-btn').isVisible(), false);
    const apiCount = await page.evaluate(async () => (await (await fetch('/api/notifications',
      { headers: { Authorization: `Bearer ${localStorage.getItem('lms_token')}` } })).json()).count);
    assert.equal(apiCount, 4);
    // no duplicate ids in the shell (two bells are rendered)
    const dupes = await page.locator('[id]').evaluateAll(els => { const s = els.map(e => e.id); return s.length - new Set(s).size; });
    assert.equal(dupes, 0);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC8: panel lists title, due date and status text in due-date order, with course links; XSS title renders as text', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await loginAs(page, 'learner');
    await waitForCount(page, 4);
    assert.equal(await bell(page).getAttribute('aria-expanded'), 'false');
    await openPanel(page);
    assert.equal(await bell(page).getAttribute('aria-expanded'), 'true');
    assert.match(await page.locator('#notifTitle').innerText(), /Notifications \(4\)/);

    const expected = [
      { key: 'A', title: 'Anti-Bribery Basics', status: 'Overdue', due: day(-5) },
      { key: 'B', title: 'Business Continuity', status: 'Due today', due: day(0) },
      { key: 'X', title: XSS_TITLE, status: 'Due in 1 day', due: day(1) },
      { key: 'D', title: 'Data Handling', status: 'Due in 2 days', due: day(2) },
    ];
    assert.equal(await items(page).count(), expected.length);
    for (const [i, e] of expected.entries()) {
      const it = items(page).nth(i);
      assert.equal((await it.locator('.title').innerText()).trim(), e.title, `item ${i} title`);
      assert.equal((await it.locator('.badge').innerText()).trim(), e.status, `item ${i} status`);
      assert.match(await it.innerText(), new RegExp(`Due ${fmt(e.due)}`), `item ${i} due date`);
      assert.equal(await it.getAttribute('href'), `#/course/${C[e.key]}`, `item ${i} link`);
    }
    const panelText = await page.locator('#notifPanel').innerText();
    assert.ok(!panelText.includes('Fire Marshal'), 'a course due in 4 days is not listed');
    assert.equal(await page.locator('#notifPanel .section').count(), 0, 'no section headings with only own items');
    // XSS: the <img> in the course title is text, never an element, and its handler never ran
    assert.equal(await page.locator('#notifPanel img').count(), 0);
    assert.equal(await page.evaluate(() => window.__xss), undefined);

    // Escape closes and returns focus to the bell
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#notifPanel').count(), 0);
    assert.equal(await bell(page).getAttribute('aria-expanded'), 'false');
    assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('bell-btn')));
    // outside click closes
    await openPanel(page);
    await page.mouse.click(900, 600);
    assert.equal(await page.locator('#notifPanel').count(), 0);
    // clicking a learner item opens the course and closes the panel
    await openPanel(page);
    await items(page).nth(1).click();
    await page.waitForFunction(h => location.hash === h, `#/course/${C.B}`);
    await page.locator('h1', { hasText: 'Business Continuity' }).waitFor();
    assert.equal(await page.locator('#notifPanel').count(), 0);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC7/AC8: admin with count 0 sees a bell without badge and the "You\'re all caught up" empty state', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await loginAs(page, 'admin');
    await waitForCount(page, 0);
    assert.equal(await badge(page).isVisible(), false);
    assert.equal(await page.locator('.bell-count:not([hidden])').count(), 0);
    await openPanel(page);
    await page.locator('#notifPanel .notif-empty', { hasText: "You're all caught up" }).waitFor();
    assert.equal(await items(page).count(), 0);
    assert.equal((await page.locator('#notifTitle').innerText()).trim(), 'Notifications');
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC8: manager sees "<name>: overdue" for each overdue direct report, linking to that learner\'s transcript', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await loginAs(page, 'manager');
    // Leo (A, -5) and Lina (A, -3) are both overdue direct reports; Leo's due_soon items never reach Maya.
    await waitForCount(page, 2);
    assert.equal((await badge(page).textContent()).trim(), '2');
    await openPanel(page);
    assert.equal(await items(page).count(), 2);
    assert.equal(await page.locator('#notifPanel .section').count(), 0, 'no section headings with only team items');
    const exp = [{ who: 'learner', name: 'Leo Learner', due: day(-5) }, { who: 'lina', name: 'Lina Lee', due: day(-3) }];
    for (const [i, e] of exp.entries()) {
      const it = items(page).nth(i);
      assert.equal((await it.locator('.title').innerText()).trim(), `${e.name}: overdue`);
      assert.equal((await it.locator('.badge').innerText()).trim(), 'Overdue');
      assert.match(await it.innerText(), new RegExp(`Anti-Bribery Basics · Due ${fmt(e.due)}`));
      assert.equal(await it.getAttribute('href'), `#/people/${ids[e.who]}`);
    }
    await items(page).nth(1).click();
    await page.waitForFunction(h => location.hash === h, `#/people/${ids.lina}`);
    await page.locator('h1', { hasText: 'Lina Lee' }).waitFor();
    assert.equal(await page.locator('#notifPanel').count(), 0);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC7: >9 items shows "9+"; 375px uses the topbar bell and the panel fits the viewport', async () => {
    for (let i = 1; i <= 7; i++) {
      await makeCourse(`M${i}`, `Mandatory module ${i} with a deliberately long title to check wrapping at 375px`);
      await assign('learner', `M${i}`, day(i % 4));
    }
    const page = await newPage(browser, srv.base, MOBILE);
    await loginAs(page, 'learner');
    await waitForCount(page, 11);
    assert.equal((await badge(page).textContent()).trim(), '9+');
    assert.ok(await page.locator('.topbar .bell-btn').isVisible(), 'topbar bell visible at 375px');
    assert.equal(await page.locator('.sidebar .bell-btn').isVisible(), false, 'sidebar bell hidden at 375px');
    const bb = await bell(page).boundingBox();
    assert.ok(bb.x >= 0 && bb.x + bb.width <= 375, `bell inside viewport ${JSON.stringify(bb)}`);
    await openPanel(page);
    assert.equal(await items(page).count(), 11);
    assert.match(await page.locator('#notifTitle').innerText(), /Notifications \(11\)/);
    const box = await page.locator('#notifPanel').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 375, `panel within 375px width ${JSON.stringify(box)}`);
    assert.ok(box.y >= 0 && box.y + box.height <= 740, `panel within viewport height ${JSON.stringify(box)}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 375), 'no horizontal page scroll');
    // the first item is still the overdue one (order by due date)
    assert.equal((await items(page).first().locator('.badge').innerText()).trim(), 'Overdue');
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC6/AC7: learner completes a course in the UI; after a route change its item and the count are gone', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await loginAs(page, 'learner');
    await waitForCount(page, 11);
    await navigate(page, `#/lesson/${L.B}`);
    await page.locator('#doneBtn').click();
    await page.locator('#coursePct', { hasText: '100% complete' }).waitFor();
    // route change -> notifications refetched
    await navigate(page, '#/dashboard');
    await waitForCount(page, 10);
    assert.equal((await badge(page).textContent()).trim(), '9+');
    await openPanel(page);
    const titles = await items(page).locator('.title').allInnerTexts();
    assert.ok(!titles.includes('Business Continuity'), `completed course gone: ${titles.join(' | ')}`);
    await page.keyboard.press('Escape');

    // Drop below 10 via the API (other tab / device), then a route change refreshes the badge to a number.
    const leo = await tokenFor('learner');
    for (const k of ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7']) await api(leo, `/api/lessons/${L[k]}/complete`, 'POST');
    await navigate(page, '#/catalog');
    await waitForCount(page, 3);
    assert.equal((await badge(page).textContent()).trim(), '3');
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('AC6/AC8: when the report completes the course the manager\'s team item disappears', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await loginAs(page, 'manager');
    await waitForCount(page, 2);
    await api(await tokenFor('lina'), `/api/lessons/${L.A}/complete`, 'POST');
    await navigate(page, '#/reports');
    await waitForCount(page, 1);
    await openPanel(page);
    const titles = await items(page).locator('.title').allInnerTexts();
    assert.deepEqual(titles, ['Leo Learner: overdue'], 'only Lina\'s team item is gone');
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('edge: a failing notifications request leaves the page usable, shows no badge and no page error', async () => {
    const page = await newPage(browser, srv.base, DESKTOP);
    await page.route('**/api/notifications', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' }));
    await loginAs(page, 'learner');
    await page.locator('main#view h1').waitFor();
    await bell(page).click();
    await page.locator('#notifPanel', { hasText: "Couldn't load notifications." }).waitFor();
    assert.equal(await page.locator('.bell-count:not([hidden])').count(), 0);
    assert.ok(await page.locator('main#view h1').isVisible(), 'page content still rendered');
    // Chromium logs the failed HTTP 500 itself ("Failed to load resource"); that is the forced response,
    // not an app error. Everything else must be clean.
    page.errors = page.errors.filter(e => !/Failed to load resource/.test(e));
    assertNoPageErrors(page);
    await closePage(page);
  });
});
