// LMS-2: browser end-to-end regression journeys. Run: npm run e2e
// One server (temp LMS_DB, free port) and one Chromium per file. Journeys run in order and
// build on each other's state (Leo: text lesson -> video -> quiz -> certificate; manager report
// then reads that progress). Every test asserts there were no page/console errors (AC2).
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, USERS, startServer, launchBrowser, newPage, assertNoPageErrors, loginAs, apiFromPage,
  waitUntil, closePage } = require('./helpers.cjs');

const COURSE_SEQ = 'Workplace Safety Essentials'; // course 1, sequential
const COURSE = 'Effective Communication';         // course 2: video + text + quiz, not sequential
const VIDEO_LESSON = 'Active listening';
const TEXT_LESSON = 'Giving feedback (SBI model)';
const QUIZ = 'Communication Quiz';

let srv, browser, dataDbBefore;
const dataDbStat = () => { try { const s = fs.statSync(path.join(ROOT, 'data.db')); return `${s.size}:${s.mtimeMs}`; } catch { return 'absent'; } };

before(async () => {
  dataDbBefore = dataDbStat();
  srv = await startServer();
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  await srv?.stop();
});

async function openCourse(page, title) {
  await page.goto('/#/catalog');
  await page.locator('#list a.card', { hasText: title }).click();
  await page.locator('h1', { hasText: title }).waitFor();
}
const courseId = async (page, title) => (await apiFromPage(page, '/api/courses')).data.find(c => c.title === title).id;
async function courseItems(page, id) {
  const c = (await apiFromPage(page, `/api/courses/${id}`)).data;
  return { course: c, items: c.modules.flatMap(m => [...m.lessons, ...m.quizzes]) };
}

describe('LMS-2 journeys', () => {
  test('AC3: server runs on a temp DB and a non-default port', async () => {
    assert.notEqual(srv.port, 3000);
    assert.ok(srv.dbFile.startsWith(require('node:os').tmpdir()), 'LMS_DB is in the temp dir');
    assert.ok(fs.existsSync(srv.dbFile), 'temp DB was created');
  });

  test('AC2: the harness collector catches page errors (so the suite fails on them)', async () => {
    const page = await newPage(browser, srv.base);
    await page.goto('/');
    await page.evaluate(() => { setTimeout(() => { throw new Error('boom'); }); console.error('bad'); });
    await waitUntil(() => page.errors.length >= 2, { message: 'collected errors' });
    assert.throws(() => assertNoPageErrors(page), /boom/);
    await closePage(page);
  });

  test('login per role: each seeded role signs in and sees its own navigation', async () => {
    const expectNav = {
      admin: { has: ['Progress reports', 'People', 'Course builder'], not: [] },
      instructor: { has: ['Progress reports', 'People', 'Course builder'], not: [] },
      manager: { has: ['Progress reports', 'My team'], not: ['Course builder'] },
      learner: { has: ['Dashboard', 'Course catalog', 'Appraisals'], not: ['Progress reports', 'Course builder', 'People'] },
    };
    for (const role of Object.keys(expectNav)) {
      const page = await newPage(browser, srv.base);
      await loginAs(page, role);
      await assert.doesNotReject(page.locator('.userbox', { hasText: USERS[role].name }).waitFor());
      assert.match(await page.locator('.userbox').innerText(), new RegExp(`· ${role}`));
      await page.locator('h1', { hasText: 'Welcome back' }).waitFor();
      const nav = await page.locator('#sidebar nav').innerText();
      for (const l of expectNav[role].has) assert.ok(nav.includes(l), `${role} should see "${l}"`);
      for (const l of expectNav[role].not) assert.ok(!nav.split('\n').includes(l), `${role} must not see "${l}"`);
      // sign out returns to the login form
      await page.locator('#logoutBtn').click();
      await page.locator('#authForm [name=email]').waitFor();
      assertNoPageErrors(page);
      await closePage(page);
    }
    // wrong password shows an error and stays on the login form
    const page = await newPage(browser, srv.base);
    await page.goto('/');
    await page.locator('#authForm [name=email]').fill(USERS.learner.email);
    await page.locator('#authForm [name=password]').fill('wrong-password');
    await page.locator('#authForm [name=password]').press('Enter');
    await page.locator('#err .alert').waitFor();
    assert.equal(await page.locator('#logoutBtn').count(), 0);
    // the 401 from the login API is logged by Chromium as a failed resource load; that is expected here
    page.errors = page.errors.filter(e => !/status of 401/.test(e));
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('enrol: a learner enrols in a catalog course', async () => {
    const page = await newPage(browser, srv.base);
    await loginAs(page, 'lina'); // seeded: enrolled in course 1 only
    await openCourse(page, COURSE);
    await page.locator('#enrollBtn').click();
    await page.locator('text=0% complete').waitFor();
    const c = (await apiFromPage(page, `/api/courses/${await courseId(page, COURSE)}`)).data;
    assert.ok(c.enrollment, 'enrollment exists after clicking Enroll now');
    await page.goto('/#/my-learning');
    await page.locator('a.card', { hasText: COURSE }).waitFor();
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('text lesson: learner marks a reading lesson complete; sequential course shows locked items', async () => {
    const page = await newPage(browser, srv.base);
    await loginAs(page, 'learner');
    // sequential course: only the first item is open, the rest are locked
    await openCourse(page, COURSE_SEQ);
    assert.equal(await page.locator('a.item').count(), 1, 'only one unlocked item in a sequential course');
    assert.ok(await page.locator('.item.locked').count() >= 1);

    await openCourse(page, COURSE);
    await page.locator('a.item', { hasText: TEXT_LESSON }).click();
    await page.locator('h1', { hasText: TEXT_LESSON }).waitFor();
    await page.locator('#doneBtn').click();
    await page.locator('#doneBtn').waitFor({ state: 'detached' });
    await page.locator('#coursePct', { hasText: /^[1-9]\d*% complete/ }).waitFor();
    const { items } = await courseItems(page, await courseId(page, COURSE));
    assert.equal(items.find(i => i.title === TEXT_LESSON).completed, true);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('video anti-skip: seeking to the end does not complete; real playback does', async () => {
    const page = await newPage(browser, srv.base);
    await loginAs(page, 'learner');
    const cid = await courseId(page, COURSE);
    await openCourse(page, COURSE);
    await page.locator('a.item', { hasText: VIDEO_LESSON }).click();
    await page.locator('#vid').waitFor();
    // LMS-42: the seed clip is self-hosted (/demo/active-listening.mp4, 16 s; duration_sec 15); no external host is contacted
    await page.waitForFunction(() => { const v = document.querySelector('#vid'); return v && v.readyState >= 1 && v.duration > 15; });
    assert.match(await page.locator('#vid').getAttribute('src'), /^\/demo\/[a-z-]+\.mp4$/, 'seed video is served locally');
    assert.notEqual(await page.evaluate(() => document.createElement('video').canPlayType('video/mp4')), '');
    const lessonDone = async () => (await courseItems(page, cid)).items.find(i => i.title === VIDEO_LESSON).completed;

    // 1) skip: start playing, then scrub to the end -> the 'ended' heartbeat must not complete.
    // (Calling play() on an already-ended video restarts it from 0, so scrub while playing.)
    const skipBeat = page.waitForResponse(r => /\/api\/lessons\/\d+\/progress$/.test(r.url()) && r.request().method() === 'POST');
    await page.evaluate(async () => {
      const v = document.querySelector('#vid'); v.muted = true;
      await v.play();
      v.currentTime = v.duration - 0.2;
      if (!v.ended) await new Promise(r => v.addEventListener('ended', r, { once: true }));
    });
    const skip = await (await skipBeat).json();
    assert.equal(skip.completed, false, 'skipping to the end must not complete the video');
    assert.ok(skip.watched_seconds < skip.duration * 0.9);
    assert.equal(await lessonDone(), false);
    assert.equal(await page.locator('#watchStatus').innerText(), 'Watch 90% to complete');

    // 2) real playback from the start (2x is within the server's 2.05x cap) completes it
    const doneBeat = page.waitForResponse(async r => /\/api\/lessons\/\d+\/progress$/.test(r.url()) && (await r.json().catch(() => ({}))).just_completed === true,
      { timeout: 30000 });
    await page.evaluate(async () => {
      const v = document.querySelector('#vid');
      v.currentTime = 0;
      await new Promise(r => v.addEventListener('seeked', r, { once: true }));
      v.playbackRate = 2;
      await v.play();
    });
    const done = await (await doneBeat).json();
    assert.equal(done.completed, true);
    await page.locator('#watchStatus', { hasText: 'Completed' }).waitFor();
    await waitUntil(lessonDone, { message: 'video lesson completed in the course outline' });
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('quiz: learner passes the assessment and the course reaches 100%', async () => {
    const page = await newPage(browser, srv.base);
    await loginAs(page, 'learner');
    await openCourse(page, COURSE);
    await page.locator('a.item', { hasText: QUIZ }).click();
    await page.locator('#startBtn').click();
    await page.locator('#quizForm').waitFor();
    const answer = async (question, options) => {
      const card = page.locator('.card.question', { hasText: question });
      for (const o of options) await card.locator('label.option', { hasText: o }).locator('input').check();
    };
    await answer('SBI stands for', ['Situation, Behaviour, Impact']);
    await answer('Active listening includes', ['Paraphrasing', 'Open questions']);
    await page.locator('#quizForm button', { hasText: 'Submit answers' }).click();
    await page.locator('.alert.ok', { hasText: 'Passed' }).waitFor();
    assert.match(await page.locator('.alert.ok').innerText(), /You scored 100%/);
    await page.locator('text=Course progress: 100%').waitFor();
    // a learner never receives correct answers before submitting
    const q = (await apiFromPage(page, '/api/quizzes/3')).data;
    assert.equal(JSON.stringify(q).includes('"correct"'), false);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('certificate: learner views the certificate, and its public verify page works signed-out', async () => {
    const page = await newPage(browser, srv.base);
    await loginAs(page, 'learner');
    await page.goto('/#/certificates');
    await page.locator('a.card', { hasText: COURSE }).click();
    const cert = page.locator('.certificate');
    await cert.waitFor();
    const text = await cert.innerText();
    assert.match(text, /Certificate of Completion/i);
    assert.ok(text.includes(USERS.learner.name));
    assert.ok(text.includes(COURSE));
    const certUrl = page.url();
    assertNoPageErrors(page);
    await closePage(page);

    const anon = await newPage(browser, srv.base);
    await anon.goto(certUrl);
    await anon.locator('.certificate', { hasText: USERS.learner.name }).waitFor();
    assertNoPageErrors(anon);
    await closePage(anon);
  });

  test('manager report: manager sees team progress for a course', async () => {
    const page = await newPage(browser, srv.base);
    await loginAs(page, 'manager');
    // dashboard shows the team table
    await page.locator('h2', { hasText: 'My team' }).waitFor();
    await page.locator('table a', { hasText: USERS.learner.name }).waitFor();
    await page.locator('#sidebar a', { hasText: 'Progress reports' }).click();
    await page.locator('h1', { hasText: 'Progress reports' }).waitFor();
    await page.locator('table a', { hasText: COURSE }).click();
    await page.locator('h1', { hasText: COURSE }).waitFor();
    const leoRow = page.locator('tbody tr', { hasText: USERS.learner.name });
    await leoRow.waitFor();
    assert.match(await leoRow.innerText(), /100%/);
    const linaRow = page.locator('tbody tr', { hasText: USERS.lina.name });
    assert.match(await linaRow.innerText(), /\b0%/);
    // learner drill-down from the report
    await leoRow.locator('a', { hasText: USERS.learner.name }).click();
    await page.locator('h1', { hasText: USERS.learner.name }).waitFor();
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('appraisal flow: self review -> manager review (drafts hidden) -> complete -> acknowledge', async () => {
    const leo = await newPage(browser, srv.base);
    const mgr = await newPage(browser, srv.base);
    await loginAs(leo, 'learner');
    await loginAs(mgr, 'manager');

    // 1) employee completes and submits the self review
    await leo.goto('/#/appraisals');
    await leo.locator('tbody a', { hasText: USERS.learner.name }).click();
    await leo.locator('#submitSelf').waitFor();
    const comps = await leo.locator('.rating[data-key=self]').count();
    assert.ok(comps >= 1);
    for (let i = 0; i < comps; i++) await leo.locator('.rating[data-key=self]').nth(i).locator('button[data-n="4"]').click();
    await leo.locator('#selfC').fill('Finished all compliance training.');
    await leo.locator('#submitSelf').click();
    await leo.locator('.badge', { hasText: 'Manager review' }).waitFor();
    assert.equal(await leo.locator('#submitSelf').count(), 0, 'self review is locked after submitting');

    // 2) manager saves a draft review
    await mgr.goto('/#/appraisals');
    await mgr.locator('tbody a', { hasText: USERS.learner.name }).click();
    await mgr.locator('#completeMgr').waitFor();
    for (let i = 0; i < comps; i++) await mgr.locator('.rating[data-key=mgr]').nth(i).locator('button[data-n="3"]').click();
    await mgr.locator('#mgrC').fill('Solid half-year.');
    await mgr.locator('#goals').fill('Mentor a new joiner.');
    await mgr.locator('#saveMgr').click();
    await mgr.locator('.rating[data-key=mgr] button.on').first().waitFor();

    // 3) employee cannot see the manager's draft ratings or comments
    await leo.reload();
    await leo.locator('.badge', { hasText: 'Manager review' }).waitFor();
    assert.equal(await leo.locator('.rating[data-key=mgr]').count(), 0, 'draft manager ratings hidden from employee');
    assert.equal(await leo.locator('#mgrC').count(), 0);
    const id = leo.url().split('/').pop();
    const asEmployee = (await apiFromPage(leo, `/api/appraisals/${id}`)).data;
    assert.equal(asEmployee.manager_ratings, null);
    assert.equal(asEmployee.overall_rating, null);

    // 4) manager completes (confirm dialog auto-accepted by the harness)
    await mgr.locator('#completeMgr').click();
    await mgr.locator('.badge', { hasText: 'Completed' }).waitFor();
    await mgr.locator('text=Overall rating: 3 / 5').waitFor();

    // 5) employee sees the result and acknowledges
    await leo.reload();
    await leo.locator('text=Overall rating: 3 / 5').waitFor();
    await leo.locator('#ack').click();
    await leo.locator('.badge', { hasText: 'Acknowledged' }).waitFor();
    assertNoPageErrors(leo);
    assertNoPageErrors(mgr);
    await closePage(leo);
    await closePage(mgr);
  });

  test('AC3: the repo data.db was not touched by the run', () => {
    assert.equal(dataDbStat(), dataDbBefore);
  });
});
