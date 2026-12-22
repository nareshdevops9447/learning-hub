// T22 (Sprint 3): LMS-5a learning paths, browser criterion AC7 (staff build/edit/delete/assign; manager assign + team;
// learner My paths), plus the PO decision that an unassigned learner gets a 404 page. Plan: docs/qa/LMS-5-test-plan.md.
// UX: docs/design/LMS-5-learning-paths.md (review T21). API: ADR-0007 §4. Run: npm run e2e
//
// One server (temp LMS_DB, free port) and one Chromium per file; every test builds its own courses, users and paths
// through the API (fresh users; the seeded accounts are only used for the admin/instructor sign-in). The only page.route
// use is to make the REAL server answer requests the UI never sends (unknown course id, a non-report user id).
// Chromium logs "Failed to load resource … 4xx" for those deliberate 4xx answers; only those lines are filtered.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { USERS, startServer, launchBrowser, newPage, login, loginAs, waitUntil, closePage } = require('./helpers.cjs');

const SHOTS = process.env.E2E_SHOTS || path.join(os.tmpdir(), 'lms-e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-US' };
const XSS = '<img src=x onerror="window.__xss=1">';
const NOT_ASSIGNED = "This path doesn't exist or isn't assigned to you.";
const NO_ACCESS = "You don't have access to that page.";
const PW = 'learner123';

let srv, browser, adminToken, seq = 0;
const uniq = (tag) => `${tag}-${Date.now().toString(36)}-${++seq}`;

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
/** Published course with one text lesson. */
async function makeCourse(title, { published = true } = {}) {
  const c = await admin('/api/courses', 'POST', { title, description: 'path e2e', published });
  const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'M' });
  const l = await admin(`/api/modules/${m.id}/lessons`, 'POST', { title: `${title} reading`, type: 'text', content: 'Read me.' });
  return { id: c.id, title, lesson: l.id };
}
async function makeUser(name, role = 'learner', managerId = null) {
  const email = `${uniq('u')}@test.local`;
  const r = await admin('/api/users', 'POST', { name, email, password: PW, role, manager_id: managerId });
  return { id: r.id, name, email, role };
}
const makePath = (title, courses, description = '') => admin('/api/paths', 'POST', { title, description, course_ids: courses.map(c => c.id) });
const enrolment = async (courseId, userId) => (await admin(`/api/reports/courses/${courseId}`)).learners.find(l => l.id === userId);

async function recPage(opts = DESKTOP) {
  const page = await newPage(browser, srv.base, opts);
  await page.addInitScript(() => {
    window.__toasts = [];
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(x => { if (x.classList?.contains('toast')) window.__toasts.push(x.textContent); })))
      .observe(document, { childList: true, subtree: true });
  });
  return page;
}
const toasts = (page) => page.evaluate(() => window.__toasts.slice());
const waitToast = (page, text) => waitUntil(async () => (await toasts(page)).includes(text), { message: `toast "${text}"` });
const EXPECTED_4XX = /^console\.error: Failed to load resource: the server responded with a status of 4\d\d\b/;
async function assertClean(page, { allow4xx = false } = {}) {
  const errs = allow4xx ? page.errors.filter(e => !EXPECTED_4XX.test(e)) : page.errors;
  assert.deepEqual(errs, [], `page errors:\n${errs.join('\n')}`);
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no injected script ran');
}
const activeLabel = (page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.id || document.activeElement?.tagName);
const listTitles = (page) => page.locator('#pfList li .item-text').evaluateAll(els => els.map(e => e.childNodes[0].textContent.replace(/^\d+\.\s*/, '').trim()));
const liveText = (page) => page.locator('#pfLive').innerText();
const noHScroll = async (page, tag) => {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= 375, `${tag}: scrollWidth ${sw} <= 375`);
};
async function signIn(user, opts = DESKTOP) {
  const page = await recPage(opts);
  if (typeof user === 'string') await loginAs(page, user); else await login(page, user.email, PW);
  return page;
}
/** Add a course to the path form with the keyboard: focus the select, choose the option, press Enter on Add. */
async function kbAdd(page, title) {
  const sel = page.getByLabel('Add a course', { exact: true });
  await sel.focus();
  await sel.selectOption({ label: title });
  await page.getByRole('button', { name: 'Add', exact: true }).press('Enter');
}

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.admin.email, password: USERS.admin.password })).data.token;
});
after(async () => { await browser?.close(); await srv?.stop(); });

// ==================================================================== builder
describe('LMS-5a AC7: staff build, reorder, edit and delete a path', () => {
  test('LMS-5a AC7: keyboard-only build, reorder and remove; focus and #pfLive follow the rules; the saved order persists', async () => {
    const tag = uniq('kb');
    const [a, b, c] = [await makeCourse(`${tag} Alpha`), await makeCourse(`${tag} Bravo`), await makeCourse(`${tag} Charlie`)];
    const page = await signIn('admin');
    await page.goto('/#/admin/paths');
    await page.getByRole('link', { name: 'New path' }).press('Enter');
    await page.locator('h1', { hasText: 'New path' }).waitFor();
    const title = page.getByLabel('Title', { exact: true });
    await title.focus(); await page.keyboard.type(`${tag} onboarding`);
    await page.getByLabel('Description (optional)', { exact: true }).focus(); await page.keyboard.type('Start here.');
    assert.equal(await page.getByText('No courses yet. Add one below.').count(), 1);
    for (const x of [a, b, c]) await kbAdd(page, x.title);
    assert.deepEqual(await listTitles(page), [a.title, b.title, c.title]);
    await waitUntil(async () => (await liveText(page)) === `${c.title} added at position 3 of 3.`, { message: 'add announced' });
    // End buttons are disabled, not hidden.
    assert.equal(await page.getByRole('button', { name: `Move ${a.title} up`, exact: true }).isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: `Move ${c.title} down`, exact: true }).isDisabled(), true);
    // Move Charlie up: focus stays on the same button of the moved course; announcement.
    await page.getByRole('button', { name: `Move ${c.title} up`, exact: true }).press('Enter');
    assert.deepEqual(await listTitles(page), [a.title, c.title, b.title]);
    assert.equal(await activeLabel(page), `Move ${c.title} up`);
    await waitUntil(async () => (await liveText(page)) === `${c.title} moved to position 2 of 3.`, { message: 'move announced' });
    // Move it up again to the top: its Up button is now disabled, so focus goes to its Down button.
    await page.keyboard.press('Enter');
    assert.deepEqual(await listTitles(page), [c.title, a.title, b.title]);
    assert.equal(await activeLabel(page), `Move ${c.title} down`);
    await waitUntil(async () => (await liveText(page)) === `${c.title} moved to position 1 of 3.`, { message: 'move to top announced' });
    // Space also activates.
    await page.getByRole('button', { name: `Move ${b.title} up`, exact: true }).press(' ');
    assert.deepEqual(await listTitles(page), [c.title, b.title, a.title]);
    // Remove Bravo: focus goes to the next item's Remove.
    await page.getByRole('button', { name: `Remove ${b.title} from this path`, exact: true }).press('Enter');
    assert.deepEqual(await listTitles(page), [c.title, a.title]);
    assert.equal(await activeLabel(page), `Remove ${a.title} from this path`);
    await waitUntil(async () => (await liveText(page)) === `${b.title} removed from the path.`, { message: 'remove announced' });
    await page.getByRole('button', { name: 'Create path' }).press('Enter');
    await waitToast(page, 'Path created');
    await page.locator('h1', { hasText: `Edit path: ${tag} onboarding` }).waitFor();
    const id = Number(new URL(page.url()).hash.split('/').pop());
    const saved = await admin(`/api/paths/${id}`);
    assert.deepEqual(saved.courses.map(x => x.id), [c.id, a.id], 'order persisted');
    assert.equal(saved.description, 'Start here.');
    // Edit: reorder again and save.
    await page.getByRole('button', { name: `Move ${a.title} up`, exact: true }).press('Enter');
    await kbAdd(page, b.title);
    await page.getByRole('button', { name: 'Save path' }).press('Enter');
    await waitToast(page, 'Path saved');
    assert.deepEqual((await admin(`/api/paths/${id}`)).courses.map(x => x.id), [a.id, c.id, b.id], 'edited order persisted');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5a AC7 (UX m2): after Create and Save the focus moves to the page heading', async () => {
    const tag = uniq('focus');
    const a = await makeCourse(`${tag} Course`);
    const page = await signIn('admin');
    await page.goto('/#/admin/path/new');
    await page.getByLabel('Title', { exact: true }).fill(`${tag} path`);
    await kbAdd(page, a.title);
    await page.getByRole('button', { name: 'Create path' }).click();
    await waitToast(page, 'Path created');
    await waitUntil(async () => (await page.evaluate(() => document.activeElement?.tagName)) === 'H1', { message: 'focus on h1 after Create' });
    await page.getByRole('button', { name: 'Save path' }).click();
    await waitToast(page, 'Path saved');
    await waitUntil(async () => (await page.evaluate(() => document.activeElement?.tagName)) === 'H1', { message: 'focus on h1 after Save' });
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5a AC7: client errors are inline (title, no courses) and send no request', async () => {
    const tag = uniq('err');
    const a = await makeCourse(`${tag} Course`);
    const page = await signIn('admin');
    const posts = [];
    page.on('request', r => { if (new URL(r.url()).pathname === '/api/paths' && r.method() === 'POST') posts.push(r); });
    await page.goto('/#/admin/path/new');
    const title = page.getByLabel('Title', { exact: true });
    await title.fill('   ');
    await page.getByRole('button', { name: 'Create path' }).click();
    await page.locator('#pfTitleErr', { hasText: 'Enter a title for the path.' }).waitFor();
    assert.equal(await title.getAttribute('aria-invalid'), 'true');
    assert.match(await title.getAttribute('aria-describedby'), /^pfTitleErr\b/);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'pfTitle');
    await title.fill(`${tag} path`);
    assert.equal(await page.locator('#pfTitleErr').innerText(), '', 'clears on input');
    await page.getByRole('button', { name: 'Create path' }).click();
    await page.locator('#pfCoursesErr', { hasText: 'Add at least one course.' }).waitFor();
    const add = page.getByLabel('Add a course', { exact: true });
    assert.equal(await add.getAttribute('aria-invalid'), 'true');
    assert.match(await add.getAttribute('aria-describedby'), /\bpfCoursesErr\b/);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'pfAdd', 'focus on Add a course');
    assert.equal(posts.length, 0, 'no request');
    await kbAdd(page, a.title);
    assert.equal(await page.locator('#pfCoursesErr').innerText(), '', 'adding a course clears the error');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5a AC7: server 400s (unknown course, title too long) are shown inline as the server sends them; nothing saved', async () => {
    const tag = uniq('srv');
    const a = await makeCourse(`${tag} Course`);
    const page = await signIn('admin');
    await page.goto('/#/admin/path/new');
    await page.getByLabel('Title', { exact: true }).fill(`${tag} path`);
    await kbAdd(page, a.title);
    let patch = { course_ids: [a.id, 999999] };
    await page.route('**/api/paths', route => route.request().method() === 'POST'
      ? route.continue({ postData: JSON.stringify({ ...JSON.parse(route.request().postData()), ...patch }) }) : route.continue());
    await page.getByRole('button', { name: 'Create path' }).click();
    await page.locator('#pfCoursesErr', { hasText: 'Unknown course id: 999999' }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'pfAdd');
    patch = { title: 'x'.repeat(121) };
    await page.getByRole('button', { name: 'Create path' }).click();
    await page.locator('#pfTitleErr', { hasText: 'Path title must be 120 characters or fewer' }).waitFor();
    assert.equal(await page.getByLabel('Title', { exact: true }).getAttribute('aria-invalid'), 'true');
    assert.equal(await page.getByRole('button', { name: 'Create path' }).isDisabled(), false);
    assert.equal((await admin('/api/paths')).filter(p => p.title.startsWith(tag)).length, 0, 'nothing saved');
    assert.ok(!(await toasts(page)).includes('Path created'));
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-5a AC2/AC7: deleting a path (confirm) removes it but keeps every enrolment and its progress', async () => {
    const tag = uniq('del');
    const [a, b] = [await makeCourse(`${tag} A`), await makeCourse(`${tag} B`)];
    const r1 = await makeUser(`${tag} Learner`);
    const p = await makePath(`${tag} path`, [a, b]);
    await admin(`/api/paths/${p.id}/assign`, 'POST', { user_ids: [r1.id] });
    const lt = (await api(null, '/api/auth/login', 'POST', { email: r1.email, password: PW })).data.token;
    assert.equal((await api(lt, `/api/lessons/${a.lesson}/complete`, 'POST')).status, 200);
    const page = await signIn('admin');
    await page.goto(`/#/admin/path/${p.id}`);
    await page.getByRole('button', { name: 'Delete path' }).click();   // the harness accepts the native confirm()
    await waitToast(page, 'Path deleted');
    await page.locator('h1', { hasText: 'Learning paths' }).waitFor();
    assert.equal((await api(adminToken, `/api/paths/${p.id}`)).status, 404);
    assert.equal((await enrolment(a.id, r1.id)).progress, 100, 'course A enrolment and progress kept');
    assert.ok(await enrolment(b.id, r1.id), 'course B enrolment kept');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5a AC5/AC7: a draft course is shown to staff with "Draft: hidden from learners" and hidden from learners and managers', async () => {
    const tag = uniq('draft');
    const [a, b] = [await makeCourse(`${tag} Live`), await makeCourse(`${tag} Gone`)];
    const mgr = await makeUser(`${tag} Manager`, 'manager');
    const r1 = await makeUser(`${tag} Report`, 'learner', mgr.id);
    const p = await makePath(`${tag} path`, [a, b]);
    await admin(`/api/paths/${p.id}/assign`, 'POST', { user_ids: [r1.id] });
    await admin(`/api/courses/${b.id}`, 'PUT', { published: false });
    const staff = await signIn('instructor');
    await staff.goto(`/#/path/${p.id}`);
    await staff.locator('h1', { hasText: `${tag} path` }).waitFor();
    await staff.locator('a.item', { hasText: b.title }).getByText('Draft: hidden from learners').waitFor();
    await staff.goto(`/#/admin/path/${p.id}`);
    await staff.locator('#pfList li', { hasText: b.title }).getByText('Draft: hidden from learners').waitFor();
    assert.equal(await staff.getByLabel('Add a course').locator('option', { hasText: b.title }).count(), 0, 'a draft cannot be re-added');
    await assertClean(staff); await closePage(staff);
    for (const who of [r1, mgr]) {
      const page = await signIn(who);
      await page.goto(`/#/path/${p.id}`);
      await page.locator('h1', { hasText: `${tag} path` }).waitFor();
      assert.equal(await page.getByText(b.title).count(), 0, `${who.role}: draft course hidden`);
      // The data the browser receives does not contain the draft either (server-side rule, ADR-0007 §4).
      const got = await page.evaluate(async (id) => (await (await fetch(`/api/paths/${id}`, { headers: { Authorization: `Bearer ${localStorage.getItem('lms_token')}` } })).json()), p.id);
      assert.deepEqual(got.courses.map(x => x.id), [a.id], `${who.role}: API sends only published courses`);
      assert.equal(await page.getByText('Draft: hidden from learners').count(), 0);
      await page.locator('a.item', { hasText: a.title }).waitFor();
      await assertClean(page); await closePage(page);
    }
  });
});

// ==================================================================== assign
describe('LMS-5a AC3/AC7: assigning a path', () => {
  test('LMS-5a AC7: admin assigns two learners with a due date; toast; Learners table; nothing left shows the disabled state', async () => {
    const tag = uniq('asg');
    const [a, b] = [await makeCourse(`${tag} A`), await makeCourse(`${tag} B`)];
    const [r1, r2] = [await makeUser(`${tag} One`), await makeUser(`${tag} Two`)];
    const p = await makePath(`${tag} path`, [a, b]);
    const page = await signIn('admin');
    await page.goto(`/#/path/${p.id}`);
    await page.locator('summary', { hasText: 'Assign learners' }).click();
    const sel = page.getByLabel('Learners', { exact: true });
    // No selection: inline error, no request.
    let posts = 0;
    page.on('request', r => { if (r.url().endsWith(`/api/paths/${p.id}/assign`)) posts += 1; });
    await page.getByRole('button', { name: 'Assign path' }).click();
    await page.locator('#paUsersErr', { hasText: 'Select at least one learner.' }).waitFor();
    assert.equal(await sel.getAttribute('aria-invalid'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'paUsers');
    assert.equal(posts, 0);
    await sel.selectOption([String(r1.id), String(r2.id)]);
    assert.equal(await page.locator('#paUsersErr').innerText(), '', 'clears on change');
    await page.getByLabel('Due date (optional)').fill('2025-01-15');
    await page.locator('#paDueHint', { hasText: 'This date is in the past, so the courses will show as overdue straight away.' }).waitFor();
    await page.getByRole('button', { name: 'Assign path' }).click();
    await waitToast(page, "Assigned to 2 learners. They're enrolled in every course in this path.");
    for (const u of [r1, r2]) {
      await page.locator('tbody tr', { hasText: u.name }).waitFor();
      for (const c of [a, b]) assert.equal((await enrolment(c.id, u.id)).due_date, '2025-01-15', `${u.name} enrolled in ${c.title}`);
    }
    assert.equal(posts, 1);
    // A path whose every possible learner is assigned shows the disabled state.
    const solo = await makePath(`${tag} everyone`, [a]);
    const everyone = (await admin('/api/users')).filter(u => u.active).map(u => u.id);
    await admin(`/api/paths/${solo.id}/assign`, 'POST', { user_ids: everyone });
    await page.goto(`/#/path/${solo.id}`);
    await page.locator('summary', { hasText: 'Assign learners' }).click();
    await page.getByText('Everyone you can assign already has this path.').waitFor();
    const btn = page.getByRole('button', { name: 'Assign path' });
    assert.equal(await btn.isDisabled(), true);
    assert.equal(await btn.getAttribute('aria-describedby'), 'paEmpty');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5a AC7: an instructor assigns a path', async () => {
    const tag = uniq('ins');
    const a = await makeCourse(`${tag} A`);
    const r1 = await makeUser(`${tag} Learner`);
    const p = await makePath(`${tag} path`, [a]);
    const page = await signIn('instructor');
    await page.goto(`/#/path/${p.id}`);
    await page.locator('summary', { hasText: 'Assign learners' }).click();
    await page.getByLabel('Learners', { exact: true }).selectOption(String(r1.id));
    await page.getByRole('button', { name: 'Assign path' }).click();
    await waitToast(page, "Assigned to 1 learner. They're enrolled in every course in this path.");
    assert.ok(await enrolment(a.id, r1.id));
    await waitUntil(async () => (await page.evaluate(() => document.activeElement?.tagName)) === 'H1', { message: 'focus on h1 after Assign (UX m2)' });
    await page.locator('tbody tr', { hasText: r1.name }).waitFor();
    await page.locator('#paKey', { hasText: `C1 = ${a.title}` }).waitFor();   // UX m4: key under the Learners table
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5a AC3/AC7: a manager sees and assigns only direct reports; another learner\'s id is rejected and nothing is written', async () => {
    const tag = uniq('mgr');
    const a = await makeCourse(`${tag} A`);
    const mgr = await makeUser(`${tag} Manager`, 'manager');
    const [r1, r2] = [await makeUser(`${tag} Report1`, 'learner', mgr.id), await makeUser(`${tag} Report2`, 'learner', mgr.id)];
    const x = await makeUser(`${tag} Outsider`);
    const p = await makePath(`${tag} path`, [a]);
    await admin(`/api/paths/${p.id}/assign`, 'POST', { user_ids: [x.id] });   // assigned by admin: the manager must not see them
    const page = await signIn(mgr);
    await page.goto(`/#/path/${p.id}`);
    await page.locator('summary', { hasText: 'Assign learners' }).click();
    const sel = page.getByLabel('Learners', { exact: true });
    const offered = await sel.locator('option').evaluateAll(os => os.map(o => Number(o.value)));
    assert.deepEqual(offered.sort(), [r1.id, r2.id].sort(), 'only direct reports offered');
    assert.equal(await page.locator('tbody').getByText(x.name).count(), 0, 'non-report not in the Learners table');
    // Crafted: add the outsider's id to the request; the real server refuses it and writes nothing.
    await page.route(`**/api/paths/${p.id}/assign`, route => route.continue({ postData: JSON.stringify({ ...JSON.parse(route.request().postData()), user_ids: [r1.id, x.id] }) }));
    await sel.selectOption(String(r1.id));
    await page.getByRole('button', { name: 'Assign path' }).click();
    await waitToast(page, 'You can only assign your own team');
    assert.equal(await enrolment(a.id, r1.id), undefined, 'the report was not enrolled either');
    await page.unroute(`**/api/paths/${p.id}/assign`);
    await page.getByRole('button', { name: 'Assign path' }).click();
    await waitToast(page, "Assigned to 1 learner. They're enrolled in every course in this path.");
    assert.ok(await enrolment(a.id, r1.id));
    // Team tab lists the path for the manager.
    await page.goto('/#/paths?tab=team');
    await page.locator('a.card', { hasText: `${tag} path` }).getByText('0 of 1 team member complete').waitFor();
    assert.equal(await page.getByRole('link', { name: 'Team paths' }).getAttribute('aria-current'), 'page');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });
});

// ==================================================================== learner
describe('LMS-5a AC4/AC7: learner My paths', () => {
  test('LMS-5a AC7: a learner sees only assigned paths, with progress that updates after completing a course', async () => {
    const tag = uniq('lrn');
    const [a, b, c] = [await makeCourse(`${tag} A`), await makeCourse(`${tag} B`), await makeCourse(`${tag} C`)];
    const r1 = await makeUser(`${tag} Learner`);
    const mine = await makePath(`${tag} mine`, [a, b, c]);
    const other = await makePath(`${tag} not mine`, [a]);
    await admin(`/api/paths/${mine.id}/assign`, 'POST', { user_ids: [r1.id] });
    const page = await signIn(r1);
    await page.goto('/#/paths');
    const card = page.locator('a.card', { hasText: `${tag} mine` });
    await card.waitFor();
    assert.equal(await page.locator('a.card', { hasText: `${tag} not mine` }).count(), 0, 'unassigned path not listed');
    assert.match(await card.innerText(), /0% · 0 of 3 courses complete/);
    await card.click();
    await page.locator('h1', { hasText: `${tag} mine` }).waitFor();
    await page.getByText('Path progress: 0%').waitFor();
    assert.deepEqual((await page.locator('a.item .item-text > div:first-child').allInnerTexts()).map(s => s.trim()), [a.title, b.title, c.title]);
    assert.equal(await page.locator('a.item', { hasText: a.title }).locator('.badge').innerText(), 'Not started');
    // Complete course A through the UI.
    await page.locator('a.item', { hasText: a.title }).click();
    await page.locator('h1', { hasText: a.title }).waitFor();
    await page.getByText(`${a.title} reading`).click();
    await page.getByRole('button', { name: 'Mark as complete' }).click();
    await waitToast(page, 'Lesson completed');
    await page.goto(`/#/path/${mine.id}`);
    await page.getByText('Path progress: 33%').waitFor();
    await page.getByText('1 of 3 courses complete').waitFor();
    assert.equal(await page.locator('a.item', { hasText: a.title }).locator('.badge').innerText(), 'Completed');
    await page.goto('/#/paths');
    assert.match(await page.locator('a.card', { hasText: `${tag} mine` }).innerText(), /33% · 1 of 3 courses complete/);
    // PO decision: an unassigned path is a 404 page with one message.
    await page.goto(`/#/path/${other.id}`);
    await page.locator('h1', { hasText: NOT_ASSIGNED }).waitFor();
    assert.equal(await page.getByText(`${tag} not mine`).count(), 0, 'the title does not leak');
    await page.goto('/#/path/999999');
    await page.locator('h1', { hasText: NOT_ASSIGNED }).waitFor();
    assert.equal(await page.getByText('Assign learners').count(), 0, 'learners never see the assign form');
    await assertClean(page, { allow4xx: true });
    await closePage(page);
  });

  test('LMS-5a AC7: a learner typing #/admin/paths or #/admin/path/:id is redirected with the access toast', async () => {
    const tag = uniq('guard');
    const p = await makePath(`${tag} path`, [await makeCourse(`${tag} A`)]);
    const r1 = await makeUser(`${tag} Learner`);
    const page = await signIn(r1);
    for (const hash of ['#/admin/paths', `#/admin/path/${p.id}`, '#/admin/path/new']) {
      await page.goto('/' + hash);
      await page.waitForFunction(() => location.hash === '#/dashboard');
      await waitToast(page, NO_ACCESS);
      assert.equal(await page.locator('#pf').count(), 0);
      await page.evaluate(() => { window.__toasts.length = 0; });
    }
    assert.equal(await page.getByRole('link', { name: 'Learning paths' }).count(), 0, 'no builder link in the nav');
    await page.getByRole('link', { name: 'My paths' }).first().waitFor();
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5a security: HTML in path title and description renders as text (admin list, path page, My paths)', async () => {
    const tag = uniq('xss');
    const a = await makeCourse(`${tag} A ${XSS}`);
    const r1 = await makeUser(`${tag} ${XSS}`);
    const p = await makePath(`${tag} ${XSS}`, [a], `Desc ${XSS}`);
    await admin(`/api/paths/${p.id}/assign`, 'POST', { user_ids: [r1.id] });
    const page = await signIn('admin');
    await page.goto('/#/admin/paths');
    await page.locator('a.card', { hasText: `${tag} <img` }).waitFor();
    await page.goto(`/#/path/${p.id}`);
    await page.getByText(`Desc ${XSS}`).waitFor();
    await page.locator('h1', { hasText: XSS }).waitFor();
    await page.goto(`/#/admin/path/${p.id}`);
    assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), `${tag} ${XSS}`);
    await assertClean(page); await closePage(page);
    const lp = await signIn(r1);
    await lp.goto('/#/paths');
    await lp.locator('a.card', { hasText: `${tag} <img` }).waitFor();
    await assertClean(lp); await closePage(lp);
  });
});

// ==================================================================== 375 px
describe('LMS-5a AC7: 375px in light and dark', () => {
  test('LMS-5a AC7: builder, path page and My paths have no sideways scroll at 375px in light and dark', async () => {
    const tag = uniq('m');
    const cs = [await makeCourse(`${tag} ${'Long course title '.repeat(4)}A`), await makeCourse(`${tag} B`), await makeCourse(`${tag} C`)];
    const r1 = await makeUser(`${tag} Learner`);
    const p = await makePath(`${tag} ${'Mobile path title '.repeat(4)}`, cs, 'A description that is long enough to wrap on a phone screen.');
    await admin(`/api/paths/${p.id}/assign`, 'POST', { user_ids: [r1.id] });
    for (const colorScheme of ['light', 'dark']) {
      const opts = { ...MOBILE, colorScheme };
      const staff = await signIn('admin', opts);
      await staff.goto(`/#/admin/path/${p.id}`);
      await staff.locator('#pfList li').first().waitFor();
      await noHScroll(staff, `builder ${colorScheme}`);
      const up = await staff.getByRole('button', { name: /^Move .* down$/ }).first().boundingBox();
      assert.ok(up.width >= 40 && up.height >= 40, `move buttons are at least 40x40 (${up.width}x${up.height})`);
      await staff.screenshot({ path: path.join(SHOTS, `lms5a-builder-375-${colorScheme}.png`), fullPage: true });
      await staff.goto(`/#/path/${p.id}`);
      await staff.locator('summary', { hasText: 'Assign learners' }).click();
      await staff.getByRole('button', { name: 'Assign path' }).click();
      await staff.locator('#paUsersErr', { hasText: 'Select at least one learner.' }).waitFor();
      await noHScroll(staff, `path page ${colorScheme}`);
      await staff.screenshot({ path: path.join(SHOTS, `lms5a-path-375-${colorScheme}.png`), fullPage: true });
      await assertClean(staff); await closePage(staff);
      const lp = await signIn(r1, opts);
      await lp.goto('/#/paths');
      await lp.locator('a.card').first().waitFor();
      await noHScroll(lp, `my paths ${colorScheme}`);
      await lp.goto(`/#/path/${p.id}`);
      await lp.getByText(/Path progress: \d+%/).waitFor();
      await noHScroll(lp, `learner path page ${colorScheme}`);
      await lp.screenshot({ path: path.join(SHOTS, `lms5a-learner-375-${colorScheme}.png`), fullPage: true });
      await assertClean(lp); await closePage(lp);
    }
  });
});
