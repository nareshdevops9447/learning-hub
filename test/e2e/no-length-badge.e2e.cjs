// T10 (Sprint 3): LMS-22 "No length set" badge in the course builder, AC1-AC4, plus the staff-route guard (UX T9 M1).
// Plan: docs/qa/LMS-22-test-plan.md. UX: docs/design/LMS-22-no-length-badge.md, review docs/design/sprint-3-ux-review.md (T9).
// Run: npm run e2e
//
// One server (temp LMS_DB, free port) and one Chromium per file; each test opens its own context and builds its own course
// through the API. Lessons are created with a valid duration (the API refuses 0) and then set to 0 or NULL by editing the
// harness temp DB with node:sqlite, as LMS-22 AC4 allows. Videos use the self-hosted /demo clips (no external host).
// Every test asserts no page errors and that the XSS payload in lesson titles never ran.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { USERS, startServer, launchBrowser, newPage, loginAs, apiFromPage, waitUntil, closePage } = require('./helpers.cjs');

const SHOTS = process.env.E2E_SHOTS || path.join(os.tmpdir(), 'lms-e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-US' };
const XSS = '<img src=x onerror="window.__xss=1">';
const CLIP = '/demo/hazards.mp4';   // 16 s, served by the LMS itself
const NO_ACCESS = "You don't have access to that page.";

let srv, browser, adminToken, sqlite, n = 0;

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
const setDuration = (id, v) => sqlite.prepare('UPDATE lessons SET duration_sec = ? WHERE id = ?').run(v, id);
const lessonRow = (id) => sqlite.prepare('SELECT * FROM lessons WHERE id = ?').get(id);

/**
 * Course with module M1: A video 0 (XSS title), B video 270, H video 3870, T text (0), P pdf (0), N video NULL;
 * module M2: Z video 0. Learner Leo is enrolled. `zero` lists the lesson keys to leave without a length.
 */
async function makeCourse({ zero = ['A', 'N', 'Z'] } = {}) {
  n += 1;
  const c = await admin('/api/courses', 'POST', { title: `LMS-22 course ${n}`, description: 'badge', published: true });
  const m1 = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'M1' });
  const m2 = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'M2' });
  const video = (m, title, d) => admin(`/api/modules/${m.id}/lessons`, 'POST', { title, type: 'video', video_url: CLIP, duration_sec: d });
  const L = {
    A: await video(m1, `Alpha ${n} ${XSS}`, 16),
    B: await video(m1, `Bravo ${n}`, 270),
    H: await video(m1, `Hour ${n}`, 3870),
    T: await admin(`/api/modules/${m1.id}/lessons`, 'POST', { title: `Text ${n}`, type: 'text', content: 'Read me.' }),
    P: await admin(`/api/modules/${m1.id}/lessons`, 'POST', { title: `Pdf ${n}`, type: 'pdf', attachment_url: '/uploads/none.pdf' }),
    N: await video(m1, `Null ${n}`, 16),
    Z: await video(m2, `Zulu ${n}`, 16),
  };
  for (const k of ['T', 'P']) setDuration(L[k].id, 0);
  for (const k of zero) setDuration(L[k].id, k === 'N' ? null : 0);
  const leo = (await api(null, '/api/auth/login', 'POST', { email: USERS.learner.email, password: USERS.learner.password })).data.token;
  assert.equal((await api(leo, `/api/courses/${c.id}/enroll`, 'POST')).status, 200);
  return { id: c.id, title: c.title, L };
}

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
async function assertClean(page) {
  assert.deepEqual(page.errors, [], `page errors:\n${page.errors.join('\n')}`);
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no injected script ran');
}
async function openBuilder(page, course, who = 'admin') {
  await loginAs(page, who);
  await page.goto(`/#/admin/course/${course.id}`);
  await page.locator('h1', { hasText: course.title }).waitFor();
}
/** The builder row (`.item`) of a lesson, found by its exact title text. */
const row = (page, lesson) => page.locator('.module .item').filter({ has: page.getByText(lesson.title, { exact: true }) });
const meta = (page, lesson) => row(page, lesson).locator('.small.muted');

/** WCAG contrast of an element's text over its own (or, if transparent, the body's) background. */
function contrast(page, locator) {
  return locator.evaluate((el) => {
    const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const cs = getComputedStyle(el), page = parse(getComputedStyle(document.body).backgroundColor);
    const bgRaw = parse(cs.backgroundColor), a = bgRaw.length > 3 ? bgRaw[3] : 1;
    const bg = bgRaw.slice(0, 3).map((v, i) => v * a + page[i] * (1 - a));
    const fg = parse(cs.color).slice(0, 3);
    const [l1, l2] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  });
}

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.admin.email, password: USERS.admin.password })).data.token;
  sqlite = new DatabaseSync(srv.dbFile);
  sqlite.exec('PRAGMA busy_timeout = 5000');
});
after(async () => { sqlite?.close(); await browser?.close(); await srv?.stop(); });

describe('LMS-22 No length set badge', () => {
  test('LMS-22 AC1: zero and null lengths show the badge and Set length; 4:30 and 1:04:30 show the length; text and PDF never', async () => {
    const course = await makeCourse();
    const page = await recPage();
    await openBuilder(page, course);
    // Contract the rule depends on: lessons carry type and duration_sec for staff.
    const api1 = (await apiFromPage(page, `/api/courses/${course.id}`)).data.modules.flatMap(m => m.lessons);
    assert.ok(api1.every(l => 'type' in l && 'duration_sec' in l), 'type and duration_sec present');
    const { A, B, H, T, P, N, Z } = course.L;
    for (const l of [A, N, Z]) {
      await row(page, l).getByText('No length set', { exact: true }).waitFor();
      assert.equal((await meta(page, l).innerText()).replace(/\s+/g, ' ').trim(), 'Video No length set');
      await page.getByRole('button', { name: `Set length for ${l.title}`, exact: true }).waitFor();
      assert.equal(await row(page, l).getByRole('button', { name: /^Edit / }).count(), 0, 'Set length replaces Edit');
    }
    assert.equal((await meta(page, B).innerText()).trim(), 'Video · 4:30');
    assert.equal((await meta(page, H).innerText()).trim(), 'Video · 1:04:30');
    for (const l of [B, H, T, P]) {
      assert.equal(await row(page, l).getByText('No length set').count(), 0, `${l.title}: no badge`);
      await page.getByRole('button', { name: `Edit ${l.title}`, exact: true }).waitFor();
    }
    assert.equal(await page.getByText('No length set', { exact: true }).count(), 3);
    const summary = page.locator('#noLengthSummary');
    assert.equal((await summary.innerText()).replace(/\s+/g, ' ').trim(),
      "3 video lessons have no length. Learners can't complete them until you set one.");
    // AC3: the badge is text (not colour only).
    assert.equal(await row(page, A).locator('.badge').innerText(), 'No length set');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-22 AC1: summary uses the singular, and is absent when nothing is missing; instructors see the same', async () => {
    const one = await makeCourse({ zero: ['A'] });
    const none = await makeCourse({ zero: [] });
    const page = await recPage();
    await openBuilder(page, one, 'instructor');
    assert.equal((await page.locator('#noLengthSummary').innerText()).replace(/\s+/g, ' ').trim(),
      "1 video lesson has no length. Learners can't complete it until you set one.");
    await page.goto(`/#/admin/course/${none.id}`);
    await page.locator('h1', { hasText: none.title }).waitFor();
    assert.equal(await page.locator('#noLengthSummary').count(), 0, 'no summary when nothing is missing');
    assert.equal(await page.getByText('No length set').count(), 0);
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-22 AC2: Set length focuses Duration; saving 4:30 removes the badge without a page reload; the summary updates', async () => {
    const course = await makeCourse();
    const { A, N, Z } = course.L;
    const page = await recPage();
    await openBuilder(page, course);
    let loads = 0;
    page.on('load', () => { loads += 1; });
    await page.evaluate(() => { window.__marker = 'no-reload'; });
    await page.getByRole('button', { name: `Set length for ${A.title}`, exact: true }).click();
    const dur = page.getByLabel('Duration', { exact: true });
    await dur.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'lfDuration', 'focus in Duration');
    await page.locator('#lfDurStatus', { hasText: 'Filled in from the video' }).waitFor();   // the LMS-16 probe on open
    await dur.fill('4:30');
    await page.locator('#lsave').click();
    await waitUntil(() => lessonRow(A.id).duration_sec === 270, { message: 'duration saved' });
    await waitUntil(async () => (await meta(page, A).innerText()).trim() === 'Video · 4:30', { message: 'row re-rendered' });
    assert.equal(await row(page, A).getByText('No length set').count(), 0, 'badge gone');
    await page.getByRole('button', { name: `Edit ${A.title}`, exact: true }).waitFor();
    assert.equal((await page.locator('#noLengthSummary').innerText()).replace(/\s+/g, ' ').trim(),
      "2 video lessons have no length. Learners can't complete them until you set one.");
    assert.equal(await page.evaluate(() => window.__marker), 'no-reload', 'no full page reload');
    assert.equal(loads, 0, 'no load event');
    assert.ok((await toasts(page)).includes('Lesson saved'));
    // Fix the remaining two: the summary disappears at 0.
    for (const l of [N, Z]) {
      await page.getByRole('button', { name: `Set length for ${l.title}`, exact: true }).click();
      await page.locator('#lfDurStatus', { hasText: 'Filled in from the video' }).waitFor();
      await page.locator('#lsave').click();
      await waitUntil(() => lessonRow(l.id).duration_sec === 16, { message: `${l.title} saved` });
      await row(page, l).getByRole('button', { name: `Edit ${l.title}`, exact: true }).waitFor();
    }
    await waitUntil(async () => (await page.locator('#noLengthSummary').count()) === 0, { message: 'summary gone' });
    assert.equal(await page.getByText('No length set').count(), 0);
    assert.equal(await page.evaluate(() => window.__marker), 'no-reload');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-22 UX: Cancel returns focus to Set length; a video changed to text loses the badge', async () => {
    const course = await makeCourse({ zero: ['A', 'Z'] });
    const { A, Z } = course.L;
    const page = await recPage();
    await openBuilder(page, course);
    const setLen = page.getByRole('button', { name: `Set length for ${A.title}`, exact: true });
    await setLen.click();
    await page.locator('#lf').waitFor();
    await page.locator('#lcancel').click();
    await waitUntil(async () => (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === `Set length for ${A.title}`,
      { message: 'focus back on Set length' });
    await page.getByRole('button', { name: `Set length for ${Z.title}`, exact: true }).click();
    await page.getByLabel('Type', { exact: true }).selectOption('text');
    await page.locator('#lsave').click();
    await waitUntil(async () => (await meta(page, Z).innerText()).trim() === 'Reading', { message: 'Z is now a text lesson' });
    assert.equal(await row(page, Z).getByText('No length set').count(), 0);
    assert.equal((await page.locator('#noLengthSummary').innerText()).replace(/\s+/g, ' ').trim(),
      "1 video lesson has no length. Learners can't complete it until you set one.");
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-22 AC3: badge contrast is at least 4.5:1, and nothing scrolls sideways at 375px, in light and dark', async () => {
    const course = await makeCourse();
    sqlite.prepare('UPDATE lessons SET title = ? WHERE id = ?').run(`Alpha ${'very-long-lesson-title-'.repeat(5)}`, course.L.A.id);
    course.L.A.title = lessonRow(course.L.A.id).title;
    for (const [opts, tag] of [[DESKTOP, '1280'], [MOBILE, '375']]) {
      for (const colorScheme of ['light', 'dark']) {
        const page = await recPage({ ...opts, colorScheme });
        await openBuilder(page, course);
        const badge = row(page, course.L.A).locator('.badge');
        await badge.waitFor();
        const ratio = await contrast(page, badge);
        assert.ok(ratio >= 4.5, `${tag} ${colorScheme}: badge contrast ${ratio.toFixed(2)} >= 4.5`);
        if (tag === '375') {
          const sw = await page.evaluate(() => document.documentElement.scrollWidth);
          assert.ok(sw <= 375, `${colorScheme}: scrollWidth ${sw} <= 375`);
          const b = await badge.boundingBox();
          assert.ok(b.x >= 0 && b.x + b.width <= 375, 'badge inside the viewport');
          assert.ok(await page.getByRole('button', { name: `Set length for ${course.L.A.title}`, exact: true }).isVisible());
          await page.screenshot({ path: path.join(SHOTS, `lms22-builder-375-${colorScheme}.png`), fullPage: true });
        }
        await assertClean(page);
        await closePage(page);
      }
    }
  });

  test('LMS-22 AC3: a learner or manager typing the builder URL is sent to the dashboard with a toast and never sees the badge', async () => {
    const course = await makeCourse();
    for (const who of ['learner', 'manager']) {
      const page = await recPage();
      await loginAs(page, who);
      await page.goto(`/#/admin/course/${course.id}`);
      await page.waitForFunction(() => location.hash === '#/dashboard');
      await waitUntil(async () => (await toasts(page)).includes(NO_ACCESS), { message: `${who}: no-access toast` });
      assert.equal(await page.getByText('No length set').count(), 0, `${who}: no badge`);
      assert.equal(await page.locator('#noLengthSummary').count(), 0);
      assert.equal(await page.locator('[data-addl]').count(), 0, `${who}: no builder controls`);
      await assertClean(page);
      await closePage(page);
    }
  });

  test('LMS-22: the learner course outline shows no badge for the same lessons', async () => {
    const course = await makeCourse();
    const page = await recPage();
    await loginAs(page, 'learner');
    await page.goto(`/#/course/${course.id}`);
    await page.locator('h1', { hasText: course.title }).waitFor();
    await page.getByText(course.L.B.title, { exact: true }).waitFor();
    assert.equal(await page.getByText('No length set').count(), 0);
    await assertClean(page);
    await closePage(page);
  });
});
