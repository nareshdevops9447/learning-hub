// LMS-16 UI (AC8-AC11) and an LMS-20 browser-level check (Sprint 2, T20). Run: npm run e2e
// Plans: docs/qa/LMS-16-test-plan.md, docs/qa/LMS-20-test-plan.md. API criteria live in test/video-integrity.test.js.
//
// One server (temp LMS_DB, free port) and one Chromium per file; every test opens its own context.
// Lessons are created by staff through the API. A legacy "duration_sec = 0" row cannot be made through the API any
// more (LMS-16 AC5), so it is made by editing the harness temp DB directly (allowed by the LMS-16 notes).
// The only page.route rewrite is in AC9: the client never sends an invalid duration_sec, so the request body is
// changed to duration_sec 0 and the REAL server answers 400. Chromium logs "Failed to load resource ... 4xx" for
// that deliberate 400: only that console line is filtered, every other console error or pageerror fails the test.
// Every toast the page shows is recorded (toasts vanish after 3.2 s) so "no toast" assertions are reliable.
// Screenshots go to $E2E_SHOTS (default: <os tmpdir>/lms-e2e-shots), never to the repo.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { USERS, FIXTURE_VIDEO, startServer, launchBrowser, newPage, stubVideo, loginAs, apiFromPage, waitUntil, closePage } = require('./helpers.cjs');

const SHOTS = process.env.E2E_SHOTS || path.join(os.tmpdir(), 'lms-e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });

const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-US' };
// LMS-42: a fake, non-Google host, explicitly stubbed in recPage() from the 16 s fixture. Any other external host fails the test.
const VIDEO_ORIGIN = 'https://media.example.test';
const FIXTURE_URL = `${VIDEO_ORIGIN}/clip.mp4`;
const FIXTURE_SECS = 16;
const DEAD_URL = 'https://unreachable.example.test/missing.mp4';                 // explicitly stubbed as unreachable in recPage()
const SERVER_MSG = 'Video lessons need a duration (duration_sec > 0)';
const NOTICE = "This video can't be marked complete until your instructor sets its length.";
const XSS = '<img src=x onerror="window.__xss=1">';
const PROGRESS = /\/api\/lessons\/\d+\/progress$/;

let srv, browser, adminToken, sqlite;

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
const lessonRow = (id) => sqlite.prepare('SELECT * FROM lessons WHERE id = ?').get(id);
const setDuration = (id, secs) => sqlite.prepare('UPDATE lessons SET duration_sec = ? WHERE id = ?').run(secs, id);

/** A published, non-sequential course with one module; Leo (seeded learner) is enrolled. */
async function makeCourse(title) {
  const c = await admin('/api/courses', 'POST', { title, description: 'LMS-16 e2e', published: true });
  const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'Module' });
  const leo = (await api(null, '/api/auth/login', 'POST', { email: USERS.learner.email, password: USERS.learner.password })).data.token;
  assert.equal((await api(leo, `/api/courses/${c.id}/enroll`, 'POST')).status, 200);
  return { course: c.id, module: m.id };
}
const addVideo = (moduleId, title, duration_sec = FIXTURE_SECS) =>
  admin(`/api/modules/${moduleId}/lessons`, 'POST', { title, type: 'video', video_url: FIXTURE_URL, duration_sec });
const lessonsOf = async (moduleId, courseId) => (await admin(`/api/courses/${courseId}`)).modules.find(m => m.id === moduleId).lessons;

/** Page with every toast recorded in window.__toasts (they are removed from the DOM after 3.2 s). */
async function recPage(opts = DESKTOP) {
  const page = await newPage(browser, srv.base, opts);
  await stubVideo(page, `${VIDEO_ORIGIN}/**`);                                   // the fake video host
  await page.route('https://unreachable.example.test/**', route => route.abort()); // a host that is down (probe-failure tests)
  await page.addInitScript(() => {
    window.__toasts = [];
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList?.contains('toast')) window.__toasts.push(n.textContent); })))
      .observe(document, { childList: true, subtree: true });
  });
  return page;
}
const toasts = (page) => page.evaluate(() => window.__toasts.slice());

/** No page errors except Chromium's own resource line for a deliberate 4xx; no XSS payload ran. */
const EXPECTED_4XX = /^console\.error: Failed to load resource: the server responded with a status of 4\d\d\b/;
async function assertClean(page, { allow4xx = false } = {}) {
  const errs = allow4xx ? page.errors.filter(e => !EXPECTED_4XX.test(e)) : page.errors;
  assert.deepEqual(errs, [], `page errors:\n${errs.join('\n')}`);
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no injected script ran');
}
function recordRequests(page, pattern, method) {
  const seen = [];
  page.on('request', r => { if (pattern.test(new URL(r.url()).pathname) && r.method() === method) seen.push(JSON.parse(r.postData() || 'null')); });
  return seen;
}
const noHorizontalScroll = async (page, tag) => {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= 375, `${tag}: scrollWidth ${sw} <= 375`);
};

/** Admin on the course editor with the lesson form open (new lesson, or Edit of `lessonId`). */
async function openEditor(opts, { course, module }, lessonId) {
  const page = await recPage(opts);
  await loginAs(page, 'admin');
  await page.goto(`/#/admin/course/${course}`);
  await page.locator(`[data-addl="${module}"]`).waitFor();
  await page.locator(lessonId ? `[data-editl="${lessonId}"]` : `[data-addl="${module}"]`).click();
  const form = page.locator('#lf');
  await form.waitFor();
  /** Set the video URL as a user does: type it, then leave the field (fires the native change event). */
  const setUrl = async (u) => { await page.locator('#lfVideoUrl').fill(u); await page.locator('#lfVideoUrl').press('Tab'); };
  return {
    page, form,
    title: page.getByLabel('Lesson title', { exact: true }),
    type: page.getByLabel('Type', { exact: true }),
    url: page.getByLabel('Video — paste a URL (.mp4/.webm) or upload a file', { exact: true }),
    attach: page.getByLabel('Document (PDF) or attachment', { exact: true }),
    content: page.getByLabel('Content / notes (supports # headings, **bold**, - lists)', { exact: true }),
    upload: form.locator('[data-up=video_url]'),
    duration: page.getByLabel('Duration', { exact: true }),
    err: page.locator('#lfDurErr'), hint: page.locator('#lfDurHint'), status: page.locator('#lfDurStatus'),
    save: form.locator('#lsave'),
    setUrl,
  };
}
/** Assert the LMS-10/11 inline error pattern on the Duration field. */
async function assertDurError(f, text) {
  await f.err.filter({ hasText: text }).waitFor();
  assert.equal(await f.duration.getAttribute('aria-invalid'), 'true');
  assert.match(await f.duration.getAttribute('aria-describedby'), /^lfDurErr\b/, 'error id first in aria-describedby');
  assert.equal(await f.page.evaluate(() => document.activeElement?.id), 'lfDuration', 'focus on the Duration field');
}
/** Learner opens a lesson page and waits for the video metadata. */
async function openLesson(opts, lessonId) {
  const page = await recPage(opts);
  await loginAs(page, 'learner');
  await page.goto(`/#/lesson/${lessonId}`);
  await page.locator('#vid').waitFor();
  await page.waitForFunction(() => { const v = document.querySelector('#vid'); return v && v.readyState >= 1 && v.duration > 0; });
  return page;
}

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.admin.email, password: USERS.admin.password })).data.token;
  sqlite = new DatabaseSync(srv.dbFile);
  sqlite.exec('PRAGMA busy_timeout = 5000');
});
after(async () => {
  sqlite?.close();
  await browser?.close();
  await srv?.stop();
});

// ================================================================== LMS-16 AC8: Duration field
describe('LMS-16 AC8: lesson editor Duration field', () => {
  test('AC8: a visible, required, labelled Duration field; "4:30" is saved as duration_sec 270, "1:04:30" as 3870', async () => {
    const ctx = await makeCourse('LMS-16 AC8 mm:ss');
    const f = await openEditor(DESKTOP, ctx);
    assert.ok(await f.duration.isVisible(), 'Duration visible for a video lesson');
    assert.equal(await f.duration.getAttribute('aria-required'), 'true');
    assert.equal(await f.hint.innerText(), 'Seconds (270) or minutes:seconds (4:30).');
    const posts = recordRequests(f.page, /^\/api\/modules\/\d+\/lessons$/, 'POST');
    await f.title.fill('Typed 4:30 ' + XSS);
    // UX m11 labels: every lesson-editor field is found by its label.
    for (const [loc, id] of [[f.title, 'lfTitle'], [f.type, 'lfType'], [f.url, 'lfVideoUrl'], [f.attach, 'lfAttachUrl'], [f.content, 'lfContent'], [f.duration, 'lfDuration']])
      assert.equal(await loc.getAttribute('id'), id);
    await f.setUrl(FIXTURE_URL);
    await f.status.filter({ hasText: 'Filled in from the video' }).waitFor();
    await f.duration.fill('4:30');   // the instructor overrides the probed 0:16 after the probe finished
    assert.equal(await f.hint.innerText(), 'Will be saved as 270 seconds (4:30).');
    await f.save.click();
    await f.page.locator('.item', { hasText: 'Typed 4:30' }).waitFor();
    assert.equal(posts.length, 1);
    assert.equal(posts[0].duration_sec, 270, 'the client sends an integer duration_sec');
    assert.ok(!('duration' in posts[0]), 'the raw text field is not sent');
    const saved = (await lessonsOf(ctx.module, ctx.course)).find(l => l.title.startsWith('Typed 4:30'));
    assert.equal(lessonRow(saved.id).duration_sec, 270);
    assert.ok((await toasts(f.page)).includes('Lesson saved'));

    // Edit: the field is pre-filled from the stored value; h:mm:ss also parses.
    await f.page.locator(`[data-editl="${saved.id}"]`).click();
    await f.page.locator('#lf').waitFor();
    const dur = f.page.getByLabel('Duration', { exact: true });
    assert.equal(await dur.inputValue(), '4:30');
    await dur.fill('1:04:30');
    assert.equal(await f.page.locator('#lfDurHint').innerText(), 'Will be saved as 3,870 seconds (1:04:30).');
    await f.page.locator('#lsave').click();
    await waitUntil(() => lessonRow(saved.id).duration_sec === 3870, { message: 'duration_sec 3870 saved' });
    // plain seconds
    await f.page.locator(`[data-editl="${saved.id}"]`).click();
    await f.page.getByLabel('Duration', { exact: true }).fill('86400');
    await f.page.locator('#lsave').click();
    await waitUntil(() => lessonRow(saved.id).duration_sec === 86400, { message: 'duration_sec 86400 saved (upper bound)' });
    await assertClean(f.page);
    await closePage(f.page);
  });

  test('AC8: changing the video URL pre-fills Duration from the probe; the saved value equals the field', async () => {
    const ctx = await makeCourse('LMS-16 AC8 probe url');
    const f = await openEditor(DESKTOP, ctx);
    await f.title.fill('Probed from URL');
    await f.setUrl(FIXTURE_URL);
    await f.status.filter({ hasText: 'Filled in from the video. Check it before saving.' }).waitFor();
    assert.equal(await f.duration.inputValue(), '0:16');
    assert.equal(await f.hint.innerText(), 'Will be saved as 16 seconds (0:16).');
    // The instructor can correct it; the corrected value is what is saved.
    await f.duration.fill('0:17');
    await f.save.click();
    await f.page.locator('.item', { hasText: 'Probed from URL' }).waitFor();
    const l = (await lessonsOf(ctx.module, ctx.course)).find(x => x.title === 'Probed from URL');
    assert.equal(lessonRow(l.id).duration_sec, 17);
    await assertClean(f.page);
    await closePage(f.page);
  });

  test('AC8: an upload that finishes pre-fills Duration from the probe', async () => {
    const ctx = await makeCourse('LMS-16 AC8 probe upload');
    const f = await openEditor(DESKTOP, ctx);
    await f.title.fill('Probed from upload');
    await f.upload.setInputFiles(FIXTURE_VIDEO);
    await f.page.locator('[data-status=video_url]', { hasText: 'Uploaded' }).waitFor();
    assert.match(await f.url.inputValue(), /^\/uploads\//);
    await f.status.filter({ hasText: 'Filled in from the video' }).waitFor();
    assert.equal(await f.duration.inputValue(), '0:16');
    await f.save.click();
    await f.page.locator('.item', { hasText: 'Probed from upload' }).waitFor();
    const l = (await lessonsOf(ctx.module, ctx.course)).find(x => x.title === 'Probed from upload');
    assert.equal(lessonRow(l.id).duration_sec, FIXTURE_SECS);
    await assertClean(f.page);
    await closePage(f.page);
  });

  test('AC8: a failed probe leaves the field empty for the instructor and never clears a typed value', async () => {
    const ctx = await makeCourse('LMS-16 AC8 probe fails');
    const f = await openEditor(DESKTOP, ctx);
    // Probe fills, then a newer URL fails: the auto-filled value is cleared.
    await f.setUrl(FIXTURE_URL);
    await f.status.filter({ hasText: 'Filled in from the video' }).waitFor();
    await f.setUrl(DEAD_URL);
    await f.status.filter({ hasText: "Couldn't read the length from this video. Enter it yourself." }).waitFor({ timeout: 12000 });
    assert.equal(await f.duration.inputValue(), '', 'auto-filled value cleared after a failed probe');
    // A typed value survives a failed probe.
    await f.duration.fill('2:00');
    await f.setUrl(DEAD_URL + '?again');
    await waitUntil(async () => !/Reading/.test(await f.status.innerText()), { timeout: 12000, message: 'probe finished' });
    assert.equal(await f.duration.inputValue(), '2:00', 'typed value kept');
    // Non-video type: Duration hidden and disabled, and a text lesson saves without it.
    await f.type.selectOption('text');
    assert.equal(await f.duration.isVisible(), false);
    assert.equal(await f.duration.isDisabled(), true);
    await f.title.fill('Text lesson, no duration');
    await f.save.click();
    await f.page.locator('.item', { hasText: 'Text lesson, no duration' }).waitFor();
    // Dead-host requests are aborted by the harness on purpose; Chromium may log them as resource errors.
    f.page.errors = f.page.errors.filter(e => !/Failed to load resource: net::ERR_FAILED/.test(e));
    await assertClean(f.page);
    await closePage(f.page);
  });

  test('AC8: editing a legacy video lesson with duration_sec 0 probes once on open', async () => {
    const ctx = await makeCourse('LMS-16 AC8 legacy');
    const l = await addVideo(ctx.module, 'Legacy zero');
    setDuration(l.id, 0);
    const f = await openEditor(DESKTOP, ctx, l.id);
    await f.status.filter({ hasText: 'Filled in from the video' }).waitFor();
    assert.equal(await f.duration.inputValue(), '0:16');
    await f.save.click();
    await waitUntil(() => lessonRow(l.id).duration_sec === FIXTURE_SECS, { message: 'legacy lesson saved with 16 s' });
    await assertClean(f.page);
    await closePage(f.page);
  });

  // BUG-4 regression (docs/qa/bugs.md, fixed by frontend T24).
  test('BUG-4: a value typed while a slow probe is running is kept when the probe finishes, and is what is saved', async () => {
    const ctx = await makeCourse('LMS-16 AC8 slow probe');
    const f = await openEditor(DESKTOP, ctx);
    const SLOW = `${VIDEO_ORIGIN}/slow-clip.mp4`;
    const video = fs.readFileSync(FIXTURE_VIDEO);
    await f.page.route(SLOW, async route => {   // registered last, so it wins over the recPage() stub
      await new Promise(r => setTimeout(r, 2000));
      await route.fulfill({ status: 200, body: video, headers: { 'Content-Type': 'video/mp4', 'Access-Control-Allow-Origin': '*' } }).catch(() => {});
    });
    await f.title.fill('Slow probe');
    await f.setUrl(SLOW);
    await f.status.filter({ hasText: 'Reading the length from the video' }).waitFor();
    await f.duration.fill('4:30');   // the instructor types the real length before the probe answers
    assert.match(await f.status.innerText(), /Reading the length from the video/, '"Reading…" stays while the probe runs');
    await f.status.filter({ hasText: 'Kept the length you typed. The video reports 0:16.' }).waitFor({ timeout: 12000 });
    assert.equal(await f.duration.inputValue(), '4:30', 'typed value wins over a late probe result');
    assert.equal(await f.duration.getAttribute('aria-invalid'), null);
    await f.save.click();
    await f.page.locator('.item', { hasText: 'Slow probe' }).waitFor();
    const l = (await lessonsOf(ctx.module, ctx.course)).find(x => x.title === 'Slow probe');
    assert.equal(lessonRow(l.id).duration_sec, 270, 'saved duration_sec equals the typed field value');
    await assertClean(f.page);
    await closePage(f.page);
  });
});

// ================================================================== LMS-16 AC9: errors
describe('LMS-16 AC9: Duration errors inline', () => {
  test('AC9 (client): empty, unparseable, 0, above 86400 and 4:60 are refused inline and send no request', async () => {
    const ctx = await makeCourse('LMS-16 AC9 client');
    const f = await openEditor(DESKTOP, ctx);
    const posts = recordRequests(f.page, /^\/api\/modules\/\d+\/lessons$/, 'POST');
    await f.title.fill('Client errors');
    const cases = [
      ['', 'Enter the video length, for example 4:30.'],
      ['abc', 'Enter the length as seconds (270), m:ss (4:30) or h:mm:ss (1:04:30).'],
      ['4:60', 'Enter the length as seconds (270), m:ss (4:30) or h:mm:ss (1:04:30).'],
      ['-5', 'Enter the length as seconds (270), m:ss (4:30) or h:mm:ss (1:04:30).'],
      ['12.5', 'Enter the length as seconds (270), m:ss (4:30) or h:mm:ss (1:04:30).'],
      ['0', 'The video length must be at least 1 second.'],
      ['0:00', 'The video length must be at least 1 second.'],
      ['86401', 'The video length must be 24 hours (86400 seconds) or less.'],
      ['24:00:01', 'The video length must be 24 hours (86400 seconds) or less.'],
      ['9'.repeat(400), 'The video length must be 24 hours (86400 seconds) or less.'],
    ];
    for (const [value, msg] of cases) {
      await f.duration.fill(value);
      await f.save.click();
      await assertDurError(f, msg);
      assert.equal(await f.err.innerText(), msg, `message for ${JSON.stringify(value.slice(0, 20))}`);
    }
    assert.equal(posts.length, 0, 'no request for a client-side error');
    // The error clears on the next input.
    await f.duration.fill('1:00');
    assert.equal(await f.err.innerText(), '');
    assert.equal(await f.duration.getAttribute('aria-invalid'), null);
    assert.doesNotMatch(await f.duration.getAttribute('aria-describedby') || '', /lfDurErr/);
    assert.equal((await toasts(f.page)).length, 0, 'client errors are not toasts');
    await assertClean(f.page);
    await closePage(f.page);
  });

  test('AC9 (server): a 400 from the real server shows inline under Duration, no success toast, nothing saved, values kept', async () => {
    const ctx = await makeCourse('LMS-16 AC9 server');
    const f = await openEditor(DESKTOP, ctx);
    // The client never sends an invalid duration_sec, so rewrite the body in flight; the real server answers.
    const statuses = [];
    await f.page.route('**/api/modules/*/lessons', route => {
      const body = JSON.parse(route.request().postData());
      return route.continue({ postData: JSON.stringify({ ...body, duration_sec: 0 }) });
    });
    f.page.on('response', r => { if (/\/api\/modules\/\d+\/lessons$/.test(r.url())) statuses.push(r.status()); });
    await f.title.fill('Server refuses');
    await f.duration.fill('4:30');
    await f.save.click();
    await assertDurError(f, SERVER_MSG);
    assert.deepEqual(statuses, [400]);
    assert.equal(await f.err.innerText(), SERVER_MSG);
    assert.ok(!(await toasts(f.page)).includes('Lesson saved'), 'no success toast');
    assert.equal((await toasts(f.page)).length, 0, 'a duration 400 is inline, not a toast');
    assert.equal(await f.duration.inputValue(), '4:30', 'value kept');
    assert.equal(await f.title.inputValue(), 'Server refuses');
    assert.equal(await f.save.isDisabled(), false, 'Save is enabled again');
    assert.equal(await f.save.innerText(), 'Add lesson');
    assert.equal((await lessonsOf(ctx.module, ctx.course)).length, 0, 'nothing saved');
    // Without the rewrite, the same form saves.
    await f.page.unroute('**/api/modules/*/lessons');
    await f.save.click();
    await f.page.locator('.item', { hasText: 'Server refuses' }).waitFor();
    assert.equal((await lessonsOf(ctx.module, ctx.course))[0].duration_sec, 270);
    await assertClean(f.page, { allow4xx: true });
    await closePage(f.page);
  });

  test('AC9: double-clicking Add lesson sends one request (Saving… state)', async () => {
    const ctx = await makeCourse('LMS-16 AC9 dblclick');
    const f = await openEditor(DESKTOP, ctx);
    const posts = recordRequests(f.page, /^\/api\/modules\/\d+\/lessons$/, 'POST');
    await f.title.fill('Double click'); await f.duration.fill('30');
    await f.save.dblclick();
    await f.page.locator('.item', { hasText: 'Double click' }).waitFor();
    assert.equal(posts.length, 1, 'one POST');
    assert.equal((await lessonsOf(ctx.module, ctx.course)).length, 1, 'one lesson');
    await assertClean(f.page);
    await closePage(f.page);
  });
});

// ================================================================== LMS-16 AC10: learner notice
describe('LMS-16 AC10: learner notice', () => {
  test('AC10: a lesson with duration_sec 0 shows the notice on open; the video plays, progress saves, no toast, no completion', async () => {
    const ctx = await makeCourse('LMS-16 AC10 open');
    const l = await addVideo(ctx.module, 'Zero length ' + XSS);
    setDuration(l.id, 0);
    const page = await openLesson(DESKTOP, l.id);
    const notice = page.locator('#durNotice');
    await notice.filter({ hasText: NOTICE }).waitFor();
    assert.equal(await notice.getAttribute('role'), 'status');
    assert.equal(await notice.locator('.alert.warn').count(), 1);
    // Plays at 2x through the end: beats are accepted, but the lesson cannot complete.
    const beats = [];
    page.on('response', async r => { if (PROGRESS.test(r.url()) && r.request().method() === 'POST') beats.push(await r.json()); });
    await page.evaluate(async () => { const v = document.querySelector('#vid'); v.muted = true; v.playbackRate = 2; await v.play(); });
    await page.waitForFunction(() => document.querySelector('#vid').currentTime > 3, null, { timeout: 15000 });
    await page.evaluate(() => document.querySelector('#vid').pause());
    await waitUntil(() => beats.length >= 1, { message: 'a heartbeat after pause' });
    const b = beats.at(-1);
    assert.equal(b.duration_required, true);
    assert.equal(b.completed, false);
    assert.equal(b.just_completed, false);
    assert.ok(b.watched_seconds > 0, 'capped watch time still credited');
    assert.equal(lessonRow(l.id).duration_sec, 0, 'a heartbeat never writes lessons.duration_sec');
    // Tech-lead n4: no "Watched %" without a staff-set length; the status says why.
    assert.equal(await page.locator('#watchStatus').innerText(), 'Length not set');
    assert.equal(await page.locator('#watchBar').isHidden(), true);
    assert.equal(await notice.locator('.alert').count(), 1, 'shown once');
    assert.deepEqual(await toasts(page), [], 'no error (or any) toast');
    await assertClean(page);
    await closePage(page);
  });

  test('AC10: a heartbeat answering duration_required shows the notice mid-view (no notice before), without a toast', async () => {
    const ctx = await makeCourse('LMS-16 AC10 beat');
    const l = await addVideo(ctx.module, 'Zeroed while open');
    const page = await openLesson(DESKTOP, l.id);
    assert.equal(await page.locator('#durNotice').innerText(), '', 'no notice while duration_sec > 0');
    setDuration(l.id, 0);   // staff-side legacy state appears while the learner is watching
    const beat = page.waitForResponse(r => PROGRESS.test(r.url()) && r.request().method() === 'POST');
    await page.evaluate(async () => { const v = document.querySelector('#vid'); v.muted = true; await v.play(); });
    await page.waitForFunction(() => document.querySelector('#vid').currentTime > 1.5, null, { timeout: 15000 });
    await page.evaluate(() => document.querySelector('#vid').pause());
    const r = await (await beat).json();
    assert.equal(r.duration_required, true);
    await page.locator('#durNotice', { hasText: NOTICE }).waitFor();
    assert.equal(await page.locator('#watchStatus').innerText(), 'Length not set');
    // The video still plays after the notice.
    const t0 = await page.evaluate(async () => { const v = document.querySelector('#vid'); await v.play(); return v.currentTime; });
    await page.waitForFunction(t => document.querySelector('#vid').currentTime > t + 0.5, t0, { timeout: 10000 });
    assert.deepEqual(await toasts(page), []);
    await page.evaluate(() => document.querySelector('#vid').pause());
    await assertClean(page);
    await closePage(page);
  });

  test('AC10 negative: no notice for a normal lesson, nor for a duration_sec 0 lesson already completed', async () => {
    const ctx = await makeCourse('LMS-16 AC10 negative');
    const l = await addVideo(ctx.module, 'Done before zeroing', 20);
    const page = await openLesson(DESKTOP, l.id);
    assert.equal(await page.locator('#durNotice').innerText(), '');
    // Complete it honestly via the server's clock (backdate last_report_at, as the API tests do).
    const me = (await apiFromPage(page, '/api/me')).data.id;
    sqlite.prepare('UPDATE lesson_progress SET last_report_at = ? WHERE user_id = ? AND lesson_id = ?').run(Date.now() - 20000, me, l.id);
    const r = await apiFromPage(page, `/api/lessons/${l.id}/progress`, 'POST', { position: 19, watched_delta: 19 });
    assert.equal(r.data.just_completed, true);
    await closePage(page);
    setDuration(l.id, 0);
    const p2 = await openLesson(DESKTOP, l.id);
    await p2.locator('#watchStatus', { hasText: 'Completed' }).waitFor();
    assert.equal(await p2.locator('#durNotice').innerText(), '', 'completed lessons show no notice');
    await assertClean(p2);
    await closePage(p2);
  });
});

// ================================================================== LMS-16 AC11: 375 px, light and dark
describe('LMS-16 AC11: 375px in light and dark', () => {
  test('AC11: editor with an inline Duration error and the learner notice fit at 375px in light and dark', async () => {
    const ctx = await makeCourse('LMS-16 AC11');
    const l = await addVideo(ctx.module, 'Zero at 375');
    setDuration(l.id, 0);
    for (const colorScheme of ['light', 'dark']) {
      const f = await openEditor({ ...MOBILE, colorScheme }, ctx);
      await f.title.fill('Mobile'); await f.duration.fill('99999');
      await f.save.click();
      await assertDurError(f, 'The video length must be 24 hours (86400 seconds) or less.');
      assert.ok(await f.duration.isVisible());
      const box = await f.duration.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 375, `${colorScheme}: Duration input inside the viewport`);
      const errColor = await f.err.evaluate(e => getComputedStyle(e).color);
      const bg = await f.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.notEqual(errColor, bg, `${colorScheme}: error text is not the background colour`);
      await noHorizontalScroll(f.page, `editor ${colorScheme}`);
      await f.page.screenshot({ path: path.join(SHOTS, `lms16-editor-375-${colorScheme}.png`), fullPage: true });
      await assertClean(f.page);
      await closePage(f.page);

      const p = await openLesson({ ...MOBILE, colorScheme }, l.id);
      const notice = p.locator('#durNotice .alert.warn');
      await notice.filter({ hasText: NOTICE }).waitFor();
      const nb = await notice.boundingBox();
      assert.ok(nb.x >= 0 && nb.x + nb.width <= 375, `${colorScheme}: notice inside the viewport`);
      const [fg, nbg] = await notice.evaluate(e => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
      assert.notEqual(fg, nbg, `${colorScheme}: notice text visible on its background`);
      await noHorizontalScroll(p, `learner ${colorScheme}`);
      await p.screenshot({ path: path.join(SHOTS, `lms16-notice-375-${colorScheme}.png`), fullPage: true });
      await assertClean(p);
      await closePage(p);
    }
  });
});

// ================================================================== LMS-20 (optional browser-level check)
describe('LMS-20 browser-level', () => {
  test('LMS-20: a forged burst of 100 heartbeats from the learner page is credited at most 2.05 x real time', async () => {
    const ctx = await makeCourse('LMS-20 burst');
    const l = await addVideo(ctx.module, 'Burst target', 600);
    const page = await recPage(DESKTOP);
    await loginAs(page, 'learner');
    const t0 = Date.now();
    assert.equal((await apiFromPage(page, `/api/lessons/${l.id}`)).status, 200);   // opening starts the server's clock
    const last = await page.evaluate(async (id) => {
      let r;
      for (let i = 0; i < 100; i++) {
        r = await (await fetch(`/api/lessons/${id}/progress`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('lms_token')}` },
          body: JSON.stringify({ position: i * 6, duration: 1, watched_delta: 10 }) })).json();
      }
      return r;
    }, l.id);
    const elapsed = (Date.now() - t0) / 1000;
    assert.ok(last.watched_seconds <= 2.05 * elapsed + 0.1, `credited ${last.watched_seconds} <= 2.05 x ${elapsed.toFixed(2)} + 0.1`);
    assert.equal(last.completed, false);
    assert.equal(last.duration, 600, 'forged client duration ignored (LMS-16 AC1)');
    await assertClean(page);
    await closePage(page);
  });
});
