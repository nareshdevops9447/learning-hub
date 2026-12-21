// Video completion integrity: LMS-20 (no per-request grace in the anti-skip cap) and
// LMS-16 (completion uses only the staff-set lessons.duration_sec; lesson write validation). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-video-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base, adminT, instrT, leo, lina;

async function call(token, method, url, body, raw) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined) });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;
const learner = async (email) => { const token = await login(email, 'learner123'); return { token, id: (await call(token, 'GET', '/api/me')).data.id }; };

before(async () => {
  await new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }));
  adminT = await login('admin@lms.local', 'admin123');
  instrT = await login('instructor@lms.local', 'instructor123');
  leo = await learner('learner@lms.local');
  lina = await learner('lina@lms.local');
});
after(() => server.close());

const MSG = 'Video lessons need a duration (duration_sec > 0)';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const FLOAT_EPS = 1e-9; // rounding of summed per-beat caps (seconds); far below 1 ms of playback

/**
 * A published, non-sequential course with one video lesson per entry in `durations` plus a text lesson, created by
 * staff through the API; both seeded learners are enrolled. A duration of 0 makes a legacy row: it is created with a
 * valid duration and then zeroed in the DB, because the API no longer accepts it.
 */
async function course(durations) {
  const c = (await call(adminT, 'POST', '/api/courses', { title: `Video ${Math.random()}`, published: true })).data.id;
  const mod = (await call(adminT, 'POST', `/api/courses/${c}/modules`, { title: 'M' })).data.id;
  const videos = [];
  for (const d of durations) {
    const r = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: 'V', type: 'video', video_url: '/v.mp4', duration_sec: d || 60 });
    assert.equal(r.status, 201);
    if (!d) db.prepare('UPDATE lessons SET duration_sec = 0 WHERE id = ?').run(r.data.id);
    videos.push(r.data.id);
  }
  const text = (await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: 'T', type: 'text', content: 'x' })).data.id;
  for (const u of [leo, lina]) assert.equal((await call(u.token, 'POST', `/api/courses/${c}/enroll`)).status, 200);
  return { c, mod, videos, text };
}
const open = async (u, lesson) => assert.equal((await call(u.token, 'GET', `/api/lessons/${lesson}`)).status, 200);
const beat = (u, lesson, body) => call(u.token, 'POST', `/api/lessons/${lesson}/progress`, body);
const lp = (u, lesson) => db.prepare('SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?').get(u.id, lesson);
/** Simulate real elapsed time by moving the server's watch clock back, as test/api.test.js does. */
const backdate = (u, lesson, sec) => db.prepare('UPDATE lesson_progress SET last_report_at = ? WHERE user_id = ? AND lesson_id = ?')
  .run(Date.now() - sec * 1000, u.id, lesson);
const lessonRow = (id) => db.prepare('SELECT * FROM lessons WHERE id = ?').get(id);
const enrollmentPct = (u, c) => db.prepare('SELECT progress FROM enrollments WHERE user_id = ? AND course_id = ?').get(u.id, c).progress;

// ---------------------------------------------------------------- LMS-20

test('LMS-20 AC1: 200 back-to-back heartbeats are credited at most 2.05 x real time + 0.1 and do not complete', async () => {
  const { videos: [v] } = await course([600]);
  const t0 = Date.now();
  await open(leo, v);
  let last;
  for (let i = 0; i < 200; i++) {
    last = await beat(leo, v, { position: 10 * (i + 1), watched_delta: 10 });
    assert.equal(last.status, 200);
  }
  const wall = (Date.now() - t0) / 1000;
  assert.ok(last.data.watched_seconds <= 2.05 * wall + 0.1, `credited ${last.data.watched_seconds}s in ${wall}s of real time`);
  assert.equal(last.data.completed, false);
  assert.equal(lp(leo, v).completed, 0);
});

test('LMS-20 AC2: whatever the beat frequency (bursts, concurrency, pauses), total credit never exceeds 2.05 x elapsed', async () => {
  const { videos: [v] } = await course([600]);
  const t0 = Date.now();
  await open(leo, v);
  const pattern = [[1, 0], [20, 0], [5, 50], [1, 200], [10, 0], [3, 120], [30, 0], [1, 300]]; // [concurrent beats, pause ms]
  for (const [n, pause] of pattern) {
    const rs = await Promise.all(Array.from({ length: n }, () => beat(leo, v, { position: 1, watched_delta: 7 })));
    assert.ok(rs.every(r => r.status === 200));
    const credited = lp(leo, v).watched_seconds;
    const wall = (Date.now() - t0) / 1000;
    assert.ok(credited <= 2.05 * wall + FLOAT_EPS, `credited ${credited}s after ${wall}s`);
    await sleep(pause);
  }
});

test('LMS-20 AC3: an honest client beating every 10 s is credited in full at 1x and 2x and completes at 90%', async () => {
  const { videos: [v1, v2] } = await course([100, 100]);
  for (const [v, perBeat, beatsToComplete] of [[v1, 10, 9], [v2, 20, 5]]) {
    await open(leo, v);
    for (let i = 1; i <= beatsToComplete; i++) {
      backdate(leo, v, 10);
      const r = await beat(leo, v, { position: perBeat * i, watched_delta: perBeat });
      assert.equal(r.status, 200);
      assert.equal(r.data.watched_seconds, Math.min(100, perBeat * i), `beat ${i} at ${perBeat / 10}x credited in full`);
      assert.equal(r.data.completed, i === beatsToComplete, `completes exactly when 90 s is credited (beat ${i})`);
      assert.equal(r.data.just_completed, i === beatsToComplete);
    }
  }
});

test('LMS-20 AC4: two concurrent heartbeats are together credited no more than one beat for the same elapsed time', async () => {
  const { videos: [v] } = await course([600]);
  await open(leo, v);
  backdate(leo, v, 10);
  // Measure elapsed on the server's own clock: from the backdated last_report_at to the one the later beat stored.
  // (A test-side Date.now() taken after backdate() can be 1 ms later than the stored value, which made this flaky.)
  const since = lp(leo, v).last_report_at;
  const rs = await Promise.all([beat(leo, v, { position: 30, watched_delta: 30 }), beat(leo, v, { position: 30, watched_delta: 30 })]);
  assert.ok(rs.every(r => r.status === 200));
  const after = lp(leo, v);
  const elapsed = (after.last_report_at - since) / 1000;
  const credited = after.watched_seconds;
  // FLOAT_EPS only absorbs floating-point rounding of a sum of two products against one product.
  assert.ok(credited <= 2.05 * elapsed + FLOAT_EPS, `two concurrent beats credited ${credited}s for ${elapsed}s (one beat may claim ${2.05 * elapsed}s)`);
  assert.ok(credited >= 20.5, 'the first beat still claims the full elapsed time');
});

test('LMS-20 AC5: a failed heartbeat (401, 400, 500) does not move last_report_at; the next good beat claims the time', async () => {
  const { c, videos: [v] } = await course([10]);
  await open(leo, v);
  backdate(leo, v, 60);
  const clock = lp(leo, v).last_report_at;

  assert.equal((await call('not-a-token', 'POST', `/api/lessons/${v}/progress`, { watched_delta: 9 })).status, 401);
  assert.equal((await call(leo.token, 'POST', `/api/lessons/${v}/progress`, null, '{bad json')).status, 400);
  assert.equal(lp(leo, v).last_report_at, clock);

  // A 500 while recording the completion (here the course recompute fails) rolls back the whole beat.
  db.exec(`CREATE TRIGGER fail_recompute BEFORE UPDATE ON enrollments WHEN NEW.user_id = ${leo.id} AND NEW.course_id = ${c}
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END`);
  try {
    assert.equal((await beat(leo, v, { position: 9, watched_delta: 9 })).status, 500);
  } finally { db.exec('DROP TRIGGER fail_recompute'); }
  const after500 = lp(leo, v);
  assert.equal(after500.last_report_at, clock, 'last_report_at unchanged after a 500');
  assert.equal(after500.watched_seconds, 0);
  assert.equal(after500.completed, 0);

  const ok = await beat(leo, v, { position: 9, watched_delta: 9 });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.watched_seconds, 9, 'the next successful beat is credited the time the failed ones could not use');
  assert.equal(ok.data.just_completed, true);
  assert.ok(ok.data.course_progress.progress > 0);
});

// ---------------------------------------------------------------- LMS-16: trusted duration

test('LMS-16 AC1: any client duration is ignored; response and lesson_progress use duration_sec; completes at exactly 90', async () => {
  const { videos: [v] } = await course([100]);
  await open(leo, v);
  const forged = [1, 0.5, '5', -1, 1e9, undefined];
  const deltas = [15, 15, 15, 15, 15, 14]; // 89 s in total
  for (const [i, duration] of forged.entries()) {
    backdate(leo, v, 60);
    const r = await beat(leo, v, { position: 50, watched_delta: deltas[i], ...(duration === undefined ? {} : { duration }) });
    assert.equal(r.status, 200);
    assert.equal(r.data.duration, 100, `client duration ${duration} ignored`);
    assert.equal(r.data.completed, false, `not complete at ${r.data.watched_seconds}s`);
    assert.equal(r.data.duration_required, false);
    assert.equal(lp(leo, v).duration, 100);
  }
  assert.equal(lp(leo, v).watched_seconds, 89);
  backdate(leo, v, 60);
  const done = await beat(leo, v, { position: 95, duration: 1, watched_delta: 1 });
  assert.equal(done.data.watched_seconds, 90);
  assert.equal(done.data.completed, true);
  assert.equal(done.data.just_completed, true);
  assert.equal(lp(leo, v).duration, 100);
  assert.equal(lessonRow(v).duration_sec, 100);
});

test('LMS-16 AC2: a heartbeat never writes lessons.duration_sec, so forged 1 or 1e9 cannot change another learner\'s outcome', async () => {
  const { videos: [set, zeroSmall, zeroHuge] } = await course([100, 0, 0]);
  for (const v of [set, zeroSmall, zeroHuge]) await open(leo, v);
  for (const duration of [1, 1e9]) {
    await beat(leo, set, { position: 1, duration, watched_delta: 1 });
    assert.equal(lessonRow(set).duration_sec, 100);
  }
  // forged small duration on a zero-duration lesson: nobody completes
  const a = await beat(leo, zeroSmall, { position: 1, duration: 1, watched_delta: 1 });
  assert.equal(a.data.completed, false);
  assert.equal(lessonRow(zeroSmall).duration_sec, 0);
  await open(lina, zeroSmall);
  backdate(lina, zeroSmall, 5);
  const b = await beat(lina, zeroSmall, { position: 1, watched_delta: 1 });
  assert.equal(b.data.completed, false, 'second learner not completed by the first learner\'s forged duration');
  assert.equal(b.data.duration, 0);
  // forged huge duration: nothing is poisoned, so once staff set a duration the second learner completes normally
  await beat(leo, zeroHuge, { position: 1, duration: 1e9, watched_delta: 1 });
  assert.equal(lessonRow(zeroHuge).duration_sec, 0);
  assert.equal((await call(adminT, 'PUT', `/api/lessons/${zeroHuge}`, { duration_sec: 20 })).status, 200);
  await open(lina, zeroHuge);
  backdate(lina, zeroHuge, 60);
  const c = await beat(lina, zeroHuge, { position: 20, watched_delta: 20 });
  assert.equal(c.data.duration, 20);
  assert.equal(c.data.just_completed, true);
  assert.equal(lessonRow(zeroHuge).duration_sec, 20);
});

test('LMS-16 AC3: on a duration_sec = 0 lesson the ADR reproduction is stored but cannot complete (duration_required)', async () => {
  const { c, videos: [v] } = await course([0]);
  await open(leo, v);
  backdate(leo, v, 2);
  const pctBefore = enrollmentPct(leo, c);
  const r = await beat(leo, v, { position: 30, duration: 1, watched_delta: 1 });
  assert.equal(r.status, 200);
  assert.equal(r.data.completed, false);
  assert.equal(r.data.just_completed, false);
  assert.equal(r.data.duration_required, true);
  assert.equal(r.data.course_progress, null);
  const row = lp(leo, v);
  assert.equal(row.last_position, 30);
  assert.equal(row.watched_seconds, 1, 'capped watch time is kept');
  assert.equal(row.completed, 0);
  assert.equal(enrollmentPct(leo, c), pctBefore, 'course progress unchanged');
  assert.equal(lessonRow(v).duration_sec, 0);
});

test('LMS-16 AC4: once staff set duration_sec, time already credited counts on the next beat (54 of 60 completes, 53 does not)', async () => {
  const { videos: [v] } = await course([0]);
  for (const [u, credit] of [[leo, 54], [lina, 53]]) {
    await open(u, v);
    backdate(u, v, 60);
    const r = await beat(u, v, { position: credit, watched_delta: credit });
    assert.equal(r.data.watched_seconds, credit);
    assert.equal(r.data.completed, false);
  }
  assert.equal((await call(instrT, 'PUT', `/api/lessons/${v}`, { duration_sec: 60 })).status, 200);
  const leoBeat = await beat(leo, v, { position: 54, watched_delta: 0 });
  assert.equal(leoBeat.data.just_completed, true);
  assert.equal(leoBeat.data.duration_required, false);
  const linaBeat = await beat(lina, v, { position: 53, watched_delta: 0 });
  assert.equal(linaBeat.data.completed, false);
});

// ---------------------------------------------------------------- LMS-16: write validation

const BAD_VIDEO = [['missing', undefined], ['0', 0], ['negative', -5], ['12.5', 12.5], ['"60"', '60'], ['null', null], ['86401', 86401]];
const lessonCount = (mod) => db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE module_id = ?').get(mod).n;

test('LMS-16 AC5: create refuses a video without a valid duration_sec; integers 1..86400 are accepted', async () => {
  const { mod } = await course([]);
  const before = lessonCount(mod);
  for (const [label, d] of BAD_VIDEO) {
    for (const type of ['video', undefined]) { // type defaults to video
      const body = { title: `bad ${label}`, video_url: '/v.mp4', ...(type ? { type } : {}), ...(d === undefined ? {} : { duration_sec: d }) };
      const r = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, body);
      assert.equal(r.status, 400, `duration_sec ${label}`);
      assert.equal(r.data.error, MSG);
    }
  }
  assert.equal(lessonCount(mod), before, 'nothing saved');
  for (const d of [1, 86400]) {
    const r = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: `ok ${d}`, type: 'video', duration_sec: d });
    assert.equal(r.status, 201);
    assert.equal(r.data.duration_sec, d);
  }
});

test('LMS-16 AC5: update validates the resulting row, including a title-only edit of a legacy zero-duration video', async () => {
  const { videos: [v, legacy], text } = await course([100, 0]);
  for (const [label, d] of BAD_VIDEO.filter(([l]) => l !== 'missing')) {
    const r = await call(adminT, 'PUT', `/api/lessons/${v}`, { title: 'changed', duration_sec: d });
    assert.equal(r.status, 400, `duration_sec ${label}`);
    assert.equal(r.data.error, MSG);
  }
  assert.deepEqual([lessonRow(v).title, lessonRow(v).duration_sec], ['V', 100], 'nothing saved');
  assert.equal((await call(adminT, 'PUT', `/api/lessons/${v}`, { title: 'Renamed' })).status, 200, 'title-only edit keeps a valid duration');

  const r = await call(adminT, 'PUT', `/api/lessons/${legacy}`, { title: 'Renamed legacy' });
  assert.equal(r.status, 400);
  assert.equal(r.data.error, MSG);
  assert.equal(lessonRow(legacy).title, 'V');
  const fixed = await call(adminT, 'PUT', `/api/lessons/${legacy}`, { title: 'Renamed legacy', duration_sec: 86400 });
  assert.equal(fixed.status, 200);
  assert.deepEqual([fixed.data.title, fixed.data.duration_sec], ['Renamed legacy', 86400]);

  const toVideo = await call(adminT, 'PUT', `/api/lessons/${text}`, { type: 'video', video_url: '/v.mp4' });
  assert.equal(toVideo.status, 400, 'changing a text lesson to video needs a duration');
  assert.equal(lessonRow(text).type, 'text');
});

test('LMS-16 AC6: non-video lessons accept an omitted or 0 duration_sec; any value sent must be a non-negative integer', async () => {
  const { mod } = await course([]);
  for (const [type, d] of [['text', undefined], ['text', 0], ['pdf', 0], ['text', 90000]]) {
    const r = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: 'ok', type, ...(d === undefined ? {} : { duration_sec: d }) });
    assert.equal(r.status, 201, `${type} ${d}`);
    assert.equal(r.data.duration_sec, d ?? 0);
  }
  const before = lessonCount(mod);
  for (const d of [-1, 1.5, '5', null]) {
    const r = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: 'bad', type: 'text', duration_sec: d });
    assert.equal(r.status, 400, `text duration_sec ${JSON.stringify(d)}`);
    assert.equal(r.data.error, MSG);
  }
  assert.equal(lessonCount(mod), before);
  const id = (await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: 'pdf', type: 'pdf' })).data.id;
  assert.equal((await call(adminT, 'PUT', `/api/lessons/${id}`, { title: 'renamed' })).status, 200);
  assert.equal((await call(adminT, 'PUT', `/api/lessons/${id}`, { duration_sec: -1 })).status, 400);
  assert.equal(lessonRow(id).title, 'renamed');
});

test('T19 n3: an unknown lesson type returns 400 on create and update, and nothing is saved', async () => {
  const { mod, videos: [v] } = await course([100]);
  const before = lessonCount(mod);
  for (const type of ['bogus', 'VIDEO', 42]) {
    const c = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: 'x', type, duration_sec: 10 });
    assert.deepEqual([c.status, c.data.error], [400, 'Lesson type must be video, text or pdf'], `create ${type}`);
    const u = await call(adminT, 'PUT', `/api/lessons/${v}`, { type, title: 'changed' });
    assert.deepEqual([u.status, u.data.error], [400, 'Lesson type must be video, text or pdf'], `update ${type}`);
  }
  assert.equal(lessonCount(mod), before);
  assert.deepEqual([lessonRow(v).type, lessonRow(v).title], ['video', 'V']);
});

test('LMS-16 AC7: learners get 403 on lesson create and update', async () => {
  const { mod, videos: [v] } = await course([100]);
  assert.equal((await call(leo.token, 'POST', `/api/modules/${mod}/lessons`, { title: 'x', type: 'video', duration_sec: 10 })).status, 403);
  assert.equal((await call(leo.token, 'PUT', `/api/lessons/${v}`, { duration_sec: 1 })).status, 403);
  assert.equal(lessonRow(v).duration_sec, 100);
});
