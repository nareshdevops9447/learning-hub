// LMS-3 tests: unit tests for server/notifications.js, then HTTP tests for GET /api/notifications (computed notifications, ADR-0002). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LMS_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-notif-')), 'test.db');
const { db } = await import('../server/db.js');
const { server } = await import('../server/server.js');
const { getNotifications, computeNotifications } = await import('../server/notifications.js');

// Dates relative to the DB's UTC "today", so the tests cannot flake around local midnight.
const day = n => db.prepare('SELECT date(\'now\', ?) AS d').get(`${n} days`).d;

let seq = 0;
function makeUser({ role = 'learner', manager_id = null, active = 1, name } = {}) {
  seq++;
  const r = db.prepare(`INSERT INTO users (name, email, password_hash, role, manager_id, active) VALUES (?,?,?,?,?,?)`)
    .run(name || `User ${seq}`, `notif${seq}@test.local`, 'x', role, manager_id, active);
  return { id: Number(r.lastInsertRowid), role, name: name || `User ${seq}` };
}
function makeCourse(title, published = 1) {
  return Number(db.prepare('INSERT INTO courses (title, published) VALUES (?,?)').run(title, published).lastInsertRowid);
}
function enroll(user, courseId, due_date, completed_at = null) {
  db.prepare('INSERT INTO enrollments (user_id, course_id, due_date, completed_at) VALUES (?,?,?,?)')
    .run(user.id, courseId, due_date, completed_at);
}
const complete = (user, courseId) =>
  db.prepare(`UPDATE enrollments SET progress = 100, completed_at = datetime('now') WHERE user_id = ? AND course_id = ?`)
    .run(user.id, courseId);

test('AC1: due today, tomorrow and in 3 days give due_soon items with the contract shape', () => {
  const u = makeUser();
  const c0 = makeCourse('Due today'), c1 = makeCourse('Due tomorrow'), c3 = makeCourse('Due in 3');
  enroll(u, c0, day(0)); enroll(u, c1, day(1)); enroll(u, c3, day(3));
  const r = getNotifications(u);
  assert.deepEqual(r, { count: 3, items: [
    { type: 'due_soon', course_id: c0, course_title: 'Due today', due_date: day(0) },
    { type: 'due_soon', course_id: c1, course_title: 'Due tomorrow', due_date: day(1) },
    { type: 'due_soon', course_id: c3, course_title: 'Due in 3', due_date: day(3) },
  ] });
});

test('AC2: due before today is overdue; due today is due_soon, not overdue', () => {
  const u = makeUser();
  const late = makeCourse('Late'), today = makeCourse('Today');
  enroll(u, late, day(-1)); enroll(u, today, day(0));
  const { items } = getNotifications(u);
  assert.deepEqual(items.map(i => [i.course_id, i.type]), [[late, 'overdue'], [today, 'due_soon']]);
  assert.deepEqual(items[0], { type: 'overdue', course_id: late, course_title: 'Late', due_date: day(-1) });
});

test('AC3: completed, no due date, empty, unparseable, or due in 4+ days give nothing', () => {
  const u = makeUser();
  enroll(u, makeCourse('Done late'), day(-2), new Date().toISOString());
  enroll(u, makeCourse('Done soon'), day(1), new Date().toISOString());
  enroll(u, makeCourse('No date'), null);
  enroll(u, makeCourse('Empty date'), '');
  enroll(u, makeCourse('Garbage date'), 'next week');
  enroll(u, makeCourse('In 4 days'), day(4));
  enroll(u, makeCourse('In 30 days'), day(30));
  assert.deepEqual(getNotifications(u), { count: 0, items: [] });
});

test('unpublished courses are excluded for learner and team items', () => {
  const mgr = makeUser({ role: 'manager' });
  const rep = makeUser({ manager_id: mgr.id });
  const draft = makeCourse('Draft', 0);
  enroll(rep, draft, day(-1)); enroll(mgr, draft, day(1));
  assert.equal(getNotifications(rep).count, 0);
  assert.equal(getNotifications(mgr).count, 0);
});

test('AC4: a manager sees team_overdue only for active direct reports, plus own items', () => {
  const mgr = makeUser({ role: 'manager', name: 'Manager M' });
  const other = makeUser({ role: 'manager', name: 'Other M' });
  const rep = makeUser({ manager_id: mgr.id, name: 'Report R' });
  const inactive = makeUser({ manager_id: mgr.id, active: 0, name: 'Gone G' });
  const notMine = makeUser({ manager_id: other.id, name: 'Not Mine' });
  const skip = makeUser({ manager_id: rep.id, name: 'Skip Level' });
  const c = makeCourse('Compliance'), soon = makeCourse('Soon'), own = makeCourse('Own');
  enroll(rep, c, day(-2));
  enroll(rep, soon, day(1));          // due_soon for the report: not a team item
  enroll(inactive, c, day(-2));
  enroll(notMine, c, day(-2));
  enroll(skip, c, day(-2));           // skip-level report: not a direct report
  enroll(mgr, own, day(2));

  assert.deepEqual(getNotifications(mgr), { count: 2, items: [
    { type: 'team_overdue', user_id: rep.id, user_name: 'Report R', course_id: c, course_title: 'Compliance', due_date: day(-2) },
    { type: 'due_soon', course_id: own, course_title: 'Own', due_date: day(2) },
  ] });
  // the report gets only their own items, never team items
  assert.deepEqual(getNotifications(rep).items.map(i => i.type), ['overdue', 'due_soon']);
  // the other manager sees only their own direct report
  assert.deepEqual(getNotifications(other).items.map(i => [i.type, i.user_id]), [['team_overdue', notMine.id]]);
});

test('admins and instructors get only their own items, even with direct reports', () => {
  for (const role of ['admin', 'instructor']) {
    const boss = makeUser({ role });
    const rep = makeUser({ manager_id: boss.id });
    const c = makeCourse(`${role} course`);
    enroll(rep, c, day(-1)); enroll(boss, c, day(-1));
    assert.deepEqual(getNotifications(boss).items.map(i => i.type), ['overdue'], role);
  }
});

test('AC5: count equals items.length; sorted by due_date with type, title, name tiebreak', () => {
  const mgr = makeUser({ role: 'manager' });
  const zed = makeUser({ manager_id: mgr.id, name: 'Zed' });
  const amy = makeUser({ manager_id: mgr.id, name: 'Amy' });
  const b = makeCourse('B course'), a = makeCourse('A course'), x = makeCourse('X course');
  enroll(mgr, x, day(3));
  enroll(zed, b, day(-1)); enroll(amy, b, day(-1));
  enroll(zed, a, day(-1));
  enroll(mgr, b, day(-1));
  enroll(amy, x, day(-5));
  const r = getNotifications(mgr);
  assert.equal(r.count, r.items.length);
  assert.deepEqual(r.items.map(i => [i.due_date, i.type, i.course_title, i.user_name]), [
    [day(-5), 'team_overdue', 'X course', 'Amy'],
    [day(-1), 'overdue', 'B course', undefined],
    [day(-1), 'team_overdue', 'A course', 'Zed'],
    [day(-1), 'team_overdue', 'B course', 'Amy'],
    [day(-1), 'team_overdue', 'B course', 'Zed'],
    [day(3), 'due_soon', 'X course', undefined],
  ]);
});

test('AC6: completing the course removes the learner item and the manager team item', () => {
  const mgr = makeUser({ role: 'manager' });
  const rep = makeUser({ manager_id: mgr.id });
  const late = makeCourse('Late one'), soon = makeCourse('Soon one');
  enroll(rep, late, day(-1)); enroll(rep, soon, day(2));
  assert.equal(getNotifications(rep).count, 2);
  assert.equal(getNotifications(mgr).count, 1);
  complete(rep, late); complete(rep, soon);
  assert.deepEqual(getNotifications(rep), { count: 0, items: [] });
  assert.deepEqual(getNotifications(mgr), { count: 0, items: [] });
});

test('deactivating a report or changing their manager is reflected immediately', () => {
  const mgr = makeUser({ role: 'manager' }), mgr2 = makeUser({ role: 'manager' });
  const rep = makeUser({ manager_id: mgr.id });
  enroll(rep, makeCourse('Moving'), day(-1));
  assert.equal(getNotifications(mgr).count, 1);
  db.prepare('UPDATE users SET manager_id = ? WHERE id = ?').run(mgr2.id, rep.id);
  assert.equal(getNotifications(mgr).count, 0);
  assert.equal(getNotifications(mgr2).count, 1);
  db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(rep.id);
  assert.equal(getNotifications(mgr2).count, 0);
});

test('computeNotifications(database, user) matches getNotifications(user) on the app DB', () => {
  const u = makeUser();
  enroll(u, makeCourse('Same'), day(0));
  assert.deepEqual(computeNotifications(db, u), getNotifications(u));
});

// ======================================================================
// HTTP: GET /api/notifications (T6). Same process and temp DB as the unit tests above.
// ======================================================================
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => {
  const r = await call(null, 'POST', '/api/auth/login', { email, password });
  assert.equal(r.status, 200, `login ${email}`);
  return r.data.token;
};
let adminT;
async function apiUser(extra = {}) {
  adminT ??= await login('admin@lms.local', 'admin123');
  const email = `http${++seq}@test.local`;
  const r = await call(adminT, 'POST', '/api/users', { name: `Http ${seq}`, email, password: 'secret1', ...extra });
  assert.equal(r.status, 201);
  return { id: r.data.id, name: r.data.name, token: await login(email, 'secret1') };
}
async function apiCourse(title) {
  const r = await call(adminT, 'POST', '/api/courses', { title, published: true });
  assert.equal(r.status, 201);
  return r.data.id;
}
const assign = async (users, course_id, due_date) =>
  assert.equal((await call(adminT, 'POST', '/api/enrollments', { user_ids: users.map(u => u.id), course_id, due_date })).status, 200);
const notifs = (u) => call(u.token, 'GET', '/api/notifications');

test('HTTP AC5: GET /api/notifications without a valid session is 401', async () => {
  for (const headers of [{}, { Authorization: 'Bearer nope' }]) {
    const res = await fetch(base + '/api/notifications', { headers });
    assert.equal(res.status, 401);
    assert.ok((await res.json()).error);
  }
});

test('HTTP AC1/AC2/AC5: {count, items} shape for a learner, sorted, own items only', async () => {
  const u = await apiUser();
  const other = await apiUser();
  const late = await apiCourse('HTTP late'), soon = await apiCourse('HTTP soon'), far = await apiCourse('HTTP far');
  await assign([u], soon, day(1));
  await assign([u], late, day(-1));
  await assign([u], far, day(4));
  await assign([other], late, day(-3));
  const r = await notifs(u);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { count: 2, items: [
    { type: 'overdue', course_id: late, course_title: 'HTTP late', due_date: day(-1) },
    { type: 'due_soon', course_id: soon, course_title: 'HTTP soon', due_date: day(1) },
  ] });
});

test('HTTP AC4: a manager gets team_overdue for direct reports; a learner never does', async () => {
  const mgr = await apiUser({ role: 'manager' });
  const rep = await apiUser({ manager_id: mgr.id });
  const stranger = await apiUser();
  const c = await apiCourse('HTTP team');
  await assign([rep, stranger], c, day(-2));
  const m = await notifs(mgr);
  assert.equal(m.status, 200);
  assert.deepEqual(m.data, { count: 1, items: [
    { type: 'team_overdue', user_id: rep.id, user_name: rep.name, course_id: c, course_title: 'HTTP team', due_date: day(-2) },
  ] });
  const l = await notifs(rep);
  assert.deepEqual(l.data.items.map(i => i.type), ['overdue']);
  assert.ok(l.data.items.every(i => !('user_id' in i)), 'learner items carry no user fields');
});

test('HTTP AC6: completing the course via the API (lesson + quiz) clears learner and manager items', async () => {
  const mgr = await apiUser({ role: 'manager' });
  const rep = await apiUser({ manager_id: mgr.id });
  const c = await apiCourse('HTTP complete me');
  const mod = (await call(adminT, 'POST', `/api/courses/${c}/modules`, { title: 'M1' })).data.id;
  const lesson = (await call(adminT, 'POST', `/api/modules/${mod}/lessons`, { title: 'Read', type: 'text', content: 'Hi' })).data.id;
  const quiz = (await call(adminT, 'POST', `/api/modules/${mod}/quizzes`, { title: 'Q', pass_mark: 100 })).data.id;
  const q = await call(adminT, 'POST', `/api/quizzes/${quiz}/questions`, { text: '1+1?', options: ['1', '2'], correct: [1] });
  assert.equal(q.status, 201);
  await assign([rep], c, day(-1));

  assert.deepEqual((await notifs(rep)).data.items.map(i => [i.type, i.course_id]), [['overdue', c]]);
  assert.deepEqual((await notifs(mgr)).data.items.map(i => [i.type, i.user_id, i.course_id]), [['team_overdue', rep.id, c]]);

  const done = await call(rep.token, 'POST', `/api/lessons/${lesson}/complete`);
  assert.equal(done.status, 200);
  assert.equal(done.data.course_progress.progress, 50);
  assert.equal((await notifs(rep)).data.count, 1, 'still overdue at 50%');
  assert.equal((await notifs(mgr)).data.count, 1);

  const start = await call(rep.token, 'POST', `/api/quizzes/${quiz}/start`);
  assert.equal(start.status, 200);
  const sub = await call(rep.token, 'POST', `/api/attempts/${start.data.attempt_id}/submit`, { answers: { [q.data.id]: [1] } });
  assert.equal(sub.status, 200);
  assert.equal(sub.data.passed, true);
  assert.equal(sub.data.course_progress.progress, 100);

  assert.deepEqual((await notifs(rep)).data, { count: 0, items: [] });
  assert.deepEqual((await notifs(mgr)).data, { count: 0, items: [] });
});
