// LMS-5a: learning paths (build, assign, progress, permissions). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LMS_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-paths-')), 'test.db');
const { server } = await import('../server/server.js');
const { db, tx } = await import('../server/db.js');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;
const enrollment = (uid, cid) => db.prepare('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?').get(uid, cid);
const DUE_MSG = 'Due date must be a valid date (YYYY-MM-DD)';

let seq = 0, ctx;
async function setup() {
  if (ctx) return ctx;
  const adminT = await login('admin@lms.local', 'admin123');
  const mk = async (body) => {
    const r = await call(adminT, 'POST', '/api/users', { name: `P${++seq}`, email: `p${seq}@paths.test`, password: 'secret1', ...body });
    assert.equal(r.status, 201);
    return r.data;
  };
  const mgr = await mk({ role: 'manager' });
  const mgr2 = await mk({ role: 'manager' });
  const instr = await mk({ role: 'instructor' });
  const lrn = await mk({ manager_id: mgr.id });
  ctx = { adminT, mk, mgr, mgr2, lrn,
    T: { admin: adminT, instructor: await login(instr.email, 'secret1'), manager: await login(mgr.email, 'secret1'),
      manager2: await login(mgr2.email, 'secret1'), learner: await login(lrn.email, 'secret1') } };
  return ctx;
}
const course = async (published = true) => (await call((await setup()).adminT, 'POST', '/api/courses', { title: `C${++seq}`, published })).data;
const team = async () => (await setup()).mk({ manager_id: ctx.mgr.id });
const mkPath = async (ids, title = `Path ${++seq}`) => {
  const r = await call((await setup()).adminT, 'POST', '/api/paths', { title, course_ids: ids });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data;
};
const rows = (t, where, ...a) => db.prepare(`SELECT * FROM ${t} WHERE ${where}`).all(...a);
const pathCount = () => db.prepare('SELECT COUNT(*) AS n FROM paths').get().n;

// ---------- T17: schema and tx ----------
test('T17: the four path tables exist', async () => {
  await setup();
  for (const t of ['paths', 'path_courses', 'path_assignments', 'path_certificates']) {
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(t), t);
  }
});

test('T17: tx is re-entrant (inner joins the outer, inner throw rolls the outer back, commit once)', async () => {
  await setup();
  const n = () => db.prepare("SELECT COUNT(*) AS n FROM paths WHERE title LIKE 'tx-%'").get().n;
  const ins = (t) => db.prepare('INSERT INTO paths (title) VALUES (?)').run(t);
  tx(() => { ins('tx-a'); tx(() => ins('tx-b')); });
  assert.equal(n(), 2);
  assert.throws(() => tx(() => { ins('tx-c'); tx(() => { ins('tx-d'); throw new Error('boom'); }); }), /boom/);
  assert.equal(n(), 2, 'both inserts rolled back');
  assert.equal(db.isTransaction, false);
});

// ---------- AC1: create ----------
test('AC1: admin and instructor create a path; courses come back in the given order', async () => {
  const { T } = await setup();
  const [a, b, c] = [await course(), await course(), await course()];
  for (const role of ['admin', 'instructor']) {
    const r = await call(T[role], 'POST', '/api/paths', { title: ' New hire onboarding ', description: 'd', course_ids: [c.id, a.id, b.id] });
    assert.equal(r.status, 201);
    assert.equal(r.data.title, 'New hire onboarding');
    assert.deepEqual(r.data.courses.map(x => [x.id, x.position]), [[c.id, 1], [a.id, 2], [b.id, 3]]);
    assert.equal(r.data.course_count, 3);
  }
});

test('AC1: learner and manager get 403 on every builder route; anonymous gets 401', async () => {
  const { T } = await setup();
  const c = await course(); const p = await mkPath([c.id]);
  for (const role of ['learner', 'manager']) {
    assert.equal((await call(T[role], 'POST', '/api/paths', { title: 'x', course_ids: [c.id] })).status, 403, role);
    assert.equal((await call(T[role], 'PUT', `/api/paths/${p.id}`, { title: 'x' })).status, 403, role);
    assert.equal((await call(T[role], 'DELETE', `/api/paths/${p.id}`)).status, 403, role);
  }
  assert.equal((await call(T.learner, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [ctx.lrn.id] })).status, 403);
  assert.equal((await call(T.learner, 'GET', `/api/paths/${p.id}/assignments`)).status, 403);
  assert.equal((await call(null, 'GET', '/api/paths')).status, 401);
  assert.ok(db.prepare('SELECT 1 FROM paths WHERE id = ?').get(p.id), 'not deleted');
});

test('AC1: every invalid body is a 400 with its message and saves nothing', async () => {
  const { T } = await setup();
  const pub = await course(), draft = await course(false);
  const long = (n) => 'x'.repeat(n);
  const bad = [
    [{ course_ids: [pub.id] }, 'Path title is required'],
    [{ title: '   ', course_ids: [pub.id] }, 'Path title is required'],
    [{ title: 5, course_ids: [pub.id] }, 'Path title is required'],
    [{ title: long(121), course_ids: [pub.id] }, 'Path title must be 120 characters or fewer'],
    [{ title: 't', description: 5, course_ids: [pub.id] }, 'Description must be text'],
    [{ title: 't', description: long(2001), course_ids: [pub.id] }, 'Description must be 2000 characters or fewer'],
    [{ title: 't' }, 'Add at least one course to the path'],
    [{ title: 't', course_ids: [] }, 'Add at least one course to the path'],
    [{ title: 't', course_ids: 'x' }, 'Add at least one course to the path'],
    [{ title: 't', course_ids: [1.5] }, 'course_ids must be an array of course ids'],
    [{ title: 't', course_ids: ['1'] }, 'course_ids must be an array of course ids'],
    [{ title: 't', course_ids: [0] }, 'course_ids must be an array of course ids'],
    [{ title: 't', course_ids: Array.from({ length: 51 }, (_, i) => i + 1) }, 'A path can have at most 50 courses'],
    [{ title: 't', course_ids: [pub.id, pub.id] }, 'A course can appear only once in a path'],
    [{ title: 't', course_ids: [pub.id, 999998, 999999] }, 'Unknown course id: 999998, 999999'],
    [{ title: 't', course_ids: [pub.id, draft.id] }, `Only published courses can be added: ${draft.id}`],
  ];
  const before = pathCount();
  for (const [body, msg] of bad) {
    const r = await call(T.admin, 'POST', '/api/paths', body);
    assert.equal(r.status, 400, msg);
    assert.equal(r.data.error, msg);
  }
  assert.equal(pathCount(), before);
});

test('AC1: a title of exactly 120 characters is accepted', async () => {
  const { T } = await setup();
  const c = await course();
  assert.equal((await call(T.admin, 'POST', '/api/paths', { title: 'y'.repeat(120), course_ids: [c.id] })).status, 201);
});

// ---------- AC2: edit and delete ----------
test('AC2: PUT updates title and order, keeps enrolments, and 404s on an unknown path', async () => {
  const { T, lrn } = await setup();
  const [a, b, c] = [await course(), await course(), await course()];
  const p = await mkPath([a.id, b.id, c.id]);
  assert.equal((await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [lrn.id] })).status, 200);
  const r = await call(T.instructor, 'PUT', `/api/paths/${p.id}`, { title: 'Renamed', course_ids: [c.id, a.id] });
  assert.equal(r.status, 200);
  assert.equal(r.data.title, 'Renamed');
  assert.deepEqual(r.data.courses.map(x => x.id), [c.id, a.id]);
  assert.ok(enrollment(lrn.id, b.id), 'removing a course keeps the enrolment');
  assert.equal(rows('path_courses', 'path_id = ?', p.id).length, 2);
  assert.equal((await call(T.admin, 'PUT', '/api/paths/999999', { title: 'x' })).status, 404);
  assert.equal((await call(T.admin, 'PUT', '/api/paths/abc', { title: 'x' })).data.error, 'Path not found');
});

test('AC2: PUT validates like POST, saves nothing on 400, and lets an already-added draft course stay', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const p = await mkPath([a.id, b.id], 'Keep me');
  assert.equal((await call(T.admin, 'PUT', `/api/paths/${p.id}`, { title: 'New', course_ids: [] })).data.error, 'Add at least one course to the path');
  assert.equal((await call(T.admin, 'PUT', `/api/paths/${p.id}`, { title: '' })).data.error, 'Path title is required');
  assert.equal(db.prepare('SELECT title FROM paths WHERE id = ?').get(p.id).title, 'Keep me');
  assert.equal(rows('path_courses', 'path_id = ?', p.id).length, 2);
  await call(T.admin, 'PUT', `/api/courses/${a.id}`, { published: false });
  const d = await course(false);
  assert.equal((await call(T.admin, 'PUT', `/api/paths/${p.id}`, { course_ids: [b.id, a.id, d.id] })).data.error, `Only published courses can be added: ${d.id}`);
  const ok = await call(T.admin, 'PUT', `/api/paths/${p.id}`, { course_ids: [b.id, a.id] });
  assert.equal(ok.status, 200, 'a draft that is already in the path may stay');
  assert.equal(ok.data.title, 'Keep me', 'partial PUT keeps the title');
});

test('AC2: DELETE removes the path and its assignments but never enrolments; unknown id is 404', async () => {
  const { T, lrn } = await setup();
  const c = await course(); const p = await mkPath([c.id]);
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [lrn.id] });
  assert.equal((await call(T.instructor, 'DELETE', `/api/paths/${p.id}`)).status, 200);
  assert.equal(rows('paths', 'id = ?', p.id).length, 0);
  assert.equal(rows('path_courses', 'path_id = ?', p.id).length, 0);
  assert.equal(rows('path_assignments', 'path_id = ?', p.id).length, 0);
  assert.ok(enrollment(lrn.id, c.id));
  assert.equal((await call(T.admin, 'DELETE', `/api/paths/${p.id}`)).status, 404);
});

test('deleting a course drops it from every path', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const p = await mkPath([a.id, b.id]);
  assert.equal((await call(T.admin, 'DELETE', `/api/courses/${a.id}`)).status, 200);
  assert.deepEqual(rows('path_courses', 'path_id = ?', p.id).map(r => r.course_id), [b.id]);
});

// ---------- AC3: assign ----------
test('AC3: assign enrols each user in every published course, records the assignment, one transaction', async () => {
  const { T } = await setup();
  const [a, b, c] = [await course(), await course(), await course(false)];
  const p = await mkPath([a.id, b.id]);
  await call(T.admin, 'PUT', `/api/courses/${b.id}`, { published: true });
  const [u1, u2] = [await team(), await team()];
  const r = await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u1.id, u2.id] });
  assert.deepEqual(r.data, { ok: true, assigned: 2, enrolled: 4 });
  for (const u of [u1, u2]) {
    assert.ok(enrollment(u.id, a.id)); assert.ok(enrollment(u.id, b.id));
    assert.equal(rows('path_assignments', 'path_id = ? AND user_id = ?', p.id, u.id).length, 1);
  }
  assert.equal(enrollment(u1.id, c.id), undefined);
});

test('AC3: a course the user is already in keeps its progress', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const u = await team();
  await call(T.admin, 'POST', '/api/enrollments', { user_ids: [u.id], course_id: a.id });
  db.prepare('UPDATE enrollments SET progress = 40 WHERE user_id = ? AND course_id = ?').run(u.id, a.id);
  const p = await mkPath([a.id, b.id]);
  const r = await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  assert.equal(r.data.enrolled, 1);
  assert.equal(enrollment(u.id, a.id).progress, 40);
});

test('AC3: a manager assigns only their own team (403, nothing written for anyone); admin and instructor may assign anyone', async () => {
  const { T } = await setup();
  const c = await course(); const p = await mkPath([c.id]);
  const mine = await team();
  const other = await ctx.mk({ manager_id: ctx.mgr2.id });
  const r = await call(T.manager, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [mine.id, other.id] });
  assert.equal(r.status, 403);
  assert.equal(r.data.error, 'You can only assign your own team');
  assert.equal(enrollment(mine.id, c.id), undefined);
  assert.equal(rows('path_assignments', 'path_id = ?', p.id).length, 0);
  assert.equal((await call(T.manager, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [mine.id] })).status, 200);
  assert.equal((await call(T.instructor, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [other.id] })).status, 200);
});

test('AC3: assign errors, in order: 404 path, due date, user_ids shape, unknown user, no published courses', async () => {
  const { T } = await setup();
  const c = await course(); const p = await mkPath([c.id]);
  const u = await team();
  assert.equal((await call(T.admin, 'POST', '/api/paths/999999/assign', { user_ids: [u.id], due_date: 'soon' })).status, 404);
  assert.equal((await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: 'x', due_date: 'soon' })).data.error, DUE_MSG);
  assert.equal((await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [] })).data.error, 'user_ids must be a non-empty array of user ids');
  assert.equal((await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id, 999999] })).data.error, 'Unknown user id: 999999');
  await call(T.admin, 'PUT', `/api/courses/${c.id}`, { published: false });
  const r = await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  assert.equal(r.status, 400);
  assert.equal(r.data.error, 'This path has no published courses');
  assert.equal(rows('path_assignments', 'path_id = ?', p.id).length, 0);
});

// ---------- A6 due dates ----------
test('A6 (a): without due_date an existing enrolment keeps its due date and a new one gets none', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const u = await team();
  await call(T.admin, 'POST', '/api/enrollments', { user_ids: [u.id], course_id: a.id, due_date: '2026-06-30' });
  const p = await mkPath([a.id, b.id]);
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  assert.equal(enrollment(u.id, a.id).due_date, '2026-06-30');
  assert.equal(enrollment(u.id, b.id).due_date, null);
  assert.equal(rows('path_assignments', 'path_id = ?', p.id)[0].due_date, null);
});

test('A6 (b): with due_date X every path enrolment and the assignment get X; re-assign keeps X, a new date Y replaces it', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const u = await team();
  await call(T.admin, 'POST', '/api/enrollments', { user_ids: [u.id], course_id: a.id, due_date: '2026-01-01' });
  const p = await mkPath([a.id, b.id]);
  const asg = () => rows('path_assignments', 'path_id = ? AND user_id = ?', p.id, u.id);
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id], due_date: '2027-03-01' });
  assert.deepEqual([enrollment(u.id, a.id).due_date, enrollment(u.id, b.id).due_date, asg()[0].due_date], ['2027-03-01', '2027-03-01', '2027-03-01']);
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  assert.deepEqual([enrollment(u.id, a.id).due_date, enrollment(u.id, b.id).due_date, asg()[0].due_date], ['2027-03-01', '2027-03-01', '2027-03-01']);
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id], due_date: '2028-04-02' });
  assert.deepEqual([enrollment(u.id, a.id).due_date, enrollment(u.id, b.id).due_date, asg()[0].due_date], ['2028-04-02', '2028-04-02', '2028-04-02']);
});

test('A6: an invalid due date is the LMS-11 400 and nothing is written', async () => {
  const { T } = await setup();
  const c = await course(); const p = await mkPath([c.id]); const u = await team();
  for (const bad of ['2026-02-30', '2026/12/01', 20261201, true, ['2026-12-01']]) {
    const r = await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id], due_date: bad });
    assert.equal(r.status, 400); assert.equal(r.data.error, DUE_MSG);
  }
  assert.equal(enrollment(u.id, c.id), undefined);
  assert.equal(rows('path_assignments', 'path_id = ?', p.id).length, 0);
});

// ---------- AC4, AC5: visibility and progress ----------
test('AC4/AC5: progress is the rounded average over published courses; unpublished are left out', async () => {
  const { T } = await setup();
  const [a, b, c] = [await course(), await course(), await course()];
  const u = await team(); const ut = await login(u.email, 'secret1');
  const p = await mkPath([a.id, b.id, c.id]);
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  const set = (cid, pr, done) => db.prepare('UPDATE enrollments SET progress = ?, completed_at = ? WHERE user_id = ? AND course_id = ?').run(pr, done ? '2026-01-01T00:00:00Z' : null, u.id, cid);
  set(a.id, 100, true); set(b.id, 50, false); set(c.id, 0, false);
  let d = (await call(ut, 'GET', `/api/paths/${p.id}`)).data;
  assert.equal(d.progress, 50); assert.equal(d.completed, false); assert.equal(d.course_count, 3);
  assert.deepEqual(d.courses.map(x => [x.id, x.progress, x.enrolled]), [[a.id, 100, true], [b.id, 50, true], [c.id, 0, true]]);
  set(c.id, 0, false); set(b.id, 100, true);
  assert.equal((await call(ut, 'GET', `/api/paths/${p.id}`)).data.progress, 67);
  assert.equal((await call(ut, 'GET', `/api/paths/${p.id}`)).data.completed, false);
  await call(T.admin, 'PUT', `/api/courses/${c.id}`, { published: false });
  d = (await call(ut, 'GET', `/api/paths/${p.id}`)).data;
  assert.equal(d.progress, 100); assert.equal(d.completed, true); assert.equal(d.course_count, 2);
  assert.deepEqual(d.courses.map(x => x.id), [a.id, b.id], 'learners do not see the draft');
  const staff = (await call(T.admin, 'GET', `/api/paths/${p.id}`)).data;
  assert.equal(staff.courses.find(x => x.id === c.id).published, false, 'staff see the draft');
  assert.equal((await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] })).status, 200, 'still assignable');
});

test('AC5: a path with no published courses has progress 0 and is never complete; unenrolled courses count as 0', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const u = await team(); const ut = await login(u.email, 'secret1');
  const p = await mkPath([a.id, b.id]);
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  db.prepare('DELETE FROM enrollments WHERE user_id = ? AND course_id = ?').run(u.id, b.id);
  db.prepare("UPDATE enrollments SET progress = 100, completed_at = '2026-01-01' WHERE user_id = ? AND course_id = ?").run(u.id, a.id);
  const d = (await call(ut, 'GET', `/api/paths/${p.id}`)).data;
  assert.equal(d.progress, 50); assert.equal(d.completed, false);
  assert.equal(d.courses[1].enrolled, false);
  await call(T.admin, 'PUT', `/api/courses/${a.id}`, { published: false });
  await call(T.admin, 'PUT', `/api/courses/${b.id}`, { published: false });
  const e = (await call(ut, 'GET', `/api/paths/${p.id}`)).data;
  assert.deepEqual([e.progress, e.completed, e.course_count, e.courses.length], [0, false, 0, 0]);
});

test('AC4: a learner lists only their own paths and gets 404 (not 403) for others; staff and managers list all', async () => {
  const { T } = await setup();
  const c = await course();
  const mine = await mkPath([c.id], 'Mine'); const other = await mkPath([c.id], 'Other');
  const u = await team(); const ut = await login(u.email, 'secret1');
  await call(T.admin, 'POST', `/api/paths/${mine.id}/assign`, { user_ids: [u.id], due_date: '2027-01-02' });
  const list = (await call(ut, 'GET', '/api/paths')).data;
  assert.deepEqual(list.map(x => x.id), [mine.id]);
  assert.deepEqual([list[0].assigned, list[0].due_date, list[0].team, list[0].certificate_code], [true, '2027-01-02', null, null]);
  assert.equal((await call(ut, 'GET', `/api/paths/${other.id}`)).status, 404);
  assert.equal((await call(ut, 'GET', '/api/paths/999999')).status, 404);
  for (const role of ['admin', 'instructor', 'manager']) {
    const ids = (await call(T[role], 'GET', '/api/paths')).data.map(x => x.id);
    assert.ok(ids.includes(mine.id) && ids.includes(other.id), role);
  }
  const unassigned = (await call(T.admin, 'GET', `/api/paths/${other.id}`)).data;
  assert.deepEqual([unassigned.assigned, unassigned.progress, unassigned.completed, unassigned.due_date], [false, null, null, null]);
});

test('AC4: /assignments lists assignees with per-course progress; a manager sees only direct reports; team counts follow', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const p = await mkPath([a.id, b.id]);
  const mine = await team(); const other = await ctx.mk({ manager_id: ctx.mgr2.id });
  await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [mine.id, other.id] });
  db.prepare("UPDATE enrollments SET progress = 100, completed_at = '2026-01-01' WHERE user_id = ?").run(mine.id);
  const staff = (await call(T.instructor, 'GET', `/api/paths/${p.id}/assignments`)).data;
  assert.deepEqual(staff.map(x => x.user_id).sort(), [mine.id, other.id].sort());
  const m = (await call(T.manager, 'GET', `/api/paths/${p.id}/assignments`)).data;
  assert.equal(m.length, 1);
  assert.deepEqual([m[0].user_id, m[0].progress, m[0].completed], [mine.id, 100, true]);
  assert.deepEqual(m[0].courses.map(x => [x.course_id, x.progress]), [[a.id, 100], [b.id, 100]]);
  assert.equal((await call(T.manager2, 'GET', `/api/paths/${p.id}/assignments`)).data[0].user_id, other.id);
  assert.equal((await call(T.admin, 'GET', '/api/paths/999999/assignments')).status, 404);
  const listFor = async (role) => (await call(T[role], 'GET', '/api/paths')).data.find(x => x.id === p.id).team;
  assert.deepEqual(await listFor('admin'), { assigned: 2, completed: 1 });
  assert.deepEqual(await listFor('manager'), { assigned: 1, completed: 1 });
  assert.deepEqual(await listFor('manager2'), { assigned: 1, completed: 0 });
});

// ---------- AC6 ----------
test('AC6: assigning the same path to the same user twice is idempotent', async () => {
  const { T } = await setup();
  const [a, b] = [await course(), await course()];
  const p = await mkPath([a.id, b.id]); const u = await team();
  const first = await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  const again = await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] });
  assert.equal(first.data.enrolled, 2);
  assert.deepEqual(again.data, { ok: true, assigned: 1, enrolled: 0 });
  assert.equal(rows('path_assignments', 'path_id = ? AND user_id = ?', p.id, u.id).length, 1);
  assert.equal(rows('enrollments', 'user_id = ?', u.id).length, 2);
});

test('assign is all-or-nothing: a failure part-way rolls back every user', async () => {
  const { T } = await setup();
  const c = await course(); const p = await mkPath([c.id]);
  const [u1, u2] = [await team(), await team()];
  // The second user's enrolment insert is made to fail by a trigger, after the first user was already written.
  db.exec(`CREATE TEMP TRIGGER boom BEFORE INSERT ON enrollments WHEN NEW.user_id = ${u2.id} BEGIN SELECT RAISE(ABORT, 'boom'); END`);
  try {
    const r = await call(T.admin, 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u1.id, u2.id] });
    assert.equal(r.status, 500);
  } finally { db.exec('DROP TRIGGER boom'); }
  assert.equal(enrollment(u1.id, c.id), undefined);
  assert.equal(rows('path_assignments', 'path_id = ?', p.id).length, 0);
});

test('SQL stays bound: a hostile title is stored verbatim and a hostile id is just a 404', async () => {
  const { T } = await setup();
  const c = await course();
  const t = `x'); DROP TABLE paths; --`;
  const r = await call(T.admin, 'POST', '/api/paths', { title: t, course_ids: [c.id] });
  assert.equal(r.data.title, t);
  assert.equal((await call(T.admin, 'GET', `/api/paths/${encodeURIComponent("1 OR 1=1")}`)).status, 404);
});
