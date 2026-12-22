// LMS-5b: path certificates (issuance, snapshot, list and verify). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LMS_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-pcert-')), 'test.db');
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;

let seq = 0, adminT;
const admin = async () => adminT ||= await login('admin@lms.local', 'admin123');
async function learner() {
  const r = await call(await admin(), 'POST', '/api/users', { name: `L${++seq}`, email: `l${seq}@pc.test`, password: 'secret1' });
  return { ...r.data, token: await login(r.data.email, 'secret1') };
}
/** A published course with one text lesson (completing it completes the course). */
async function course(title = `Course ${++seq}`) {
  const a = await admin();
  const c = (await call(a, 'POST', '/api/courses', { title, published: true })).data;
  const m = (await call(a, 'POST', `/api/courses/${c.id}/modules`, { title: 'M' })).data;
  const l = (await call(a, 'POST', `/api/modules/${m.id}/lessons`, { title: 'L', type: 'text', content: 'x' })).data;
  return { ...c, lesson: l.id };
}
const mkPath = async (courses, title = `Path ${++seq}`) =>
  (await call(await admin(), 'POST', '/api/paths', { title, course_ids: courses.map(c => c.id) })).data;
const assign = async (p, u) => (await call(await admin(), 'POST', `/api/paths/${p.id}/assign`, { user_ids: [u.id] }));
const finish = (u, c) => call(u.token, 'POST', `/api/lessons/${c.lesson}/complete`);
const pathCerts = (uid) => db.prepare('SELECT * FROM path_certificates WHERE user_id = ?').all(uid);
const courseCerts = (uid) => db.prepare('SELECT * FROM certificates WHERE user_id = ?').all(uid);

test('AC1: completing the last course issues exactly one path certificate (P + 12 hex), not before', async () => {
  const [a, b, c] = [await course(), await course(), await course()];
  const p = await mkPath([a, b, c]); const u = await learner();
  await assign(p, u);
  await finish(u, a); await finish(u, b);
  assert.equal(pathCerts(u.id).length, 0);
  await finish(u, c);
  const certs = pathCerts(u.id);
  assert.equal(certs.length, 1);
  assert.match(certs[0].code, /^P[0-9A-F]{12}$/);
  assert.equal(certs[0].path_title, p.title);
  assert.deepEqual(JSON.parse(certs[0].courses).map(x => x.id), [a.id, b.id, c.id]);
  assert.equal(courseCerts(u.id).length, 3, 'course certificates are unaffected');
});

test('AC2: re-completing a course or re-assigning never creates a second certificate', async () => {
  const a = await course(); const p = await mkPath([a]); const u = await learner();
  await assign(p, u); await finish(u, a);
  const code = pathCerts(u.id)[0].code;
  assert.equal((await finish(u, a)).status, 200);
  assert.equal((await assign(p, u)).status, 200);
  assert.deepEqual(pathCerts(u.id).map(c => c.code), [code]);
});

test('AC8: assigning a path whose published courses are all complete issues in the assignment; no assignment, no certificate', async () => {
  const [a, b] = [await course(), await course()];
  const u = await learner(); const stranger = await learner();
  for (const x of [u, stranger]) { await call(await admin(), 'POST', '/api/enrollments', { user_ids: [x.id], course_id: a.id }); await finish(x, a); }
  await call(await admin(), 'POST', '/api/enrollments', { user_ids: [u.id], course_id: b.id }); await finish(u, b);
  await finish(stranger, b);
  const p = await mkPath([a, b]);
  assert.equal(pathCerts(u.id).length, 0, 'not assigned yet');
  assert.equal((await assign(p, u)).status, 200);
  assert.equal(pathCerts(u.id).length, 1);
  assert.equal(pathCerts(stranger.id).length, 0, 'never assigned, never certified');
});

test('AC5: removing the last unfinished course, unpublishing it or deleting it completes the path', async () => {
  for (const how of ['remove', 'unpublish', 'delete']) {
    const [a, b] = [await course(), await course()];
    const p = await mkPath([a, b]); const u = await learner();
    await assign(p, u); await finish(u, a);
    assert.equal(pathCerts(u.id).length, 0, how);
    const T = await admin();
    const r = how === 'remove' ? await call(T, 'PUT', `/api/paths/${p.id}`, { course_ids: [a.id] })
      : how === 'unpublish' ? await call(T, 'PUT', `/api/courses/${b.id}`, { published: false })
      : await call(T, 'DELETE', `/api/courses/${b.id}`);
    assert.equal(r.status, 200, how);
    const certs = pathCerts(u.id);
    assert.equal(certs.length, 1, how);
    assert.deepEqual(JSON.parse(certs[0].courses).map(x => x.id), [a.id], `${how}: snapshot lists only what was covered`);
  }
});

test('AC5: a path with no published courses never issues', async () => {
  const a = await course(); const p = await mkPath([a]); const u = await learner();
  await assign(p, u);
  await call(await admin(), 'PUT', `/api/courses/${a.id}`, { published: false });
  await call(await admin(), 'PUT', `/api/paths/${p.id}`, { title: 'Renamed', course_ids: [a.id] });
  assert.equal(pathCerts(u.id).length, 0);
});

test('AC3: GET /api/certificates lists path rows first then course rows with kind, own rows only', async () => {
  const a = await course(); const p = await mkPath([a]); const u = await learner(); const other = await learner();
  await assign(p, u); await finish(u, a);
  await call(await admin(), 'POST', '/api/enrollments', { user_ids: [other.id], course_id: a.id }); await finish(other, a);
  const list = (await call(u.token, 'GET', '/api/certificates')).data;
  assert.deepEqual(list.map(x => x.kind), ['path', 'course']);
  assert.equal(list[0].path_title, p.title);
  assert.deepEqual(list[0].courses, [{ id: a.id, title: a.title }]);
  assert.ok(list[0].code && list[0].issued_at && list[0].path_id === p.id);
  assert.equal(list[1].course_title, a.title);
  assert.equal(list[1].user_id, u.id);
  assert.deepEqual((await call(other.token, 'GET', '/api/certificates')).data.map(x => x.kind), ['course']);
  assert.equal((await call(null, 'GET', '/api/certificates')).status, 401);
});

test('AC4: verify returns the path snapshot (case-insensitive, no auth); course verify keeps its shape; unknown is 404', async () => {
  const a = await course(); const p = await mkPath([a]); const u = await learner();
  await assign(p, u); await finish(u, a);
  const pc = pathCerts(u.id)[0], cc = courseCerts(u.id)[0];
  const v = await call(null, 'GET', `/api/certificates/verify/${pc.code.toLowerCase()}`);
  assert.equal(v.status, 200);
  assert.deepEqual(v.data, { kind: 'path', code: pc.code, issued_at: pc.issued_at, name: u.name, path_title: p.title, courses: [{ id: a.id, title: a.title }] });
  const cv = await call(null, 'GET', `/api/certificates/verify/${cc.code}`);
  assert.deepEqual(cv.data, { code: cc.code, issued_at: cc.issued_at, name: u.name, course_title: a.title });
  const nf = await call(null, 'GET', '/api/certificates/verify/PFFFFFFFFFFFF');
  assert.equal(nf.status, 404); assert.equal(nf.data.error, 'Certificate not found');
});

test('snapshot survives renaming and deleting the path and the course', async () => {
  const a = await course('Original name'); const p = await mkPath([a], 'Original path'); const u = await learner();
  await assign(p, u); await finish(u, a);
  const code = pathCerts(u.id)[0].code;
  const T = await admin();
  await call(T, 'PUT', `/api/courses/${a.id}`, { title: 'Renamed' });
  await call(T, 'DELETE', `/api/paths/${p.id}`);
  await call(T, 'DELETE', `/api/courses/${a.id}`);
  const v = (await call(null, 'GET', `/api/certificates/verify/${code}`)).data;
  assert.equal(v.path_title, 'Original path');
  assert.deepEqual(v.courses, [{ id: a.id, title: 'Original name' }]);
  assert.equal(pathCerts(u.id)[0].path_id, null);
  assert.equal((await call(u.token, 'GET', '/api/certificates')).data[0].kind, 'path');
});

test('same transaction: a failing path-certificate insert rolls back the completion that triggered it, and nothing else', async () => {
  const a = await course(); const p = await mkPath([a]); const u = await learner();
  await assign(p, u);
  db.exec('CREATE TEMP TRIGGER pc_boom BEFORE INSERT ON path_certificates BEGIN SELECT RAISE(ABORT, \'boom\'); END');
  try {
    assert.equal((await finish(u, a)).status, 500);
  } finally { db.exec('DROP TRIGGER pc_boom'); }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM lesson_progress WHERE user_id = ?').get(u.id).n, 0, 'lesson completion rolled back');
  assert.equal(courseCerts(u.id).length, 0, 'no course certificate without the completion');
  assert.equal(db.prepare('SELECT progress FROM enrollments WHERE user_id = ?').get(u.id).progress, 0);
  assert.equal((await finish(u, a)).status, 200, 'retry succeeds');
  assert.equal(courseCerts(u.id).length, 1); assert.equal(pathCerts(u.id).length, 1);
});

test('happy path: course completion and its certificate are unaffected when no path is involved', async () => {
  const a = await course(); const u = await learner();
  await call(u.token, 'POST', `/api/courses/${a.id}/enroll`);
  const r = await finish(u, a);
  assert.equal(r.data.course_progress.progress, 100);
  assert.equal(courseCerts(u.id).length, 1); assert.equal(pathCerts(u.id).length, 0);
});
