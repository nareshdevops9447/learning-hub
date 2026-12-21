// LMS-11: due-date validation on POST /api/enrollments. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-enr-')), 'test.db');
process.env.LMS_DB = dbFile;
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
const login = async (email, password) => {
  const r = await call(null, 'POST', '/api/auth/login', { email, password });
  assert.equal(r.status, 200, `login ${email}`);
  return r.data.token;
};
const MSG = 'Due date must be a valid date (YYYY-MM-DD)';
const enrollment = (uid, cid) => db.prepare('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?').get(uid, cid);
const today = () => new Date().toISOString().slice(0, 10);

let ctx;
let seq = 0;
/** Fresh staff + manager tokens, a published course and a helper for fresh learners. Seeded accounts are only used to log in the admin. */
async function setup() {
  if (ctx) return ctx;
  const adminT = await login('admin@lms.local', 'admin123');
  const mk = async (body) => {
    const r = await call(adminT, 'POST', '/api/users', { name: `E${++seq}`, email: `e${seq}@enr.test`, password: 'secret1', ...body });
    assert.equal(r.status, 201);
    return r.data;
  };
  const mgr = await mk({ role: 'manager' });
  const instr = await mk({ role: 'instructor' });
  const course = (await call(adminT, 'POST', '/api/courses', { title: 'Due-date course', published: true })).data;
  ctx = {
    adminT, mgr, course, mk,
    tokens: { admin: adminT, instructor: await login(instr.email, 'secret1'), manager: await login(mgr.email, 'secret1') },
  };
  return ctx;
}
/** A learner in the manager's team (so every role may assign them). */
const learner = async () => (await setup()).mk({ manager_id: ctx.mgr.id });

const INVALID = [
  ['2026-13-01', '2026-13-01'], ['2026-02-30', '2026-02-30'], ['2027-02-29 (not a leap year)', '2027-02-29'], ['2026-1-5', '2026-1-5'],
  ['2026/12/01', '2026/12/01'], ['01-12-2026', '01-12-2026'], ['2026-12-01T00:00', '2026-12-01T00:00'], ['leading space', ' 2026-12-01'],
  ['trailing space', '2026-12-01 '], ['next friday', 'next friday'], ['the number 20261201', 20261201], ['true', true], ['false', false],
  ['an array', ['2026-12-01']], ['an object', { date: '2026-12-01' }], ['2026-00-10', '2026-00-10'], ['2026-04-31', '2026-04-31'],
];

for (const role of ['admin', 'instructor', 'manager']) {
  for (const [label, due] of INVALID) {
    test(`LMS-11 AC1/AC2: ${role} assigning with due_date ${label} gets 400 and nothing is written`, async () => {
      const { tokens, course } = await setup();
      const existing = await learner();
      const fresh = await learner();
      assert.equal((await call(ctx.adminT, 'POST', '/api/enrollments', { user_ids: [existing.id], course_id: course.id, due_date: '2026-12-31' })).status, 200);
      const before = enrollment(existing.id, course.id);
      const r = await call(tokens[role], 'POST', '/api/enrollments', { user_ids: [existing.id, fresh.id], course_id: course.id, due_date: due });
      assert.equal(r.status, 400);
      assert.equal(r.data.error, MSG);
      assert.deepEqual(enrollment(existing.id, course.id), before, 'existing enrollment unchanged (due date not overwritten)');
      assert.equal(enrollment(fresh.id, course.id), undefined, 'no enrollment created');
    });
  }
}

test('LMS-11 AC2: the date is checked before the course lookup and the manager team check', async () => {
  const { tokens, mk } = await setup();
  const outsider = await mk({});
  assert.equal((await call(tokens.admin, 'POST', '/api/enrollments', { user_ids: [outsider.id], course_id: 999999, due_date: 'soon' })).data.error, MSG);
  const r = await call(tokens.manager, 'POST', '/api/enrollments', { user_ids: [outsider.id], course_id: ctx.course.id, due_date: 'soon' });
  assert.equal(r.status, 400);
  assert.equal(r.data.error, MSG);
});

for (const due of ['2028-02-29', '2026-12-31', '2000-02-29']) {
  test(`LMS-11 AC3: valid date ${due} returns 200 and is stored exactly as sent`, async () => {
    const { tokens, course } = await setup();
    const a = await learner();
    const b = await learner();
    const r = await call(tokens.manager, 'POST', '/api/enrollments', { user_ids: [a.id, b.id], course_id: course.id, due_date: due });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { ok: true, assigned: 2 });
    assert.equal(enrollment(a.id, course.id).due_date, due);
    assert.equal(enrollment(b.id, course.id).due_date, due);
  });
}

test('LMS-11 AC3: re-assigning with a new valid date overwrites the old one', async () => {
  const { tokens, course } = await setup();
  const a = await learner();
  await call(tokens.admin, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id, due_date: '2026-12-31' });
  assert.equal((await call(tokens.instructor, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id, due_date: '2027-01-15' })).status, 200);
  assert.equal(enrollment(a.id, course.id).due_date, '2027-01-15');
});

for (const [label, body] of [['omitted', {}], ['null', { due_date: null }], ['""', { due_date: '' }]]) {
  test(`LMS-11 AC4: due_date ${label} returns 200 with no due date; re-assigning clears an existing one`, async () => {
    const { tokens, course } = await setup();
    const a = await learner();
    assert.equal((await call(tokens.admin, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id, ...body })).status, 200);
    assert.equal(enrollment(a.id, course.id).due_date, null);
    await call(tokens.admin, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id, due_date: '2026-12-31' });
    assert.equal(enrollment(a.id, course.id).due_date, '2026-12-31');
    assert.equal((await call(tokens.admin, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id, ...body })).status, 200);
    assert.equal(enrollment(a.id, course.id).due_date, null, 'cleared');
  });
}

test('LMS-11 AC5: a past date is accepted and shows as overdue at once (notifications, report, dashboard)', async () => {
  const { tokens, course, mgr } = await setup();
  const a = await learner();
  const past = '2020-01-15';
  assert.ok(past < today());
  const r = await call(tokens.manager, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id, due_date: past });
  assert.equal(r.status, 200);
  assert.equal(enrollment(a.id, course.id).due_date, past);
  const lt = await login(a.email, 'secret1');
  const n = (await call(lt, 'GET', '/api/notifications')).data;
  assert.ok(n.items.some(i => i.type === 'overdue' && i.course_id === course.id && i.due_date === past), JSON.stringify(n));
  const rep = (await call(tokens.manager, 'GET', `/api/reports/courses/${course.id}`)).data.learners.find(l => l.id === a.id);
  assert.equal(rep.due_date, past);
  assert.equal(rep.completed_at, null);
  assert.ok(rep.due_date < today(), 'report row is overdue (due before today, not completed)');
  assert.equal((await call(tokens.manager, 'GET', '/api/dashboard')).data.team.find(t => t.id === a.id).overdue, 1);
  assert.equal((await call(lt, 'GET', '/api/dashboard')).data.summary.overdue, 1);
  const mgrN = (await call(tokens.manager, 'GET', '/api/notifications')).data;
  assert.ok(mgrN.items.some(i => i.type === 'team_overdue' && i.user_id === a.id && i.course_id === course.id));
  assert.equal(mgr.role, 'manager');
});

test('LMS-11: learners still cannot assign (403), unauthenticated gets 401', async () => {
  const { course } = await setup();
  const a = await learner();
  const lt = await login(a.email, 'secret1');
  assert.equal((await call(lt, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id, due_date: '2026-12-31' })).status, 403);
  assert.equal((await call(null, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id })).status, 401);
  assert.equal(enrollment(a.id, course.id), undefined);
});

test('BUG-3: a non-array or empty user_ids, or a non-integer id, returns 400 and writes no enrollment (all roles)', async () => {
  const { tokens, adminT } = await setup();
  const course = (await call(adminT, 'POST', '/api/courses', { title: 'BUG-3 course', published: true })).data;
  const a = await learner();
  const count = () => db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE course_id = ?').get(course.id).n;
  const BAD = [['"45" (seeded users 4 and 5)', '45'], ['{}', {}], ['null', null], ['[]', []], ['["x"]', ['x']], ['omitted', undefined],
    ['a numeric string id', [a.id, String(a.id)]], ['0', [0]], ['1.5', [1.5]], ['-4', [-4]]];
  for (const role of ['admin', 'instructor', 'manager']) {
    for (const [label, user_ids] of BAD) {
      const r = await call(tokens[role], 'POST', '/api/enrollments', { user_ids, course_id: course.id, due_date: '2026-12-31' });
      assert.equal(r.status, 400, `${role}: user_ids ${label}`);
      assert.equal(r.data.error, 'user_ids must be a non-empty array of user ids');
      assert.equal(count(), 0, `${role}: user_ids ${label} wrote nothing`);
    }
  }
  assert.equal((await call(tokens.manager, 'POST', '/api/enrollments', { user_ids: [a.id], course_id: course.id })).status, 200);
  assert.equal(count(), 1);
});

test('T19 n1: an unknown or unsafe user id returns 400 and writes no enrollment, also when mixed with a valid id (all roles)', async () => {
  const { tokens, adminT } = await setup();
  const course = (await call(adminT, 'POST', '/api/courses', { title: 'n1 course', published: true })).data;
  const a = await learner();
  const count = () => db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE course_id = ?').get(course.id).n;
  const CASES = [[[99999], 'Unknown user id: 99999'], [[a.id, 99999], 'Unknown user id: 99999'],
    [[2 ** 53], 'user_ids must be a non-empty array of user ids'], [[a.id, 2 ** 53 + 2], 'user_ids must be a non-empty array of user ids']];
  for (const role of ['admin', 'instructor', 'manager']) {
    for (const [user_ids, error] of CASES) {
      const r = await call(tokens[role], 'POST', '/api/enrollments', { user_ids, course_id: course.id });
      assert.deepEqual([r.status, r.data.error], [400, error], `${role}: ${JSON.stringify(user_ids)}`);
      assert.equal(count(), 0);
    }
  }
});
