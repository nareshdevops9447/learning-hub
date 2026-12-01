// LMS-7: account lockout and admin-issued password reset (AC1-AC14). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-auth-')), 'test.db');
process.env.LMS_DB = dbFile;
delete process.env.PUBLIC_URL;
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

async function call(token, method, url, body, headers = {}) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}
const loginRes = (email, password) => call(null, 'POST', '/api/auth/login', { email, password });
const login = async (email, password) => (await loginRes(email, password)).data.token;
const LOCK_MSG = 'Account locked. Try again later or ask your administrator to reset your password.';
const userRow = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const sessionCount = (id) => db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(id).n;
const tokenOf = (url) => url.split('/#/reset/')[1];

let adminT;
let seq = 0;
/** Fresh learner per test, so seeded accounts are never locked. */
async function freshUser(extra = {}) {
  adminT ??= await login('admin@lms.local', 'admin123');
  const email = `user${++seq}@test.local`;
  const r = await call(adminT, 'POST', '/api/users', { name: `User ${seq}`, email, password: 'secret1', ...extra });
  assert.equal(r.status, 201);
  return { id: r.data.id, email, password: 'secret1' };
}
async function lock(u) {
  for (let i = 0; i < 5; i++) assert.equal((await loginRes(u.email, 'wrong')).status, 401);
}

// ---------------------------------------------------------------- lockout
test('AC1: five wrong passwords each return 401, then the account is locked for 15 minutes', async () => {
  const u = await freshUser();
  for (let i = 1; i <= 5; i++) {
    const r = await loginRes(u.email, 'wrong');
    assert.equal(r.status, 401);
    assert.equal(r.data.error, 'Invalid email or password');
    assert.equal(userRow(u.id).failed_logins, i);
  }
  const row = userRow(u.id);
  assert.ok(row.locked_until, 'locked after 5th failure');
  const mins = db.prepare(`SELECT (julianday(?) - julianday('now')) * 1440 AS m`).get(row.locked_until).m;
  assert.ok(mins > 14 && mins <= 15, `lock is ~15 minutes, got ${mins}`);
});

test('AC2: locked account returns 423 with the correct password, no session, lock not extended', async () => {
  const u = await freshUser();
  await lock(u);
  const before = userRow(u.id);
  const r = await loginRes(u.email, u.password);
  assert.equal(r.status, 423);
  assert.equal(r.data.error, LOCK_MSG);
  assert.equal(r.data.token, undefined);
  assert.equal(new Date(r.data.locked_until).getTime(), new Date(before.locked_until.replace(' ', 'T') + 'Z').getTime());
  assert.match(r.data.locked_until, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  assert.equal(sessionCount(u.id), 0);
  assert.equal((await loginRes(u.email, 'wrong')).status, 423, 'wrong password while locked is also 423');
  const after = userRow(u.id);
  assert.equal(after.failed_logins, before.failed_logins, 'counter not incremented');
  assert.equal(after.locked_until, before.locked_until, 'lock not extended');
});

test('AC3: correct password after 1-4 failures returns 200 and resets the counter', async () => {
  const u = await freshUser();
  for (let i = 0; i < 4; i++) await loginRes(u.email, 'wrong');
  assert.equal(userRow(u.id).failed_logins, 4);
  const r = await loginRes(u.email, u.password);
  assert.equal(r.status, 200);
  assert.ok(r.data.token);
  assert.equal(userRow(u.id).failed_logins, 0);
  // counter is consecutive: 4 more failures after a success do not lock
  for (let i = 0; i < 4; i++) await loginRes(u.email, 'wrong');
  assert.equal((await loginRes(u.email, u.password)).status, 200);
});

test('AC4: expired lock lets the correct password in and resets the counter', async () => {
  const u = await freshUser();
  await lock(u);
  db.prepare(`UPDATE users SET locked_until = datetime('now', '-1 minute') WHERE id = ?`).run(u.id);
  const r = await loginRes(u.email, u.password);
  assert.equal(r.status, 200);
  assert.equal(userRow(u.id).failed_logins, 0);
  assert.equal(userRow(u.id).locked_until, null);
});

test('AC4: after an expired lock, a wrong password starts a fresh count (no instant relock)', async () => {
  const u = await freshUser();
  await lock(u);
  db.prepare(`UPDATE users SET locked_until = datetime('now', '-1 minute') WHERE id = ?`).run(u.id);
  assert.equal((await loginRes(u.email, 'wrong')).status, 401);
  assert.equal(userRow(u.id).failed_logins, 1);
  assert.equal(userRow(u.id).locked_until, null);
});

test('AC5: unknown and inactive emails always return 401, never 423, and store nothing', async () => {
  const snapshot = () => JSON.stringify(db.prepare('SELECT id, failed_logins, locked_until FROM users ORDER BY id').all());
  const s0 = snapshot();
  for (let i = 0; i < 7; i++) {
    const r = await loginRes('nobody@nowhere.local', 'wrong');
    assert.equal(r.status, 401);
    assert.equal(r.data.error, 'Invalid email or password');
  }
  assert.equal(snapshot(), s0);
  const u = await freshUser();
  await call(adminT, 'PUT', `/api/users/${u.id}`, { active: false });
  for (let i = 0; i < 6; i++) assert.equal((await loginRes(u.email, 'wrong')).status, 401);
  assert.equal(userRow(u.id).failed_logins, 0);
  assert.equal(userRow(u.id).locked_until, null);
});

test('lock fields never leak through login, /api/me or POST /api/users', async () => {
  const u = await freshUser();
  const r = await loginRes(u.email, u.password);
  for (const obj of [r.data.user, (await call(r.data.token, 'GET', '/api/me')).data]) {
    assert.equal('failed_logins' in obj, false);
    assert.equal('locked_until' in obj, false);
    assert.equal('password_hash' in obj, false);
    assert.equal('is_locked' in obj, false);
  }
});

test('AC6: admin unlock clears the lock and the user can log in; non-admins get 403; unknown id 404', async () => {
  const u = await freshUser();
  await lock(u);
  for (const [email, pw] of [['instructor@lms.local', 'instructor123'], ['manager@lms.local', 'manager123'], ['lina@lms.local', 'learner123']]) {
    const t = await login(email, pw);
    assert.equal((await call(t, 'POST', `/api/users/${u.id}/unlock`)).status, 403, email);
  }
  assert.equal((await call(null, 'POST', `/api/users/${u.id}/unlock`)).status, 401);
  assert.ok(userRow(u.id).locked_until, 'still locked after forbidden calls');
  const r = await call(adminT, 'POST', `/api/users/${u.id}/unlock`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { ok: true });
  assert.equal(userRow(u.id).failed_logins, 0);
  assert.equal(userRow(u.id).locked_until, null);
  assert.equal((await loginRes(u.email, u.password)).status, 200);
  assert.equal((await call(adminT, 'POST', `/api/users/${u.id}/unlock`)).status, 200, 'idempotent');
  assert.equal((await call(adminT, 'POST', '/api/users/999999/unlock')).status, 404);
});

test('AC7: GET /api/users includes locked boolean and locked_until (ISO or null), never failed_logins', async () => {
  const locked = await freshUser();
  const expired = await freshUser();
  await lock(locked);
  await lock(expired);
  db.prepare(`UPDATE users SET locked_until = datetime('now', '-1 minute') WHERE id = ?`).run(expired.id);
  const list = (await call(adminT, 'GET', '/api/users')).data;
  for (const u of list) {
    assert.equal(typeof u.locked, 'boolean');
    assert.ok('locked_until' in u);
    assert.equal('failed_logins' in u, false);
    assert.equal('password_hash' in u, false);
  }
  const l = list.find(u => u.id === locked.id);
  assert.equal(l.locked, true);
  assert.ok(new Date(l.locked_until).getTime() > Date.now());
  const e = list.find(u => u.id === expired.id);
  assert.equal(e.locked, false);
  assert.equal(e.locked_until, null, 'expired lock is reported as null');
  assert.equal(list.find(u => u.email === 'admin@lms.local').locked, false);
});

// ---------------------------------------------------------------- reset links
test('AC8 + AC14: admin creates a reset link (201, url with 64-hex token, ISO expiry ~24h); only the SHA-256 hash is stored', async () => {
  const u = await freshUser();
  const r = await call(adminT, 'POST', `/api/users/${u.id}/reset-link`);
  assert.equal(r.status, 201);
  assert.match(r.data.url, new RegExp(`^${base.replace(/[.]/g, '\\.')}/#/reset/[0-9a-f]{64}$`));
  const hoursLeft = (new Date(r.data.expires_at).getTime() - Date.now()) / 3.6e6;
  assert.ok(hoursLeft > 23.9 && hoursLeft <= 24, `expires in ~24h, got ${hoursLeft}`);
  assert.match(r.data.expires_at, /Z$/);
  const token = tokenOf(r.data.url);
  const rows = db.prepare('SELECT * FROM password_resets WHERE user_id = ?').all(u.id);
  assert.equal(rows.length, 1);
  assert.match(rows[0].token_hash, /^[0-9a-f]{64}$/);
  assert.notEqual(rows[0].token_hash, token);
  assert.equal(rows[0].token_hash, crypto.createHash('sha256').update(token).digest('hex'));
  assert.equal(rows[0].created_by, 1);
  const raw = JSON.stringify(db.prepare('SELECT * FROM password_resets').all());
  assert.equal(raw.includes(token), false, 'plaintext token is not in the table');
});

test('AC8: origin comes from X-Forwarded-Proto/Host, or PUBLIC_URL when set', async () => {
  const u = await freshUser();
  const r1 = await call(adminT, 'POST', `/api/users/${u.id}/reset-link`, null, { 'X-Forwarded-Proto': 'https' });
  assert.ok(r1.data.url.startsWith(`https://${base.slice('http://'.length)}/#/reset/`));
  process.env.PUBLIC_URL = 'https://lms.example.com//';
  try {
    const r2 = await call(adminT, 'POST', `/api/users/${u.id}/reset-link`);
    assert.match(r2.data.url, /^https:\/\/lms\.example\.com\/#\/reset\/[0-9a-f]{64}$/);
  } finally { delete process.env.PUBLIC_URL; }
});

test('AC9: non-admins get 403, unauthenticated 401, unknown user 404', async () => {
  const u = await freshUser();
  for (const [email, pw] of [['instructor@lms.local', 'instructor123'], ['manager@lms.local', 'manager123'], ['lina@lms.local', 'learner123']]) {
    const t = await login(email, pw);
    assert.equal((await call(t, 'POST', `/api/users/${u.id}/reset-link`)).status, 403, email);
  }
  assert.equal((await call(null, 'POST', `/api/users/${u.id}/reset-link`)).status, 401);
  const nf = await call(adminT, 'POST', '/api/users/999999/reset-link');
  assert.equal(nf.status, 404);
  assert.equal(nf.data.error, 'User not found');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ?').get(u.id).n, 0);
});

test('AC10: issuing a second link invalidates the earlier unused one', async () => {
  const u = await freshUser();
  const first = tokenOf((await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url);
  const second = tokenOf((await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url);
  assert.notEqual(first, second);
  assert.equal((await call(null, 'POST', '/api/auth/reset/check', { token: first })).status, 400);
  const bad = await call(null, 'POST', '/api/auth/reset', { token: first, password: 'newpass1' });
  assert.equal(bad.status, 400);
  assert.equal(bad.data.error, 'Invalid or expired reset link');
  assert.equal((await call(null, 'POST', '/api/auth/reset', { token: second, password: 'newpass1' })).status, 200);
});

test('AC11: reset sets the new password, clears the lock and revokes all sessions', async () => {
  const u = await freshUser();
  const t1 = await login(u.email, u.password);
  const t2 = await login(u.email, u.password);
  await lock(u);
  const token = tokenOf((await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url);
  const r = await call(null, 'POST', '/api/auth/reset', { token, password: 'brandnew' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { ok: true });
  assert.equal(r.data.token, undefined, 'no auto-login');
  assert.equal(userRow(u.id).failed_logins, 0);
  assert.equal(userRow(u.id).locked_until, null);
  assert.equal(sessionCount(u.id), 0);
  assert.equal((await call(t1, 'GET', '/api/me')).status, 401);
  assert.equal((await call(t2, 'GET', '/api/me')).status, 401);
  const old = await loginRes(u.email, u.password);
  assert.equal(old.status, 401);
  assert.equal(old.data.error, 'Invalid email or password');
  assert.equal((await loginRes(u.email, 'brandnew')).status, 200);
  // other users' sessions are untouched
  assert.equal((await call(adminT, 'GET', '/api/me')).status, 200);
});

test('AC12: used, expired, unknown and malformed tokens return 400 and change nothing', async () => {
  const u = await freshUser();
  const hash0 = userRow(u.id).password_hash;
  const expect400 = async (token, label) => {
    const r = await call(null, 'POST', '/api/auth/reset', { token, password: 'another1' });
    assert.equal(r.status, 400, label);
    assert.equal(r.data.error, 'Invalid or expired reset link', label);
    const c = await call(null, 'POST', '/api/auth/reset/check', { token });
    assert.equal(c.status, 400, `check: ${label}`);
    assert.equal(c.data.error, 'Invalid or expired reset link', `check: ${label}`);
  };
  await expect400(crypto.randomBytes(32).toString('hex'), 'unknown');
  for (const t of [undefined, null, '', 'abc', 'G'.repeat(64), 'A'.repeat(64), 'a'.repeat(65), 123, ['x']]) await expect400(t, `malformed ${JSON.stringify(t)}`);

  const expired = tokenOf((await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url);
  db.prepare(`UPDATE password_resets SET expires_at = datetime('now', '-1 second') WHERE user_id = ?`).run(u.id);
  await expect400(expired, 'expired');
  assert.equal(userRow(u.id).password_hash, hash0);

  const used = tokenOf((await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url);
  assert.equal((await call(null, 'POST', '/api/auth/reset', { token: used, password: 'first-use' })).status, 200);
  const hash1 = userRow(u.id).password_hash;
  await expect400(used, 'used');
  assert.equal(userRow(u.id).password_hash, hash1);
  assert.equal((await loginRes(u.email, 'first-use')).status, 200);
});

test('AC12: concurrent double-submit of one token succeeds exactly once', async () => {
  const u = await freshUser();
  const token = tokenOf((await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url);
  const rs = await Promise.all(['racepw-1', 'racepw-2', 'racepw-3'].map(password => call(null, 'POST', '/api/auth/reset', { token, password })));
  assert.deepEqual(rs.map(r => r.status).sort(), [200, 400, 400]);
});

test('AC13: short password returns 400 and the token stays usable', async () => {
  const u = await freshUser();
  const token = tokenOf((await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url);
  for (const password of ['12345', '', undefined]) {
    const r = await call(null, 'POST', '/api/auth/reset', { token, password });
    assert.equal(r.status, 400);
    assert.equal(r.data.error, 'Password must be at least 6 characters');
  }
  assert.equal(db.prepare('SELECT used_at FROM password_resets WHERE user_id = ?').get(u.id).used_at, null);
  assert.equal((await loginRes(u.email, u.password)).status, 200, 'password unchanged');
  assert.equal((await call(null, 'POST', '/api/auth/reset', { token, password: '123456' })).status, 200);
});

test('reset check: valid token returns hint and expiry without consuming the token', async () => {
  const u = await freshUser();
  const link = (await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data;
  const token = tokenOf(link.url);
  for (let i = 0; i < 2; i++) {
    const r = await call(null, 'POST', '/api/auth/reset/check', { token });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { valid: true, email_hint: 'u\u2022\u2022\u2022@test.local', expires_at: link.expires_at });
  }
  assert.equal(db.prepare('SELECT used_at FROM password_resets WHERE user_id = ?').get(u.id).used_at, null);
  assert.equal((await call(null, 'POST', '/api/auth/reset', { token, password: 'checked1' })).status, 200);
});

test('inactive user: link can be issued and used, but login stays 401 until reactivated', async () => {
  const u = await freshUser();
  await call(adminT, 'PUT', `/api/users/${u.id}`, { active: false });
  const r = await call(adminT, 'POST', `/api/users/${u.id}/reset-link`);
  assert.equal(r.status, 201);
  assert.equal((await call(null, 'POST', '/api/auth/reset', { token: tokenOf(r.data.url), password: 'inactive1' })).status, 200);
  assert.equal(userRow(u.id).active, 0, 'reset does not reactivate');
  assert.equal((await loginRes(u.email, 'inactive1')).status, 401);
  await call(adminT, 'PUT', `/api/users/${u.id}`, { active: true });
  assert.equal((await loginRes(u.email, 'inactive1')).status, 200);
});

test('migrations are idempotent: re-importing db.js on an existing database is safe', async () => {
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  assert.ok(cols.includes('failed_logins') && cols.includes('locked_until'));
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', "await import('./server/db.js')", '--input-type=module'],
    { env: { ...process.env, LMS_DB: dbFile }, cwd: path.resolve(import.meta.dirname, '..') });
  assert.deepEqual(db.prepare('PRAGMA table_info(users)').all().map(c => c.name), cols);
});
