// LMS-8: the manager scope is a bound SQL parameter in the dashboard and course report. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-scope-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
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

test('LMS-8 AC1: no server source builds SQL by concatenating a value', () => {
  const dir = path.resolve(import.meta.dirname, '..', 'server');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  assert.ok(files.includes('server.js') && files.includes('db.js'));
  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(src, /'\s*\+\s*Number\(/, `${f}: string + Number(...) concatenation`);
    assert.doesNotMatch(src, /manager_id = '\s*\+/, `${f}: manager_id = ' + concatenation`);
  }
});

let ctx;
async function setup() {
  if (ctx) return ctx;
  const adminT = await login('admin@lms.local', 'admin123');
  const mk = async (body) => {
    const r = await call(adminT, 'POST', '/api/users', { password: 'secret1', ...body });
    assert.equal(r.status, 201);
    return r.data;
  };
  const mgr = await mk({ name: 'Scope Manager', email: 'scope.mgr@scope.test', role: 'manager' });
  const report = await mk({ name: 'Scope Report', email: 'scope.report@scope.test', manager_id: mgr.id });
  const other = await mk({ name: 'Scope Other', email: 'scope.other@scope.test' });
  const instr = await mk({ name: 'Scope Instructor', email: 'scope.instr@scope.test', role: 'instructor' });
  const course = (await call(adminT, 'POST', '/api/courses', { title: 'Scope course', published: true })).data;
  assert.ok(course.id);
  const r = await call(adminT, 'POST', '/api/enrollments', { user_ids: [report.id, other.id], course_id: course.id });
  assert.equal(r.status, 200);
  ctx = { adminT, mgr, report, other, course, mgrT: await login('scope.mgr@scope.test', 'secret1'), instrT: await login(instr.email, 'secret1') };
  return ctx;
}

test('LMS-8 AC2: manager dashboard team includes the direct report, not the non-report', async () => {
  const { mgrT, report, other } = await setup();
  const r = await call(mgrT, 'GET', '/api/dashboard');
  assert.equal(r.status, 200);
  const ids = r.data.team.map(t => t.id);
  assert.ok(ids.includes(report.id), 'report included');
  assert.ok(!ids.includes(other.id), 'non-report excluded');
  assert.equal(r.data.team.find(t => t.id === report.id).enrolled, 1);
});

test('LMS-8 AC3: manager course report learners include the direct report, not the non-report', async () => {
  const { mgrT, report, other, course } = await setup();
  const r = await call(mgrT, 'GET', `/api/reports/courses/${course.id}`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.learners.map(l => l.id), [report.id]);
  assert.ok(!r.data.learners.some(l => l.id === other.id));
});

test('LMS-8 AC4: admin and instructor still see all learners on both routes', async () => {
  const { adminT, instrT, report, other, course } = await setup();
  for (const t of [adminT, instrT]) {
    const team = (await call(t, 'GET', '/api/dashboard')).data.team.map(x => x.id);
    assert.ok(team.includes(report.id) && team.includes(other.id));
    const learners = (await call(t, 'GET', `/api/reports/courses/${course.id}`)).data.learners.map(l => l.id);
    assert.ok(learners.includes(report.id) && learners.includes(other.id));
  }
});
