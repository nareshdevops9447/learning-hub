// T16 (Sprint 3): LMS-6 question bank, browser criteria AC8 (quiz editor) and AC9 (learner start, attempt, result),
// plus AC7 in the browser (reload and resume keep the same drawn questions). Plan: docs/qa/LMS-6-test-plan.md.
// UX: docs/design/LMS-6-question-bank.md. The Sprint 1 quiz journey (journeys.e2e.cjs) stays green. Run: npm run e2e
//
// One server (temp LMS_DB, free port) and one Chromium per file. Every test builds its own course and quiz through the
// API (10 questions whose correct answer is always option 0, so the test can answer correctly without reading answers
// from the learner API, which never sends them). The only page.route use is the AC8 server-400 case: the client never
// sends an invalid draw_count, so the body is rewritten and the REAL server answers. Chromium logs a "Failed to load
// resource … 400" line for that deliberate 400; only that line is filtered.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { USERS, startServer, launchBrowser, newPage, loginAs, waitUntil, closePage } = require('./helpers.cjs');

const SHOTS = process.env.E2E_SHOTS || path.join(os.tmpdir(), 'lms-e2e-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };
const MOBILE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-US' };
const XSS = '<img src=x onerror="window.__xss=1">';
const AC8 = (n) => `Each attempt draws this many questions at random. Leave 0 to ask all ${n}.`;
const SERVER_MSG = (n) => `Questions per attempt must be between 1 and ${n} (or 0 for all)`;

let srv, browser, adminToken, leoToken, seq = 0;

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

/** Published course with one quiz of `size` single-choice questions (correct = option 0); Leo is enrolled. */
async function makeQuiz({ size = 10, draw = 5, maxAttempts = 3, passMark = 100, timeLimit = 0, xss = false } = {}) {
  seq += 1;
  const c = await admin('/api/courses', 'POST', { title: `LMS-6 course ${seq}`, description: 'bank', published: true });
  const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'M' });
  const q = await admin(`/api/modules/${m.id}/quizzes`, 'POST', { title: `Bank quiz ${seq}` });
  for (let i = 1; i <= size; i++) {
    await admin(`/api/quizzes/${q.id}/questions`, 'POST', { text: `Q${i} of the pool${xss && i === 1 ? ' ' + XSS : ''}`, type: 'single',
      options: [`right ${i}${xss && i === 1 ? ' ' + XSS : ''}`, `wrong ${i}a`, `wrong ${i}b`], correct: [0], points: 1, explanation: '' });
  }
  await admin(`/api/quizzes/${q.id}`, 'PUT', { draw_count: draw, max_attempts: maxAttempts, pass_mark: passMark, time_limit_min: timeLimit, shuffle: 1 });
  assert.equal((await api(leoToken, `/api/courses/${c.id}/enroll`, 'POST')).status, 200);
  return { course: c, quiz: q };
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
const EXPECTED_4XX = /^console\.error: Failed to load resource: the server responded with a status of 4\d\d\b/;
async function assertClean(page, { allow4xx = false } = {}) {
  const errs = allow4xx ? page.errors.filter(e => !EXPECTED_4XX.test(e)) : page.errors;
  assert.deepEqual(errs, [], `page errors:\n${errs.join('\n')}`);
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no injected script ran');
}
const text = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim();
const noHScroll = async (page, tag) => {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= 375, `${tag}: scrollWidth ${sw} <= 375`);
};
function recordPuts(page, quizId) {
  const seen = [];
  page.on('request', r => { if (new URL(r.url()).pathname === `/api/quizzes/${quizId}` && r.method() === 'PUT') seen.push(JSON.parse(r.postData())); });
  return seen;
}

async function openEditor(quiz, opts = DESKTOP) {
  const page = await recPage(opts);
  await loginAs(page, 'admin');
  await page.goto(`/#/admin/quiz/${quiz.id}`);
  const draw = page.getByLabel('Questions per attempt', { exact: true });
  await draw.waitFor();
  return { page, draw, hint: page.locator('#qsDrawHint'), err: page.locator('#qsDrawErr'), save: page.locator('#qsSave') };
}
async function assertDrawError(e, msg) {
  await e.err.filter({ hasText: msg }).waitFor();
  assert.equal(await e.err.innerText(), msg);
  assert.equal(await e.draw.getAttribute('aria-invalid'), 'true');
  assert.match(await e.draw.getAttribute('aria-describedby'), /^qsDrawErr\b/);
  assert.equal(await e.page.evaluate(() => document.activeElement?.id), 'qsDraw');
}
/** Learner on the quiz intro page. */
async function openIntro(quiz, opts = DESKTOP) {
  const page = await recPage(opts);
  await loginAs(page, 'learner');
  await page.goto(`/#/quiz/${quiz.id}`);
  await page.locator('h1', { hasText: quiz.title }).waitFor();
  return page;
}
const drawnTexts = (page) => page.locator('#quizForm .question h3').evaluateAll(hs => hs.map(h => h.childNodes[0].textContent.trim()));

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.admin.email, password: USERS.admin.password })).data.token;
  leoToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.learner.email, password: USERS.learner.password })).data.token;
});
after(async () => { await browser?.close(); await srv?.stop(); });

// ==================================================================== AC8: editor
describe('LMS-6 AC8: quiz editor Questions per attempt', () => {
  test('LMS-6 AC8: the field is labelled, the hint follows the value, and saving 5 updates the heading and the builder line', async () => {
    const { course, quiz } = await makeQuiz({ draw: 0 });
    const e = await openEditor(quiz);
    for (const [label, id] of [['Title', 'qsTitle'], ['Pass mark (%)', 'qsPass'], ['Max attempts (0 = unlimited)', 'qsAttempts'],
      ['Time limit (minutes, 0 = none)', 'qsTime'], ['Description', 'qsDesc']]) {
      assert.equal(await e.page.getByLabel(label, { exact: true }).getAttribute('id'), id, `${label} is labelled`);
    }
    assert.equal(await e.draw.getAttribute('type'), 'number');
    assert.equal(await e.draw.inputValue(), '0');
    assert.equal(await text(e.hint), `All 10 questions, every attempt. ${AC8(10)}`);
    await e.draw.fill('10');
    assert.equal(await text(e.hint), 'All 10 questions, in a new order each attempt if Shuffle is on. Leave 0 to ask all 10.');
    await e.draw.fill('2');
    assert.equal(await text(e.hint), `2 of 10 questions per attempt, drawn at random. ${AC8(10)} With so few questions, scores vary a lot between attempts.`);
    await e.draw.fill('5');
    assert.equal(await text(e.hint), `5 of 10 questions per attempt, drawn at random. ${AC8(10)}`);
    assert.equal(await e.hint.locator('strong').innerText(), '5 of 10 questions per attempt, drawn at random.');
    const puts = recordPuts(e.page, quiz.id);
    await e.save.click();
    await waitUntil(async () => (await toasts(e.page)).includes('Saved'), { message: 'Saved toast' });
    assert.equal(puts.length, 1);
    assert.equal(puts[0].draw_count, 5);
    assert.equal((await admin(`/api/quizzes/${quiz.id}`)).draw_count, 5);
    assert.equal(await e.page.locator('#qsPoolHead').innerText(), 'Questions in the pool (10)');
    await e.page.goto(`/#/admin/course/${course.id}`);
    await e.page.getByText('10 questions · 5 per attempt', { exact: false }).waitFor();
    await assertClean(e.page);
    await closePage(e.page);
  });

  test('LMS-6 AC8: client errors (-1, 2.5, 11) are inline, send no request, and clear on input', async () => {
    const { quiz } = await makeQuiz({ draw: 0 });
    const e = await openEditor(quiz);
    const puts = recordPuts(e.page, quiz.id);
    for (const [v, msg] of [['-1', 'Enter a whole number, or 0 for all questions.'], ['2.5', 'Enter a whole number, or 0 for all questions.'],
      ['11', 'This quiz has only 10 questions. Enter 10 or fewer, or 0 for all.']]) {
      await e.draw.fill(v);
      await e.save.click();
      await assertDrawError(e, msg);
    }
    assert.equal(puts.length, 0, 'no request');
    await e.draw.fill('3');
    assert.equal(await e.err.innerText(), '');
    assert.equal(await e.draw.getAttribute('aria-invalid'), null);
    assert.deepEqual(await toasts(e.page), []);
    assert.equal((await admin(`/api/quizzes/${quiz.id}`)).draw_count, 0, 'nothing saved');
    await assertClean(e.page);
    await closePage(e.page);
  });

  test('LMS-6 AC8: a real server 400 is inline under the field; no Saved toast; values kept; Save re-enabled', async () => {
    const { quiz } = await makeQuiz({ draw: 0 });
    const e = await openEditor(quiz);
    await e.page.route(`**/api/quizzes/${quiz.id}`, route => route.request().method() === 'PUT'
      ? route.continue({ postData: JSON.stringify({ ...JSON.parse(route.request().postData()), draw_count: 99 }) }) : route.continue());
    await e.page.getByLabel('Title', { exact: true }).fill('Renamed by the test');
    await e.draw.fill('5');
    await e.save.click();
    await assertDrawError(e, SERVER_MSG(10));
    assert.ok(!(await toasts(e.page)).includes('Saved'));
    assert.equal(await e.draw.inputValue(), '5', 'value kept');
    assert.equal(await e.save.isDisabled(), false);
    assert.equal(await e.save.innerText(), 'Save settings');
    const saved = await admin(`/api/quizzes/${quiz.id}`);
    assert.deepEqual([saved.draw_count, saved.title], [0, quiz.title], 'nothing saved (title neither)');
    await assertClean(e.page, { allow4xx: true });
    await closePage(e.page);
  });

  test('LMS-6 AC8: double-clicking Save settings sends one request (Saving… state)', async () => {
    const { quiz } = await makeQuiz({ draw: 0 });
    const e = await openEditor(quiz);
    const puts = recordPuts(e.page, quiz.id);
    await e.draw.fill('4');
    await e.save.dblclick();
    await waitUntil(async () => (await toasts(e.page)).includes('Saved'), { message: 'Saved toast' });
    assert.equal(puts.length, 1);
    await assertClean(e.page);
    await closePage(e.page);
  });

  test('LMS-6 AC8: the editor with an error fits at 375px in light and dark', async () => {
    const { quiz } = await makeQuiz({ draw: 0 });
    for (const colorScheme of ['light', 'dark']) {
      const e = await openEditor(quiz, { ...MOBILE, colorScheme });
      await e.draw.fill('11');
      await e.save.click();
      await assertDrawError(e, 'This quiz has only 10 questions. Enter 10 or fewer, or 0 for all.');
      await noHScroll(e.page, `editor ${colorScheme}`);
      const box = await e.draw.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 375);
      await e.page.screenshot({ path: path.join(SHOTS, `lms6-editor-375-${colorScheme}.png`), fullPage: true });
      await assertClean(e.page);
      await closePage(e.page);
    }
  });
});

// ==================================================================== AC9 + AC7: learner
describe('LMS-6 AC9: learner start, attempt, result', () => {
  test('LMS-6 AC9: the intro shows the draw size; the attempt shows Question i of 5 and counts answers', async () => {
    const { quiz } = await makeQuiz({ xss: true });
    const page = await openIntro(quiz);
    const stat = page.locator('.stat').first();
    assert.equal(await text(stat.locator('.value')), '5');
    assert.equal(await text(stat.locator('.label')), 'Questions per attempt');
    await page.getByText("You'll answer 5 questions picked at random from 10. Each attempt picks a new set.", { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.locator('#quizForm').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'H1', 'focus moves to the quiz heading');
    const legends = await page.locator('#quizForm fieldset legend').allInnerTexts();
    assert.deepEqual(legends.map(s => s.trim()), [1, 2, 3, 4, 5].map(i => `Question ${i} of 5`));
    assert.equal(await page.locator('#quizForm .question').count(), 5);
    // UX T15: each question card is a named group "Question i of k {text} (1 pt)".
    for (let i = 1; i <= 5; i++) {
      await page.getByRole('group', { name: new RegExp(`^Question ${i} of 5 Q(10|[1-9]) of the pool.* \\(1 pt\\)$`) }).waitFor();
    }
    const texts = await drawnTexts(page);
    assert.equal(new Set(texts).size, 5, 'five distinct questions');
    assert.ok(texts.every(t => /^Q(10|[1-9]) of the pool/.test(t)), 'all from the pool');
    assert.equal(await page.locator('#quizProgress').innerText(), '0 of 5 answered');
    await page.locator('#quizForm .question').first().locator('input').first().check();
    assert.equal(await page.locator('#quizProgress').innerText(), '1 of 5 answered');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-6 AC7/AC9: reload and resume keep the same questions in the same order; no attempt is used', async () => {
    const { quiz } = await makeQuiz({ timeLimit: 10 });
    const page = await openIntro(quiz);
    const attemptsLeft = () => text(page.locator('.stat').nth(3).locator('.value'));
    assert.equal(await attemptsLeft(), '3');
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.locator('#quizForm').waitFor();
    const first = await drawnTexts(page);
    await page.reload();
    await page.locator('h1', { hasText: quiz.title }).waitFor();
    const info = page.locator('#resumeInfo');
    await info.waitFor();
    assert.match(await text(info), /^You started this attempt on .+\. Resume to carry on with the same questions\. Time left: \d+:\d\d\.$/);
    assert.equal(await page.getByRole('button', { name: 'Start assessment' }).count(), 0, 'no Start while an attempt is open');
    assert.equal(await attemptsLeft(), '3', 'opening an attempt uses none');
    await page.getByRole('button', { name: 'Resume assessment' }).click();
    await page.locator('#quizForm').waitFor();
    assert.deepEqual(await drawnTexts(page), first, 'same draw, same order');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-6 AC9: result and review list only the drawn questions, with Correct/Incorrect in words', async () => {
    const { quiz } = await makeQuiz({ passMark: 60, xss: true });
    const page = await openIntro(quiz);
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.locator('#quizForm').waitFor();
    const drawn = await drawnTexts(page);
    // Answer 4 of 5 correctly (option 0), leave the last one unanswered.
    const cards = page.locator('#quizForm .question');
    for (let i = 0; i < 4; i++) await cards.nth(i).locator('input').first().check();
    page.once('dialog', d => { assert.equal(d.message(), '1 of 5 questions are unanswered. Submit anyway?'); });
    await page.getByRole('button', { name: 'Submit answers' }).click();
    await page.locator('h2', { hasText: 'Review: the 5 questions in this attempt' }).waitFor();
    assert.match(await text(page.locator('.alert').first()), /You scored 80% \(4\/5 points\)/);
    const review = page.locator('.question h3');
    assert.equal(await review.count(), 5);
    const reviewTexts = await review.evaluateAll(hs => hs.map(h => h.textContent.replace(/^[^A-Za-z]*(Correct\.|Incorrect\.)\s*\d+\.\s*/, '').trim()));
    assert.deepEqual(reviewTexts, drawn, 'review = the drawn questions, in draw order');
    assert.deepEqual((await page.locator('.question .sr-only').allTextContents()).map(s => s.trim()),
      ['Correct.', 'Correct.', 'Correct.', 'Correct.', 'Incorrect.']);
    // UX T15 M3: after a pass, the review says in words which option was chosen and which is correct.
    const qcards = page.locator('.question');
    for (let i = 0; i < 4; i++) {
      const right = qcards.nth(i).locator('.option').first();
      assert.equal(await right.locator('.badge', { hasText: 'Your answer' }).count(), 1, `card ${i + 1}: Your answer`);
      assert.equal(await right.locator('.badge', { hasText: 'Correct answer' }).count(), 1, `card ${i + 1}: Correct answer`);
    }
    assert.equal(await qcards.nth(4).getByText('Your answer').count(), 0, 'unanswered: no Your answer');
    assert.equal(await qcards.nth(4).locator('.option').first().getByText('Correct answer').count(), 1, 'unanswered: the correct option is named');
    await assertClean(page);
    await closePage(page);
  });

  test('LMS-6 AC9: learner intro, attempt and review fit at 375px in light and dark', async () => {
    for (const colorScheme of ['light', 'dark']) {
      const { quiz } = await makeQuiz({ passMark: 100 });
      const page = await openIntro(quiz, { ...MOBILE, colorScheme });
      await noHScroll(page, `intro ${colorScheme}`);
      await page.getByRole('button', { name: 'Start assessment' }).click();
      await page.locator('#quizForm').waitFor();
      await noHScroll(page, `attempt ${colorScheme}`);
      await page.screenshot({ path: path.join(SHOTS, `lms6-attempt-375-${colorScheme}.png`), fullPage: true });
      // the harness accepts the "unanswered" confirm
      await page.getByRole('button', { name: 'Submit answers' }).click();
      await page.locator('h2', { hasText: 'Review: the 5 questions in this attempt' }).waitFor();
      await noHScroll(page, `review ${colorScheme}`);
      await page.screenshot({ path: path.join(SHOTS, `lms6-review-375-${colorScheme}.png`), fullPage: true });
      await assertClean(page);
      await closePage(page);
    }
  });

  test('LMS-6 AC6 (browser): a quiz with draw_count 0 shows "Questions" and asks all of them', async () => {
    const { quiz } = await makeQuiz({ size: 4, draw: 0 });
    const page = await openIntro(quiz);
    const stat = page.locator('.stat').first();
    assert.equal(await text(stat.locator('.label')), 'Questions');
    assert.equal(await text(stat.locator('.value')), '4');
    assert.equal(await page.getByText('picked at random').count(), 0);
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.locator('#quizForm').waitFor();
    assert.deepEqual((await page.locator('#quizForm fieldset legend').allInnerTexts()).map(s => s.trim()),
      [1, 2, 3, 4].map(i => `Question ${i} of 4`));
    await assertClean(page);
    await closePage(page);
  });
  test('LMS-6 AC9 (UX M3): before a pass the review names the learner\'s answer but never the correct one', async () => {
    const { quiz } = await makeQuiz({ passMark: 100 });
    const page = await openIntro(quiz);
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.locator('#quizForm').waitFor();
    await page.locator('#quizForm .question').first().locator('input').nth(1).check();   // a wrong answer
    await page.getByRole('button', { name: 'Submit answers' }).click();   // the harness accepts the confirm
    await page.locator('h2', { hasText: 'Review: the 5 questions in this attempt' }).waitFor();
    assert.equal(await page.locator('.question').first().getByText('Your answer').count(), 1);
    assert.equal(await page.getByText('Correct answer', { exact: true }).count(), 0, 'correct answers not revealed before a pass');
    await page.getByText('Correct answers are revealed once you pass.').waitFor();
    await assertClean(page);
    await closePage(page);
  });
});

describe('LMS-6 UX: Add question form', () => {
  test('LMS-6 UX M1/M2: the Add question fields and options are labelled and grouped; adding a question grows the pool', async () => {
    const { quiz } = await makeQuiz({ draw: 5 });
    const page = await recPage();
    await loginAs(page, 'admin');
    await page.goto(`/#/admin/quiz/${quiz.id}`);
    const form = page.locator('#nq');
    for (const [label, id] of [['Question', 'nqText'], ['Type', 'nqType'], ['Points', 'nqPoints'], ['Explanation (shown after passing)', 'nqExpl']]) {
      assert.equal(await form.getByLabel(label, { exact: true }).getAttribute('id'), id, `${label} is labelled`);
    }
    const single = form.getByRole('group', { name: 'Options (tick the correct one)' });
    await single.waitFor();
    for (let i = 1; i <= 2; i++) {
      await single.getByLabel(`Option ${i}`, { exact: true }).waitFor();
      await single.getByLabel(`Option ${i} is correct`, { exact: true }).waitFor();
    }
    await single.getByLabel('Option 3 (optional)', { exact: true }).waitFor();
    await form.getByLabel('Type', { exact: true }).selectOption('multiple');
    await form.getByRole('group', { name: 'Options (tick the correct ones)' }).waitFor();
    await form.getByLabel('Type', { exact: true }).selectOption('truefalse');
    await form.getByRole('group', { name: 'Correct answer' }).getByLabel('False').waitFor();
    await form.getByLabel('Type', { exact: true }).selectOption('single');
    await form.getByLabel('Question', { exact: true }).fill(`Added by label ${XSS}`);
    const opts = form.getByRole('group', { name: 'Options (tick the correct one)' });
    await opts.getByLabel('Option 1', { exact: true }).fill('No');
    await opts.getByLabel('Option 2', { exact: true }).fill('Yes');
    await opts.getByLabel('Option 2 is correct', { exact: true }).check();
    await form.getByRole('button', { name: 'Add question' }).click();
    await waitUntil(async () => (await toasts(page)).includes('Question added'), { message: 'Question added toast' });
    await page.locator('#qsPoolHead', { hasText: 'Questions in the pool (11)' }).waitFor();
    const added = (await admin(`/api/quizzes/${quiz.id}`)).questions.find(q => q.text.startsWith('Added by label'));
    assert.deepEqual([added.options, added.correct], [['No', 'Yes'], [1]]);
    await assertClean(page);
    await closePage(page);
  });
});
