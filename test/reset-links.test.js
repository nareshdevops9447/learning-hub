// LMS-18: an admin password change (PUT /api/users/:id) cancels the user's outstanding reset links. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-resetlinks-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base, adminT;
before(async () => {
  await new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }));
  adminT = await login('admin@lms.local', 'admin123');
});
after(() => server.close());

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
async function login(email, password) { return (await call(null, 'POST', '/api/auth/login', { email, password })).data.token; }
const INVALID_RESET = 'Invalid or expired reset link';

let seq = 0;
/** A fresh learner created by the admin, with a signed-in session. */
async function newUser() {
  const email = `reset${++seq}@links.test`;
  const r = await call(adminT, 'POST', '/api/users', { name: `Reset ${seq}`, email, password: 'oldpass1' });
  assert.equal(r.status, 201);
  return { id: r.data.id, name: r.data.name, email, token: await login(email, 'oldpass1') };
}
async function resetLink(u) {
  const r = await call(adminT, 'POST', `/api/users/${u.id}/reset-link`);
  assert.equal(r.status, 201);
  return r.data.url.split('#/reset/')[1];
}
const unusedLinks = (u) => db.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ? AND used_at IS NULL').get(u.id).n;
const check = (token) => call(null, 'POST', '/api/auth/reset/check', { token });

test('LMS-18 AC1: an admin password change cancels an outstanding link; the new password works', async () => {
  const u = await newUser();
  const link = await resetLink(u);
  assert.equal((await check(link)).status, 200, 'link usable before the change');
  assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { password: 'adminset1' })).status, 200);
  assert.equal(unusedLinks(u), 0);
  assert.deepEqual(await check(link), { status: 400, data: { error: INVALID_RESET } });
  assert.deepEqual(await call(null, 'POST', '/api/auth/reset', { token: link, password: 'attacker1' }), { status: 400, data: { error: INVALID_RESET } });
  assert.ok(await login(u.email, 'adminset1'), 'the admin\'s new password still works');
  assert.equal(await login(u.email, 'attacker1'), undefined);
});

test('LMS-18 AC1: used links are kept for the audit trail; only unused ones are deleted', async () => {
  const u = await newUser();
  assert.equal((await call(null, 'POST', '/api/auth/reset', { token: await resetLink(u), password: 'selfset1' })).status, 200);
  await resetLink(u);
  const total = () => db.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ?').get(u.id).n;
  assert.equal(total(), 2);
  assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { password: 'adminset1' })).status, 200);
  assert.equal(total(), 1);
  assert.equal(unusedLinks(u), 0);
});

for (const [label, body] of [['omitted', { department: 'Ops' }], ['""', { password: '' }], ['null', { password: null }]]) {
  test(`LMS-18 AC2: PUT with password ${label} leaves an outstanding link usable`, async () => {
    const u = await newUser();
    const link = await resetLink(u);
    assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, body)).status, 200);
    assert.equal(unusedLinks(u), 1);
    assert.equal((await check(link)).status, 200);
    assert.equal((await call(null, 'POST', '/api/auth/reset', { token: link, password: 'selfset1' })).status, 200);
    assert.ok(await login(u.email, 'selfset1'));
  });
}

test('LMS-18 AC3: a link issued after the admin password change works normally', async () => {
  const u = await newUser();
  await resetLink(u);
  assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { password: 'adminset1' })).status, 200);
  const link = await resetLink(u);
  assert.equal((await check(link)).status, 200);
  assert.equal((await call(null, 'POST', '/api/auth/reset', { token: link, password: 'selfset2' })).status, 200);
  assert.ok(await login(u.email, 'selfset2'));
  assert.equal(await login(u.email, 'adminset1'), undefined);
});

test('LMS-18 AC4: if cancelling the links fails, the password change, lock clear and session revocation roll back too', async () => {
  const u = await newUser();
  const link = await resetLink(u);
  db.prepare('UPDATE users SET failed_logins = 3 WHERE id = ?').run(u.id);
  db.exec(`CREATE TRIGGER fail_reset_delete BEFORE DELETE ON password_resets WHEN OLD.user_id = ${u.id}
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END`);
  try {
    assert.equal((await call(adminT, 'PUT', `/api/users/${u.id}`, { name: 'Renamed', password: 'adminset1' })).status, 500);
  } finally { db.exec('DROP TRIGGER fail_reset_delete'); }
  const row = db.prepare('SELECT name, failed_logins FROM users WHERE id = ?').get(u.id);
  assert.deepEqual({ ...row }, { name: u.name, failed_logins: 3 }, 'field update and lock clear rolled back');
  assert.equal((await call(u.token, 'GET', '/api/me')).status, 200, 'session not revoked');
  assert.equal((await check(link)).status, 200, 'link not cancelled');
  assert.equal(await login(u.email, 'adminset1'), undefined, 'password not changed');
  assert.ok(await login(u.email, 'oldpass1'));
});
