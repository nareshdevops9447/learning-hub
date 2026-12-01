// LMS-9 (PUT /api/users/:id password semantics) and LMS-10 (email validation). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-users-')), 'test.db');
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
const loginRes = (email, password) => call(null, 'POST', '/api/auth/login', { email, password });
const login = async (email, password) => {
  const r = await loginRes(email, password);
  assert.equal(r.status, 200, `login ${email}`);
  return r.data.token;
};
const me = async (token) => (await call(token, 'GET', '/api/me')).status;
const userRow = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const sessionCount = (id) => db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(id).n;

let adminT;
let seq = 0;
/** Fresh user per test (never the seeded accounts). */
async function freshUser(extra = {}) {
  adminT ??= await login('admin@lms.local', 'admin123');
  const email = `u${++seq}@users.test`;
  const r = await call(adminT, 'POST', '/api/users', { name: `User ${seq}`, email, password: 'secret1', ...extra });
  assert.equal(r.status, 201);
  return { id: r.data.id, email, password: 'secret1' };
}
async function fail(u, n) {
  for (let i = 0; i < n; i++) await loginRes(u.email, 'wrong-password');
}

// ================================================================ LMS-9
test('LMS-9 AC1: admin password change revokes both sessions; new password works, old does not', async () => {
  const u = await freshUser();
  const t1 = await login(u.email, u.password);
  const t2 = await login(u.email, u.password);
  assert.equal(await me(t1), 200);
  assert.equal(await me(t2), 200);
  const r = await call(adminT, 'PUT', `/api/users/${u.id}`, { password: 'newpass1' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { ok: true });
  assert.equal(await me(t1), 401);
  assert.equal(await me(t2), 401);
  assert.equal(sessionCount(u.id), 0);
  assert.equal((await loginRes(u.email, 'newpass1')).status, 200);
  assert.equal((await loginRes(u.email, u.password)).status, 401);
  assert.equal(await me(adminT), 200, "the admin's own session is untouched");
});

test('LMS-9 AC2: new password clears a full lock (5 failures): locked false, count 0, login 200 not 423', async () => {
  const u = await freshUser();
  await fail(u, 5);
  assert.equal((await loginRes(u.email, u.password)).status, 423);
  assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { password: 'unlocked1' })).status, 200);
  const listed = (await call(adminT, 'GET', '/api/users')).data.find(x => x.id === u.id);
  assert.equal(listed.locked, false);
  assert.equal(listed.locked_until, null);
  assert.equal(userRow(u.id).failed_logins, 0);
  assert.equal(userRow(u.id).locked_until, null);
  assert.equal((await loginRes(u.email, 'unlocked1')).status, 200);
});

test('LMS-9 AC2: new password resets 1-4 failed attempts to 0', async () => {
  const u = await freshUser();
  await fail(u, 3);
  assert.equal(userRow(u.id).failed_logins, 3);
  assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { password: 'counter1' })).status, 200);
  assert.equal(userRow(u.id).failed_logins, 0);
  assert.equal((await call(adminT, 'GET', '/api/users')).data.find(x => x.id === u.id).locked, false);
  assert.equal((await loginRes(u.email, 'counter1')).status, 200);
});

test("LMS-9 AC3: admin changing their own password keeps the calling session and revokes the other", async () => {
  const a = await freshUser({ role: 'admin' });
  const tA = await login(a.email, a.password);
  const tB = await login(a.email, a.password);
  assert.equal((await call(tA, 'PUT', `/api/users/${a.id}`, { password: 'mynewpw1' })).status, 200);
  assert.equal(await me(tA), 200, 'session A (caller) kept');
  assert.equal(await me(tB), 401, 'session B revoked');
  assert.equal(sessionCount(a.id), 1);
  assert.equal((await loginRes(a.email, 'mynewpw1')).status, 200);
});

for (const [label, body] of [['absent', { name: 'Renamed' }], ['""', { name: 'Renamed', password: '' }], ['null', { name: 'Renamed', password: null }]]) {
  test(`LMS-9 AC4: password ${label} changes other fields only; sessions, hash, lock and count unchanged`, async () => {
    const u = await freshUser();
    const t = await login(u.email, u.password);
    await fail(u, 2);
    const before = userRow(u.id);
    const r = await call(adminT, 'PUT', `/api/users/${u.id}`, { ...body, role: 'manager' });
    assert.equal(r.status, 200);
    const after = userRow(u.id);
    assert.equal(after.name, 'Renamed');
    assert.equal(after.role, 'manager');
    assert.equal(after.password_hash, before.password_hash);
    assert.equal(after.failed_logins, 2);
    assert.equal(after.locked_until, before.locked_until);
    assert.equal(await me(t), 200, 'session not revoked');
  });
}

test('LMS-9 AC4: name/role change on a locked user leaves the lock in place', async () => {
  const u = await freshUser();
  await fail(u, 5);
  const before = userRow(u.id);
  assert.ok(before.locked_until);
  assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { job_title: 'Analyst' })).status, 200);
  const after = userRow(u.id);
  assert.equal(after.failed_logins, 5);
  assert.equal(after.locked_until, before.locked_until);
  assert.equal((await loginRes(u.email, u.password)).status, 423);
});

for (const [label, pw] of [['5 chars', '12345'], ['1 char', 'x'], ['a number', 123456], ['true', true], ['an array', ['abcdefg']]]) {
  test(`LMS-9 AC5: password ${label} returns 400 and nothing in the request is saved`, async () => {
    const u = await freshUser();
    const t = await login(u.email, u.password);
    await fail(u, 2);
    const before = userRow(u.id);
    const r = await call(adminT, 'PUT', `/api/users/${u.id}`, { name: 'X', role: 'instructor', password: pw });
    assert.equal(r.status, 400);
    assert.equal(r.data.error, 'Password must be at least 6 characters');
    assert.deepEqual(userRow(u.id), before, 'name, role, hash, lock and count unchanged');
    assert.equal(await me(t), 200, 'session not revoked');
    assert.equal((await loginRes(u.email, u.password)).status, 200, 'old password still works');
  });
}

test('LMS-9 AC5: exactly 6 characters is accepted', async () => {
  const u = await freshUser();
  assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { password: '123456' })).status, 200);
  assert.equal((await loginRes(u.email, '123456')).status, 200);
});

test('LMS-9 AC7: unknown user id returns 404 User not found', async () => {
  adminT ??= await login('admin@lms.local', 'admin123');
  const r = await call(adminT, 'PUT', '/api/users/999999', { password: 'whatever1' });
  assert.equal(r.status, 404);
  assert.equal(r.data.error, 'User not found');
});

test('LMS-9 AC7: non-admins get 403 and nothing changes; no token gets 401', async () => {
  const target = await freshUser();
  const t = await login(target.email, target.password);
  const before = userRow(target.id);
  for (const role of ['instructor', 'manager', 'learner']) {
    const caller = await freshUser({ role });
    const ct = await login(caller.email, caller.password);
    const r = await call(ct, 'PUT', `/api/users/${target.id}`, { name: 'Hacked', password: 'hacked12' });
    assert.equal(r.status, 403, role);
    assert.equal(r.data.error, 'Forbidden');
  }
  assert.equal((await call(null, 'PUT', `/api/users/${target.id}`, { password: 'hacked12' })).status, 401);
  assert.deepEqual(userRow(target.id), before);
  assert.equal(await me(t), 200);
});
