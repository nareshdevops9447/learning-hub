// End-to-end API tests. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;

test('auth: bad password rejected, good one accepted', async () => {
  assert.equal((await call(null, 'POST', '/api/auth/login', { email: 'learner@lms.local', password: 'nope' })).status, 401);
  assert.ok(await login('learner@lms.local', 'learner123'));
  assert.equal((await call(null, 'GET', '/api/me')).status, 401);
});

test('learner cannot see drafts or use admin endpoints', async () => {
  const t = await login('learner@lms.local', 'learner123');
  const courses = (await call(t, 'GET', '/api/courses')).data;
  assert.ok(courses.every(c => c.published));
  assert.equal((await call(t, 'POST', '/api/courses', { title: 'x' })).status, 403);
  assert.equal((await call(t, 'GET', '/api/users')).status, 403);
});

test('full course journey: locking, video anti-skip, quiz grading, certificate', async () => {
  const t = await login('learner@lms.local', 'learner123');
  const course = (await call(t, 'GET', '/api/courses/1')).data;
  const items = course.modules.flatMap(m => [...m.lessons, ...m.quizzes]);
  assert.equal(items[0].locked, false);
  assert.equal(items[1].locked, true, 'second item locked in sequential course');

  // locked item access is refused
  assert.equal((await call(t, 'GET', `/api/lessons/${items[1].id}`)).status, 423);

  // text lesson -> complete
  const r1 = await call(t, 'POST', `/api/lessons/${items[0].id}/complete`);
  assert.equal(r1.status, 200);
  assert.ok(r1.data.course_progress.progress > 0);

  // video: cannot mark complete manually, and a forged huge delta is capped
  const vid = items[1];
  assert.equal((await call(t, 'POST', `/api/lessons/${vid.id}/complete`)).status, 400);
  await call(t, 'GET', `/api/lessons/${vid.id}`); // opening the lesson starts the watch clock
  const forged = await call(t, 'POST', `/api/lessons/${vid.id}/progress`, { position: 15, duration: 15, watched_delta: 15 });
  assert.equal(forged.data.completed, false, 'first beat cannot complete instantly beyond the cap');
  assert.ok(forged.data.watched_seconds < 15 * 0.9 || forged.data.completed === false);
  // simulate genuine viewing: subsequent beats separated by real time
  await new Promise(r => setTimeout(r, 1100));
  const beat = await call(t, 'POST', `/api/lessons/${vid.id}/progress`, { position: 15, duration: 15, watched_delta: 5 });
  assert.equal(beat.data.completed, false, 'delta capped by wall-clock time');
  // fast-forward the stored clock instead of really waiting
  const { db } = await import('../server/db.js');
  db.prepare('UPDATE lesson_progress SET last_report_at = ? WHERE lesson_id = ?').run(Date.now() - 60000, vid.id);
  const done = await call(t, 'POST', `/api/lessons/${vid.id}/progress`, { position: 15, duration: 15, watched_delta: 15 });
  assert.equal(done.data.completed, true);
  assert.equal(done.data.just_completed, true);

  // resume position is stored
  const again = (await call(t, 'GET', `/api/lessons/${vid.id}`)).data;
  assert.equal(again.last_position, 15);

  // complete the rest of the lessons
  for (const it of items.filter(i => i.kind === 'lesson').slice(2)) {
    if (it.type === 'video') {
      db.prepare(`INSERT OR REPLACE INTO lesson_progress (user_id, lesson_id, last_report_at) VALUES (4, ?, ?)`).run(it.id, Date.now() - 600000);
      const r = await call(t, 'POST', `/api/lessons/${it.id}/progress`, { position: 60, duration: 60, watched_delta: 60 });
      if (r.status === 423) continue; // quiz in between still locked — handled below
    } else await call(t, 'POST', `/api/lessons/${it.id}/complete`);
  }

  // quiz 1: fail first, then pass
  const quiz = items.find(i => i.kind === 'quiz');
  const start = (await call(t, 'POST', `/api/quizzes/${quiz.id}/start`)).data;
  assert.ok(start.questions.length === 5 && start.questions.every(q => q.correct === undefined), 'answers hidden');
  const bad = await call(t, 'POST', `/api/attempts/${start.attempt_id}/submit`, { answers: {} });
  assert.equal(bad.data.passed, false);
  assert.equal(bad.data.score, 0);

  const qs = db.prepare('SELECT id, correct FROM questions WHERE quiz_id = ?').all(quiz.id);
  const right = Object.fromEntries(qs.map(q => [q.id, JSON.parse(q.correct)]));
  const s2 = (await call(t, 'POST', `/api/quizzes/${quiz.id}/start`)).data;
  const good = await call(t, 'POST', `/api/attempts/${s2.attempt_id}/submit`, { answers: right });
  assert.equal(good.data.score, 100);
  assert.equal(good.data.passed, true);
  assert.equal((await call(t, 'POST', `/api/quizzes/${quiz.id}/start`)).status, 400, 'cannot retake after passing');

  // finish module 2
  const c2 = (await call(t, 'GET', '/api/courses/1')).data;
  for (const it of c2.modules[1].lessons) {
    if (it.type === 'video') {
      db.prepare(`INSERT OR REPLACE INTO lesson_progress (user_id, lesson_id, last_report_at) VALUES (4, ?, ?)`).run(it.id, Date.now() - 600000);
      await call(t, 'POST', `/api/lessons/${it.id}/progress`, { position: 60, duration: 60, watched_delta: 60 });
    } else await call(t, 'POST', `/api/lessons/${it.id}/complete`);
  }
  const fq = c2.modules[1].quizzes[0];
  const fqs = db.prepare('SELECT id, correct FROM questions WHERE quiz_id = ?').all(fq.id);
  const s3 = (await call(t, 'POST', `/api/quizzes/${fq.id}/start`)).data;
  const fin = await call(t, 'POST', `/api/attempts/${s3.attempt_id}/submit`, { answers: Object.fromEntries(fqs.map(q => [q.id, JSON.parse(q.correct)])) });
  assert.equal(fin.data.course_progress.progress, 100);

  const certs = (await call(t, 'GET', '/api/certificates')).data;
  assert.equal(certs.length, 1);
  const verify = await call(null, 'GET', `/api/certificates/verify/${certs[0].code}`);
  assert.equal(verify.data.name, 'Leo Learner');
});

test('reports: manager sees own team only', async () => {
  const m = await login('manager@lms.local', 'manager123');
  const r = (await call(m, 'GET', '/api/reports/courses/1')).data;
  assert.equal(r.learners.length, 2);
  const leo = r.learners.find(l => l.name === 'Leo Learner');
  assert.equal(leo.progress, 100);
  assert.equal((await call(m, 'GET', '/api/reports/users/2')).status, 403, 'not their report');
});

test('appraisal workflow with hidden manager ratings', async () => {
  const l = await login('learner@lms.local', 'learner123');
  const m = await login('manager@lms.local', 'manager123');
  const comps = (await call(l, 'GET', '/api/competencies')).data;
  const ratings = Object.fromEntries(comps.map(c => [c.id, 4]));
  const list = (await call(l, 'GET', '/api/appraisals')).data;
  const id = list[0].id;

  let r = await call(l, 'PUT', `/api/appraisals/${id}`, { self_ratings: ratings, self_comments: 'Good half', submit: true });
  assert.equal(r.data.status, 'manager_review');
  assert.equal((await call(l, 'PUT', `/api/appraisals/${id}`, { self_comments: 'edit' })).status, 400, 'locked after submit');

  r = await call(m, 'PUT', `/api/appraisals/${id}`, { manager_ratings: Object.fromEntries(comps.map(c => [c.id, 5])), manager_comments: 'Great' });
  const peek = (await call(l, 'GET', `/api/appraisals/${id}`)).data;
  assert.equal(peek.manager_ratings, null, 'employee cannot see draft manager ratings');

  r = await call(m, 'PUT', `/api/appraisals/${id}`, { complete: true, goals: 'Lead a project' });
  assert.equal(r.data.status, 'completed');
  assert.equal(r.data.overall_rating, 5);
  assert.equal(r.data.learning_snapshot.completed, 1);

  r = await call(l, 'PUT', `/api/appraisals/${id}`, { acknowledge: true });
  assert.equal(r.data.status, 'acknowledged');
});

test('video range requests are supported', async () => {
  const t = await login('instructor@lms.local', 'instructor123');
  const res = await fetch(base + '/api/uploads', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'X-Filename': 'clip.mp4' }, body: Buffer.alloc(1000, 1) });
  const { url } = await res.json();
  const part = await fetch(base + url, { headers: { Range: 'bytes=0-99' } });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 100);
  fs.rmSync(path.join(process.cwd(), url.slice(1)), { force: true });
  const bad = await fetch(base + '/api/uploads', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'X-Filename': 'x.exe' }, body: 'x' });
  assert.equal(bad.status, 400);
});
