// Sprint 3 review m2: quiz settings are validated on create and update (no coercion, nothing saved on a 400). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-quizset-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base, adminT, learnerT, mod;
async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;
before(async () => {
  await new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }));
  adminT = await login('admin@lms.local', 'admin123');
  learnerT = await login('learner@lms.local', 'learner123');
  const c = (await call(adminT, 'POST', '/api/courses', { title: 'QS', published: true })).data.id;
  mod = (await call(adminT, 'POST', `/api/courses/${c}/modules`, { title: 'M' })).data.id;
});
after(() => server.close());

const M = {
  pass: 'Pass mark must be a whole number from 0 to 100',
  att: 'Max attempts must be a whole number from 0 to 1000',
  time: 'Time limit must be a whole number of minutes from 0 to 1440',
  shuf: 'Shuffle must be true or false',
  title: 'Title is required (200 characters at most)',
  desc: 'Description must be at most 2000 characters',
};
const BAD = [
  ['pass_mark', ['abc', '5', 5.5, null, NaN, {}, [], [5], -1, 101, true], M.pass],
  ['max_attempts', ['abc', '5', 2.5, null, {}, [], -1, 1001, false], M.att],
  ['time_limit_min', ['abc', '5', 1.5, null, {}, [], -1, 1441], M.time],
  ['shuffle', ['abc', '1', 2, -1, null, {}, []], M.shuf],
  ['title', ['', '   ', null, 5, {}, [], 'x'.repeat(201)], M.title],
  ['description', [null, 5, {}, [], 'x'.repeat(2001)], M.desc],
];
const quizRow = (id) => db.prepare('SELECT * FROM quizzes WHERE id = ?').get(id);
const newQuiz = async (body = {}) => (await call(adminT, 'POST', `/api/modules/${mod}/quizzes`, { title: 'Q', ...body })).data;
const count = () => db.prepare('SELECT COUNT(*) AS n FROM quizzes').get().n;

test('PUT: every invalid value is a 400 with its exact message, and nothing is saved (other valid fields included)', async () => {
  const q = await newQuiz();
  const snap = quizRow(q.id);
  for (const [field, values, msg] of BAD) {
    for (const v of values) {
      const r = await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { title: 'Changed', pass_mark: 50, [field]: v });
      assert.equal(r.status, 400, `${field}=${JSON.stringify(v)}`);
      assert.equal(r.data.error, msg, `${field}=${JSON.stringify(v)}`);
      assert.deepEqual(quizRow(q.id), snap, `${field}=${JSON.stringify(v)} saved nothing`);
    }
  }
});

test('PUT: boundary and valid values are accepted; shuffle is stored as 0 or 1', async () => {
  const q = await newQuiz();
  const r = await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { title: 'x'.repeat(200), description: 'd'.repeat(2000), pass_mark: 0, max_attempts: 1000, time_limit_min: 1440, shuffle: false });
  assert.equal(r.status, 200);
  assert.deepEqual([r.data.pass_mark, r.data.max_attempts, r.data.time_limit_min, r.data.shuffle], [0, 1000, 1440, 0]);
  const r2 = await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { pass_mark: 100, max_attempts: 0, time_limit_min: 0, shuffle: true });
  assert.deepEqual([r2.data.pass_mark, r2.data.max_attempts, r2.data.time_limit_min, r2.data.shuffle], [100, 0, 0, 1]);
  assert.equal((await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { shuffle: 0 })).data.shuffle, 0);
  assert.equal((await call(adminT, 'PUT', `/api/quizzes/${q.id}`, {})).status, 200, 'empty body is a no-op');
});

test('the stored-XSS payload from the review is refused', async () => {
  const q = await newQuiz();
  const r = await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { pass_mark: '70" autofocus onfocus="alert(1)' });
  assert.equal(r.status, 400);
  assert.equal(quizRow(q.id).pass_mark, 70);
});

test('POST: invalid values are a 400 and no quiz is created; defaults are unchanged', async () => {
  const before = count();
  for (const [field, values, msg] of BAD) {
    for (const v of values) {
      const r = await call(adminT, 'POST', `/api/modules/${mod}/quizzes`, { title: 'Q', [field]: v });
      assert.equal(r.status, 400, `${field}=${JSON.stringify(v)}`);
      assert.equal(r.data.error, msg);
    }
  }
  assert.equal(count(), before);
  const d = await call(adminT, 'POST', `/api/modules/${mod}/quizzes`, {});
  assert.equal(d.status, 201);
  assert.deepEqual([d.data.title, d.data.description, d.data.pass_mark, d.data.max_attempts, d.data.time_limit_min], ['Quiz', '', 70, 3, 0]);
  const ok = await newQuiz({ pass_mark: 90, max_attempts: 0, time_limit_min: 15 });
  assert.deepEqual([ok.pass_mark, ok.max_attempts, ok.time_limit_min], [90, 0, 15]);
});

test('learners still get 403 (checked before validation); unknown quiz is 404', async () => {
  const q = await newQuiz();
  assert.equal((await call(learnerT, 'PUT', `/api/quizzes/${q.id}`, { pass_mark: 'abc' })).status, 403);
  assert.equal((await call(learnerT, 'POST', `/api/modules/${mod}/quizzes`, { pass_mark: 'abc' })).status, 403);
  assert.equal((await call(adminT, 'PUT', '/api/quizzes/999999', { pass_mark: 'abc' })).status, 404);
});

test('draw_count rule is unchanged and nothing is saved when another field fails', async () => {
  const q = await newQuiz();
  const r = await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { draw_count: 0, pass_mark: 'x' });
  assert.equal(r.data.error, M.pass);
  assert.match((await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { draw_count: 5 })).data.error, /^Questions per attempt must be between 1 and 0/);
});

test('PUT: position must be a whole number from 0 to 100000, all or nothing; POST ignores it', async () => {
  const q = await newQuiz();
  const snap = quizRow(q.id);
  for (const v of ['abc', '5', 5.5, null, NaN, {}, [], [1], -1, 100001, true]) {
    const r = await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { title: 'Changed', position: v });
    assert.equal(r.status, 400, JSON.stringify(v));
    assert.equal(r.data.error, 'Position must be a whole number from 0 to 100000');
    assert.deepEqual(quizRow(q.id), snap);
  }
  for (const v of [0, 100000, 7]) assert.equal((await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { position: v })).data.position, v);
  assert.equal((await call(adminT, 'PUT', `/api/quizzes/${q.id}`, { title: 'no position' })).data.position, 7, 'omitted keeps it');
  assert.equal((await call(learnerT, 'PUT', `/api/quizzes/${q.id}`, { position: 'x' })).status, 403);
  assert.equal((await newQuiz({ position: 'x' })).position, 1000, 'POST does not accept position');
});

const startDb = () => spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./server/db.js')"],
  { cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, LMS_DB: dbFile }, encoding: 'utf8' });

test('legacy rows with non-numeric or out-of-range settings are reset on startup with one count-only warning per column; valid rows untouched; a second start is silent', () => {
  const ins = db.prepare('INSERT INTO quizzes (module_id, title, pass_mark, max_attempts, time_limit_min) VALUES (?, ?, ?, ?, ?)');
  const q1 = ins.run(mod, 'bad1', 'abc', 'x', 1000000000).lastInsertRowid;
  const q2 = ins.run(mod, 'bad2', 150, 1500, 'secret-value').lastInsertRowid;
  const q3 = ins.run(mod, 'good', 55, 0, 20).lastInsertRowid;
  const r = startDb();
  assert.equal(r.status, 0, r.stderr);
  const row = (id) => { const x = quizRow(id); return [x.pass_mark, x.max_attempts, x.time_limit_min]; };
  assert.deepEqual(row(q1), [70, 3, 0]);
  assert.deepEqual(row(q2), [70, 3, 0]);
  assert.deepEqual(row(q3), [55, 0, 20]);
  const warns = r.stderr.split('\n').filter(l => l.startsWith('Quiz settings:'));
  assert.deepEqual(warns, [
    'Quiz settings: reset 2 quiz row(s) with an invalid pass_mark to the default',
    'Quiz settings: reset 2 quiz row(s) with an invalid max_attempts to the default',
    'Quiz settings: reset 2 quiz row(s) with an invalid time_limit_min to the default',
  ]);
  assert.doesNotMatch(r.stderr, /abc|secret-value|1000000000|1500/, 'no values are logged');
  const again = startDb();
  assert.equal(again.status, 0);
  assert.doesNotMatch(again.stderr, /Quiz settings/);
});

test('a start that changes only one column warns for that column only', () => {
  db.prepare('INSERT INTO quizzes (module_id, title, max_attempts) VALUES (?, ?, ?)').run(mod, 'one', 5000);
  const warns = startDb().stderr.split('\n').filter(l => l.startsWith('Quiz settings:'));
  assert.deepEqual(warns, ['Quiz settings: reset 1 quiz row(s) with an invalid max_attempts to the default']);
});
