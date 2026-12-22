// T26 (Sprint 3): LMS-5b path certificate, browser criterion AC6 (certificates list, certificate view, public verify page,
// 375px light/dark, escaping) plus the UI side of AC1/AC2/AC4/AC5/AC8 (issued on the last course, once, at assignment,
// snapshot after edits). Plan: docs/qa/LMS-5-test-plan.md. UX: docs/design/LMS-5-learning-paths.md §5. ADR-0007 §1/§6.
// Run: npm run e2e
//
// One server (temp LMS_DB, free port) and one Chromium per file; every test builds its own courses, learner and path
// through the API (fresh users). Courses have one text lesson, so a course completes with one "Mark as complete".
// Chromium logs "Failed to load resource … 404" for the deliberate unknown-code lookup; only that line is filtered.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { USERS, startServer, launchBrowser, newPage, login, waitUntil, closePage } = require('./helpers.cjs');

const SHOTS = process.env.E2E_SHOTS || path.join(os.tmpdir(), 'lms-e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-US' };
const XSS = '<img src=x onerror="window.__xss=1">';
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
async function makeCourse(title) {
  const c = await admin('/api/courses', 'POST', { title, description: 'cert e2e', published: true });
  const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'M' });
  const l = await admin(`/api/modules/${m.id}/lessons`, 'POST', { title: `${title} reading`, type: 'text', content: 'Read me.' });
  return { id: c.id, title, lesson: l.id };
}
async function makeLearner(name) {
  const email = `${uniq('l')}@test.local`;
  const r = await admin('/api/users', 'POST', { name, email, password: PW, role: 'learner' });
  const token = (await api(null, '/api/auth/login', 'POST', { email, password: PW })).data.token;
  return { id: r.id, name, email, token };
}
const makePath = (title, courses) => admin('/api/paths', 'POST', { title, course_ids: courses.map(c => c.id) });
const assign = (p, u) => admin(`/api/paths/${p.id}/assign`, 'POST', { user_ids: [u.id] });
async function complete(u, c) {
  const r = await api(u.token, `/api/lessons/${c.lesson}/complete`, 'POST');
  assert.equal(r.status, 200, JSON.stringify(r.data));
}
const certs = async (u) => (await api(u.token, '/api/certificates')).data;
const pathCert = async (u, pathId) => (await certs(u)).filter(c => c.kind === 'path' && c.path_id === pathId);

async function recPage(opts = DESKTOP) {
  const page = await newPage(browser, srv.base, opts);
  await page.addInitScript(() => {
    window.__toasts = [];
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(x => { if (x.classList?.contains('toast')) window.__toasts.push(x.textContent); })))
      .observe(document, { childList: true, subtree: true });
  });
  return page;
}
const EXPECTED_404 = /^console\.error: Failed to load resource: the server responded with a status of 404\b/;
async function assertClean(page, { allow404 = false } = {}) {
  const errs = allow404 ? page.errors.filter(e => !EXPECTED_404.test(e)) : page.errors;
  assert.deepEqual(errs, [], `page errors:\n${errs.join('\n')}`);
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no injected script ran');
}
async function signIn(u, opts = DESKTOP) { const page = await recPage(opts); await login(page, u.email, PW); return page; }
const certTexts = (page) => page.locator('.certificate .cert-courses li').allInnerTexts();
async function openCert(page, code) {
  await page.goto(`/#/certificate/${code}`);
  await page.locator('.certificate').waitFor();
}

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.admin.email, password: USERS.admin.password })).data.token;
});
after(async () => { await browser?.close(); await srv?.stop(); });

describe('LMS-5b path certificate UI', () => {
  test('LMS-5b AC1/AC6: completing the last course in the browser issues the path certificate, listed first with the "Learning path" badge', async () => {
    const tag = uniq('last');
    const cs = [await makeCourse(`${tag} One`), await makeCourse(`${tag} Two`), await makeCourse(`${tag} Three`)];
    const u = await makeLearner(`${tag} Learner`);
    const p = await makePath(`${tag} Programme`, cs);
    await assign(p, u);
    await complete(u, cs[0]); await complete(u, cs[1]);
    assert.equal((await pathCert(u, p.id)).length, 0, 'not issued before the last course');
    const page = await signIn(u);
    await page.goto(`/#/path/${p.id}`);
    await page.getByText('Path progress: 67%').waitFor();
    assert.equal(await page.getByText('You completed this path.').count(), 0);
    await page.locator('a.item', { hasText: cs[2].title }).click();
    await page.getByText(`${cs[2].title} reading`).click();
    await page.getByRole('button', { name: 'Mark as complete' }).click();
    await waitUntil(async () => (await pathCert(u, p.id)).length === 1, { message: 'path certificate issued' });
    const [pc] = await pathCert(u, p.id);
    assert.match(pc.code, /^P[0-9A-F]{12}$/);
    // Path page banner.
    await page.goto(`/#/path/${p.id}`);
    const banner = page.locator('.alert.ok', { hasText: 'You completed this path.' });
    await banner.waitFor();
    assert.equal(await banner.getByRole('link', { name: 'View your certificate' }).getAttribute('href'), `#/certificate/${pc.code}`);
    // My paths card (UX T21 m3).
    await page.goto('/#/paths');
    const card = page.locator('a.card', { hasText: `${tag} Programme` });
    await card.getByText('Completed', { exact: true }).waitFor();
    await card.getByText('Certificate ready').waitFor();
    // Certificates list: the path certificate first, with its kind badge; course certificates after it.
    await page.goto('/#/certificates');
    const cards = page.locator('.grid a.card');
    await cards.first().waitFor();
    assert.equal(await cards.first().locator('.badge').innerText(), 'Learning path');
    assert.match(await cards.first().innerText(), new RegExp(`${tag} Programme[\\s\\S]*${pc.code}`));
    const courseCards = cards.filter({ has: page.locator('.badge', { hasText: /^Course$/ }) });
    assert.equal(await courseCards.count(), 3, 'three course certificates with the Course badge');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5b AC4/AC6: the certificate view shows the path title and course list (no links); public verify works signed out, also lower-case; course codes unchanged; unknown code copy', async () => {
    const tag = uniq('view');
    const cs = [await makeCourse(`${tag} Alpha`), await makeCourse(`${tag} Beta`)];
    const u = await makeLearner(`${tag} Learner`);
    const p = await makePath(`${tag} Path`, cs);
    await assign(p, u);
    for (const c of cs) await complete(u, c);
    const [pc] = await pathCert(u, p.id);
    const cc = (await certs(u)).find(c => c.kind === 'course' && c.course_id === cs[0].id);
    // Signed in: the "← Certificates" link is there.
    const page = await signIn(u);
    await openCert(page, pc.code);
    await page.getByRole('link', { name: '← Certificates' }).waitFor();
    await assertClean(page); await closePage(page);
    // Signed out (fresh context): public page, no link back to Certificates (UX T25 m2).
    const pub = await recPage();
    await openCert(pub, pc.code.toLowerCase());
    const cert = pub.locator('.certificate');
    await cert.getByText(u.name, { exact: true }).waitFor();
    assert.equal(await cert.locator('h2').innerText(), `${tag} Path`);
    await cert.getByText('has successfully completed the learning path').waitFor();
    assert.deepEqual(await certTexts(pub), [`${tag} Alpha`, `${tag} Beta`]);
    assert.equal(await cert.locator('a').count(), 0, 'no links to the path or courses');
    assert.doesNotMatch(await cert.innerText(), /deleted|renamed/i);
    assert.match(await cert.innerText(), new RegExp(`Verification code: ${pc.code}`));
    assert.equal(await pub.getByRole('link', { name: '← Certificates' }).count(), 0, 'no Certificates link when signed out');
    // Course code: the existing course certificate view.
    await openCert(pub, cc.code);
    await pub.locator('.certificate').getByText('has successfully completed the course').waitFor();
    assert.equal(await pub.locator('.certificate h2').innerText(), `${tag} Alpha`);
    assert.equal(await pub.locator('.certificate .cert-courses').count(), 0);
    // Unknown code.
    await pub.goto('/#/certificate/PDEADBEEF0000');
    await pub.locator('h1', { hasText: 'Certificate not found' }).waitFor();
    await pub.getByText('Check the code and try again.', { exact: true }).waitFor();
    assert.doesNotMatch(await pub.locator('#view').innerText(), /case-sensitive/i);
    await assertClean(pub, { allow404: true });
    await closePage(pub);
  });

  test('LMS-5b AC5/snapshot: renaming the path and a course, then deleting the path, leaves the certificate as issued', async () => {
    const tag = uniq('snap');
    const cs = [await makeCourse(`${tag} First`), await makeCourse(`${tag} Second`)];
    const u = await makeLearner(`${tag} Learner`);
    const p = await makePath(`${tag} Original title`, cs);
    await assign(p, u);
    for (const c of cs) await complete(u, c);
    const [pc] = await pathCert(u, p.id);
    await admin(`/api/paths/${p.id}`, 'PUT', { title: `${tag} Renamed title` });
    await admin(`/api/courses/${cs[1].id}`, 'PUT', { title: `${tag} Second renamed` });
    await admin(`/api/paths/${p.id}`, 'DELETE');
    const page = await signIn(u);
    await page.goto('/#/certificates');
    await page.locator('.grid a.card', { hasText: `${tag} Original title` }).waitFor();
    assert.equal(await page.getByText(`${tag} Renamed title`).count(), 0);
    await openCert(page, pc.code);
    assert.equal(await page.locator('.certificate h2').innerText(), `${tag} Original title`);
    assert.deepEqual(await certTexts(page), [`${tag} First`, `${tag} Second`]);
    assert.doesNotMatch(await page.locator('.certificate').innerText(), /deleted|renamed|no longer/i);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5b AC8/AC2: assigning a path to a learner who already finished every course issues it at assignment, once', async () => {
    const tag = uniq('pre');
    const cs = [await makeCourse(`${tag} A`), await makeCourse(`${tag} B`)];
    const u = await makeLearner(`${tag} Learner`);
    for (const c of cs) { assert.equal((await api(u.token, `/api/courses/${c.id}/enroll`, 'POST')).status, 200); await complete(u, c); }
    const p = await makePath(`${tag} Path`, cs);
    assert.equal((await pathCert(u, p.id)).length, 0, 'no assignment, no path certificate');
    await assign(p, u);
    assert.equal((await pathCert(u, p.id)).length, 1, 'issued in the assignment');
    const code = (await pathCert(u, p.id))[0].code;
    // Re-assign and re-complete: still one, same code.
    await assign(p, u);
    await complete(u, cs[0]);
    const after = await pathCert(u, p.id);
    assert.deepEqual(after.map(c => c.code), [code], 'issued once');
    const page = await signIn(u);
    await page.goto('/#/certificates');
    await page.locator('.grid a.card').first().waitFor();
    assert.equal(await page.locator('.grid a.card', { hasText: `${tag} Path` }).count(), 1, 'one card for the path');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5b AC6 security: HTML in the path and course titles renders as text in the list and the certificate', async () => {
    const tag = uniq('xss');
    const c = await makeCourse(`${tag} Course ${XSS}`);
    const u = await makeLearner(`${tag} ${XSS}`);
    const p = await makePath(`${tag} Path ${XSS}`, [c]);
    await assign(p, u);
    await complete(u, c);
    const [pc] = await pathCert(u, p.id);
    const page = await signIn(u);
    await page.goto('/#/certificates');
    await page.locator('.grid a.card', { hasText: `${tag} Path <img` }).waitFor();
    await openCert(page, pc.code);
    assert.equal(await page.locator('.certificate h2').innerText(), `${tag} Path ${XSS}`);
    assert.deepEqual(await certTexts(page), [`${tag} Course ${XSS}`]);
    assert.equal(await page.locator('.certificate img').count(), 0);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-5b AC6: the path certificate fits at 375px in light and dark (padding rule, fixed paper colours)', async () => {
    const tag = uniq('m');
    const cs = [await makeCourse(`${tag} ${'A rather long course title '.repeat(2)}1`), await makeCourse(`${tag} Two`), await makeCourse(`${tag} Three`)];
    const u = await makeLearner(`${tag} Learner With A Long Name`);
    const p = await makePath(`${tag} ${'Mobile programme '.repeat(3)}`, cs);
    await assign(p, u);
    for (const c of cs) await complete(u, c);
    const [pc] = await pathCert(u, p.id);
    for (const colorScheme of ['light', 'dark']) {
      const page = await recPage({ ...MOBILE, colorScheme });
      await openCert(page, pc.code);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(sw <= 375, `${colorScheme}: scrollWidth ${sw} <= 375`);
      const st = await page.locator('.certificate').evaluate(e => { const s = getComputedStyle(e); return { pt: s.paddingTop, pl: s.paddingLeft, bg: s.backgroundColor }; });
      assert.deepEqual([st.pt, st.pl], ['24px', '16px'], `${colorScheme}: padding 1.5rem 1rem under 480px`);
      assert.equal(st.bg, 'rgb(255, 253, 246)', `${colorScheme}: fixed paper colour #fffdf6`);
      assert.equal((await certTexts(page)).length, 3);
      await page.screenshot({ path: path.join(SHOTS, `lms5b-certificate-375-${colorScheme}.png`), fullPage: true });
      await assertClean(page);
      await closePage(page);
    }
  });
});

describe('CI-2 race regressions (late responses after navigation)', () => {
  // CI run 51113489938: "pageerror: Cannot set properties of null (setting 'innerHTML')" on a slow runner. Mark as
  // complete awaits the API, then updates #courseBar; if the learner has navigated away meanwhile, that element is gone.
  // The response is delayed here (the real server still answers) so the race happens every time, not only on slow CPUs.
  test('CI-2: leaving the lesson while "Mark as complete" is in flight raises no page error, and the completion is kept', async () => {
    const tag = uniq('race');
    const [a, b] = [await makeCourse(`${tag} A`), await makeCourse(`${tag} B`)];
    const u = await makeLearner(`${tag} Learner`);
    const p = await makePath(`${tag} Path`, [a, b]);
    await assign(p, u);
    await complete(u, a);
    const page = await signIn(u);
    let release;
    const gate = new Promise(r => { release = r; });
    await page.route(`**/api/lessons/${b.lesson}/complete`, async route => {
      const res = await route.fetch();          // the real server completes the lesson now
      await gate;                               // ...but the browser only sees the answer after we navigated away
      await route.fulfill({ response: res });
    });
    await page.goto(`/#/lesson/${b.lesson}`);
    await page.getByRole('button', { name: 'Mark as complete' }).click();
    await waitUntil(async () => (await pathCert(u, p.id)).length === 1, { message: 'server completed the course' });
    await page.goto(`/#/path/${p.id}`);
    await page.locator('h1', { hasText: `${tag} Path` }).waitFor();
    release();
    await page.waitForResponse(r => r.url().endsWith(`/api/lessons/${b.lesson}/complete`)).catch(() => {});
    await page.waitForTimeout(500);             // let the late continuation run
    await page.getByText('You completed this path.').waitFor();
    await assertClean(page);
    await closePage(page);
  });
});
