// LMS-6: question bank / randomised quizzes through the API (AC1-AC7, AC10). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-quizdraw-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base, adminT, instrT, learnerT;

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;
before(async () => {
  await new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }));
  adminT = await login('admin@lms.local', 'admin123');
  instrT = await login('instructor@lms.local', 'instructor123');
  learnerT = await login('learner@lms.local', 'learner123');
});
after(() => server.close());

const drawMsg = (n) => `Questions per attempt must be between 1 and ${n} (or 0 for all)`;
/**
 * A published, non-sequential course with one quiz of `n` single-answer questions (question i has points i, correct
 * option 0), enrolled by the seeded learner. Quiz settings are applied with a staff PUT.
 */
async function quizWith(n, settings = {}) {
  const c = (await call(adminT, 'POST', '/api/courses', { title: `Quiz ${Math.random()}`, published: true })).data.id;
  const mod = (await call(adminT, 'POST', `/api/courses/${c}/modules`, { title: 'M' })).data.id;
  const quiz = (await call(adminT, 'POST', `/api/modules/${mod}/quizzes`, { title: 'Q', pass_mark: 100, max_attempts: 0 })).data.id;
  const ids = [];
  for (let i = 1; i <= n; i++) {
    const r = await call(adminT, 'POST', `/api/quizzes/${quiz}/questions`, { text: `Q${i}`, options: ['right', 'wrong'], correct: [0], points: i, explanation: `E${i}` });
    assert.equal(r.status, 201);
    ids.push(r.data.id);
  }
  if (Object.keys(settings).length) assert.equal((await call(adminT, 'PUT', `/api/quizzes/${quiz}`, settings)).status, 200);
  assert.equal((await call(learnerT, 'POST', `/api/courses/${c}/enroll`)).status, 200);
  return { c, quiz, ids, points: Object.fromEntries(ids.map((id, i) => [id, i + 1])) };
}
const start = (quiz, t = learnerT) => call(t, 'POST', `/api/quizzes/${quiz}/start`);
const submit = (attempt, answers, t = learnerT) => call(t, 'POST', `/api/attempts/${attempt}/submit`, { answers });
const quizRow = (id) => db.prepare('SELECT * FROM quizzes WHERE id = ?').get(id);
const attemptRow = (id) => db.prepare('SELECT * FROM quiz_attempts WHERE id = ?').get(id);
const sorted = (a) => a.slice().sort((x, y) => x - y);

test('AC1: staff set draw_count through PUT; GET shows it; existing quizzes default to 0 (all questions)', async () => {
  const { quiz } = await quizWith(10);
  assert.equal(quizRow(quiz).draw_count, 0);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM quizzes WHERE draw_count <> 0').get().n === 0, 'seeded quizzes are 0');
  const before = (await call(adminT, 'GET', `/api/quizzes/${quiz}`)).data;
  assert.deepEqual([before.draw_count, before.questions_per_attempt, before.question_count], [0, 10, 10]);
  const put = await call(instrT, 'PUT', `/api/quizzes/${quiz}`, { draw_count: 5 });
  assert.equal(put.status, 200);
  assert.equal(put.data.draw_count, 5);
  const staff = (await call(adminT, 'GET', `/api/quizzes/${quiz}`)).data;
  assert.deepEqual([staff.draw_count, staff.questions_per_attempt, staff.question_count, staff.questions.length], [5, 5, 10, 10]);
  const learner = (await call(learnerT, 'GET', `/api/quizzes/${quiz}`)).data;
  assert.deepEqual([learner.draw_count, learner.questions_per_attempt, learner.question_count, learner.questions], [5, 5, 10, undefined]);
  assert.doesNotMatch(JSON.stringify(learner), /"correct"|"explanation"/);
  assert.equal((await call(adminT, 'PUT', `/api/quizzes/${quiz}`, { draw_count: 0 })).status, 200);
  assert.equal(quizRow(quiz).draw_count, 0);
});

test('AC2: an invalid draw_count returns 400 with the exact message and saves nothing (other fields included)', async () => {
  const { quiz } = await quizWith(10, { draw_count: 3 });
  const before = quizRow(quiz);
  for (const v of [-1, 2.5, '5', null, true, 11, [5], {}]) {
    const r = await call(adminT, 'PUT', `/api/quizzes/${quiz}`, { title: 'Changed', draw_count: v });
    assert.deepEqual([r.status, r.data.error], [400, drawMsg(10)], JSON.stringify(v));
    assert.deepEqual(quizRow(quiz), before);
  }
  for (const v of [1, 10, 0]) assert.equal((await call(adminT, 'PUT', `/api/quizzes/${quiz}`, { draw_count: v })).status, 200, String(v));
  const { quiz: empty } = await quizWith(0);
  assert.deepEqual((await call(adminT, 'PUT', `/api/quizzes/${empty}`, { draw_count: 1 })).data.error, drawMsg(0));
  assert.equal((await call(adminT, 'PUT', `/api/quizzes/${empty}`, { draw_count: 0 })).status, 200);
});

test('AC2: when the pool later shrinks below draw_count, an attempt draws every remaining question without error', async () => {
  const { quiz, ids } = await quizWith(10, { draw_count: 5 });
  for (const id of ids.slice(4)) assert.equal((await call(adminT, 'DELETE', `/api/questions/${id}`)).status, 200);
  assert.equal((await call(learnerT, 'GET', `/api/quizzes/${quiz}`)).data.questions_per_attempt, 4);
  const s = await start(quiz);
  assert.equal(s.status, 200);
  assert.deepEqual(sorted(s.data.questions.map(q => q.id)), ids.slice(0, 4));
  assert.equal(s.data.question_count, 4);
});

test('AC3: start returns exactly draw_count distinct pool questions, never the answers; shuffle=0 keeps quiz order', async () => {
  const { quiz, ids } = await quizWith(10, { draw_count: 5, shuffle: 0 });
  const s = await start(quiz);
  assert.equal(s.status, 200);
  const got = s.data.questions.map(q => q.id);
  assert.equal(got.length, 5);
  assert.equal(new Set(got).size, 5);
  assert.ok(got.every(id => ids.includes(id)));
  assert.deepEqual(got, sorted(got), 'quiz order when shuffle = 0');
  assert.equal(s.data.question_count, 5);
  assert.doesNotMatch(JSON.stringify(s.data), /"correct"|"explanation"/);
});

test('AC3/AC5: with shuffle=1 the order is random, and 20 attempts draw at least 2 different question sets', async () => {
  const { quiz } = await quizWith(10, { draw_count: 5, shuffle: 1 });
  const sets = new Set(); let unsorted = 0;
  for (let i = 0; i < 20; i++) {
    const s = await start(quiz);
    assert.equal(s.status, 200, `attempt ${i + 1}`);
    const got = s.data.questions.map(q => q.id);
    assert.equal(new Set(got).size, 5);
    sets.add(sorted(got).join());
    if (got.join() !== sorted(got).join()) unsorted++;
    const r = await submit(s.data.attempt_id, {}); // pass_mark 100 with no answers: never passes, so it can retake
    assert.equal(r.data.passed, false);
  }
  // P(one set every time) = 252^-19; P(all 20 orders sorted) = 120^-20. Both are far below 1e-12.
  assert.ok(sets.size >= 2, `${sets.size} distinct sets`);
  assert.ok(unsorted > 0, 'shuffle = 1 keeps the random draw order');
});

test('AC4: the draw is stored; only drawn questions are graded and stored; answers to others are ignored', async () => {
  const { quiz, ids, points } = await quizWith(10, { draw_count: 5 });
  const s = (await start(quiz)).data;
  const drawn = s.questions.map(q => q.id);
  assert.deepEqual(JSON.parse(attemptRow(s.attempt_id).question_ids), drawn);
  const others = ids.filter(id => !drawn.includes(id));
  const answers = Object.fromEntries([...drawn.slice(0, 3), ...others].map(id => [id, [0]])); // 3 drawn right + forged others
  const r = await submit(s.attempt_id, answers);
  assert.equal(r.status, 200);
  const sum = (list) => list.reduce((t, id) => t + points[id], 0);
  assert.equal(r.data.max_points, sum(drawn));
  assert.equal(r.data.points, sum(drawn.slice(0, 3)), 'forged answers to questions not drawn earn nothing');
  assert.deepEqual(r.data.review.map(q => q.id), drawn, 'review lists only the drawn questions, in draw order');
  assert.deepEqual(Object.keys(JSON.parse(attemptRow(s.attempt_id).answers)).map(Number).sort((a, b) => a - b), sorted(drawn.slice(0, 3)));
  assert.deepEqual([(await submit(s.attempt_id, answers)).status, (await submit(s.attempt_id, answers)).data.error], [400, 'Attempt already submitted']);

  const s2 = (await start(quiz)).data;
  const notDrawn = ids.filter(id => !s2.questions.some(q => q.id === id));
  const forged = await submit(s2.attempt_id, Object.fromEntries(notDrawn.map(id => [id, [0]])));
  assert.deepEqual([forged.data.points, forged.data.score, forged.data.passed], [0, 0, false]);
});

test('AC4: the submit update and the course progress share one transaction (a failure leaves the attempt open)', async () => {
  const { c, quiz } = await quizWith(3, { draw_count: 2, pass_mark: 50 });
  const s = (await start(quiz)).data;
  const right = Object.fromEntries(s.questions.map(q => [q.id, [0]]));
  const uid = db.prepare("SELECT id FROM users WHERE email = 'learner@lms.local'").get().id;
  db.exec(`CREATE TRIGGER fail_progress BEFORE UPDATE ON enrollments WHEN NEW.user_id = ${uid} AND NEW.course_id = ${c}
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END`);
  try {
    assert.equal((await submit(s.attempt_id, right)).status, 500);
  } finally { db.exec('DROP TRIGGER fail_progress'); }
  assert.equal(attemptRow(s.attempt_id).submitted_at, null, 'attempt update rolled back');
  const ok = await submit(s.attempt_id, right);
  assert.deepEqual([ok.status, ok.data.passed, ok.data.course_progress.progress], [200, true, 100]);
});

test('AC6: draw_count = 0 returns every question, stores no draw, and grades all questions as before', async () => {
  const { quiz, ids, points } = await quizWith(6, { shuffle: 0 });
  const s = (await start(quiz)).data;
  assert.deepEqual(s.questions.map(q => q.id), ids);
  assert.equal(attemptRow(s.attempt_id).question_ids, null);
  const r = await submit(s.attempt_id, { [ids[0]]: [0], [ids[1]]: [1] });
  assert.equal(r.data.max_points, Object.values(points).reduce((a, b) => a + b, 0));
  assert.equal(r.data.points, points[ids[0]]);
  assert.equal(r.data.review.length, 6);
});

test('AC7: resuming an unfinished attempt returns the same draw in the same order; attempt counting is unchanged', async () => {
  const { quiz } = await quizWith(10, { draw_count: 4, shuffle: 1, max_attempts: 2, time_limit_min: 15 });
  const a = (await start(quiz)).data;
  const b = (await start(quiz)).data;
  assert.equal(b.attempt_id, a.attempt_id);
  assert.deepEqual(b.questions.map(q => q.id), a.questions.map(q => q.id));
  assert.equal(b.deadline, a.deadline);
  const row = attemptRow(a.attempt_id);
  const startedIso = new Date(row.started_at.replace(' ', 'T') + 'Z').toISOString(); // server clock, as stored
  const g = (await call(learnerT, 'GET', `/api/quizzes/${quiz}`)).data;
  assert.deepEqual(g.open_attempt, { id: a.attempt_id, started_at: startedIso, deadline: new Date(Date.parse(startedIso) + 15 * 60000).toISOString() });
  assert.equal(g.open_attempt.deadline, a.deadline);
  assert.equal(g.attempts_used, 0, 'starting and resuming do not use an attempt');
  // two concurrent starts never create a second open attempt
  await submit(a.attempt_id, {});
  const [c1, c2] = await Promise.all([start(quiz), start(quiz)]);
  assert.equal(c1.data.attempt_id, c2.data.attempt_id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM quiz_attempts WHERE quiz_id = ? AND submitted_at IS NULL').get(quiz).n, 1);
  await submit(c1.data.attempt_id, {});
  const after = (await call(learnerT, 'GET', `/api/quizzes/${quiz}`)).data;
  assert.deepEqual([after.attempts_used, after.open_attempt], [2, null]);
  assert.deepEqual([(await start(quiz)).status, (await start(quiz)).data.error], [400, 'No attempts left']);
});

test('AC7: without a time limit open_attempt.deadline is null', async () => {
  const { quiz } = await quizWith(3, { draw_count: 2 });
  const a = (await start(quiz)).data;
  const g = (await call(learnerT, 'GET', `/api/quizzes/${quiz}`)).data;
  assert.deepEqual([g.open_attempt.id, g.open_attempt.deadline], [a.attempt_id, null]);
});

test('AC10: learners get 403 on PUT with draw_count; nothing is saved', async () => {
  const { quiz } = await quizWith(5);
  assert.equal((await call(learnerT, 'PUT', `/api/quizzes/${quiz}`, { draw_count: 2 })).status, 403);
  assert.equal(quizRow(quiz).draw_count, 0);
});

test('Migration: on an existing populated pre-LMS-6 DB the columns are added; a second start is a no-op that keeps data', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-quizmig-')), 'old.db');
  const runDbJs = () => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', "await import('./server/db.js')"],
    { env: { ...process.env, LMS_DB: file }, cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8' });
  let r = runDbJs(); // seeded, populated DB
  assert.equal(r.status, 0, r.stderr);
  let d = new DatabaseSync(file);
  d.exec('ALTER TABLE quizzes DROP COLUMN draw_count; ALTER TABLE quiz_attempts DROP COLUMN question_ids'); // as before Sprint 3
  d.exec(`INSERT INTO quiz_attempts (user_id, quiz_id, submitted_at, score) VALUES (4, 1, datetime('now'), 40)`);
  const quizzes = d.prepare('SELECT COUNT(*) AS n FROM quizzes').get().n;
  d.close();
  r = runDbJs();
  assert.equal(r.status, 0, r.stderr);
  d = new DatabaseSync(file);
  assert.equal(d.prepare('SELECT COUNT(*) AS n FROM quizzes WHERE draw_count = 0').get().n, quizzes, 'existing quizzes get 0 (all questions)');
  assert.equal(d.prepare('SELECT question_ids FROM quiz_attempts WHERE score = 40').get().question_ids, null, 'legacy attempts keep NULL');
  d.exec(`UPDATE quizzes SET draw_count = 2 WHERE id = 1; UPDATE quiz_attempts SET question_ids = '[1,2]' WHERE score = 40`);
  d.close();
  r = runDbJs();
  assert.equal(r.status, 0, r.stderr);
  d = new DatabaseSync(file);
  assert.equal(d.prepare('SELECT draw_count FROM quizzes WHERE id = 1').get().draw_count, 2);
  assert.equal(d.prepare('SELECT question_ids FROM quiz_attempts WHERE score = 40').get().question_ids, '[1,2]');
  assert.equal(d.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('quizzes') WHERE name = 'draw_count'").get().n, 1);
  d.close();
});

// ---------- BUG-6: malformed answers are a 400, never a 500 ----------
test('BUG-6: non-list answer values are a 400, nothing is written, the attempt stays open and a valid resubmit works', async () => {
  const { quiz, ids } = await quizWith(3);
  const at = (await start(quiz)).data.attempt_id;
  const MSG = 'Answers must be lists of option numbers';
  const bad = [
    ['a string', { [ids[0]]: '0' }], ['a number', { [ids[0]]: 0 }], ['an object', { [ids[0]]: { 0: 1 } }], ['true', { [ids[0]]: true }],
    ['a nested array', { [ids[0]]: [[0]] }], ['a string entry', { [ids[0]]: ['0'] }], ['a non-integer entry', { [ids[0]]: [0.5] }],
    ['a null entry', { [ids[0]]: [null] }], ['one bad value among good ones', { [ids[0]]: [0], [ids[1]]: 'x' }],
    ['answers as an array', [[0]]], ['answers as a string', 'abc'], ['answers as a number', 5],
  ];
  for (const [label, answers] of bad) {
    const r = await submit(at, answers);
    assert.equal(r.status, 400, label);
    assert.equal(r.data.error, MSG, label);
    assert.equal(attemptRow(at).submitted_at, null, `${label}: attempt still open`);
  }
  assert.equal((await call(learnerT, 'POST', `/api/attempts/${at}/submit`, [1, 2])).status, 400, 'array-valued top-level body');
  const ok = await submit(at, { [ids[0]]: [0], [ids[1]]: null, [ids[2]]: [0] });
  assert.equal(ok.status, 200, 'null means unanswered');
  assert.equal(ok.data.points, 1 + 3);
});

test('BUG-6: answers null or missing is still an empty submission; an already-submitted attempt keeps its own 400', async () => {
  const { quiz } = await quizWith(2);
  const a1 = (await start(quiz)).data.attempt_id;
  assert.equal((await submit(a1, null)).status, 200);
  assert.equal((await submit(a1, { x: 'bad' })).data.error, 'Attempt already submitted');
  const a2 = (await start(quiz)).data.attempt_id;
  assert.equal((await call(learnerT, 'POST', `/api/attempts/${a2}/submit`, {})).status, 200);
});
