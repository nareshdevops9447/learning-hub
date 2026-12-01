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

// ================================================================ LMS-10
const INVALID = 'Enter a valid email address';
const userCount = () => db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
const register = (email, extra = {}) => call(null, 'POST', '/api/auth/register', { name: 'Reg', email, password: 'secret1', ...extra });
const createUser = async (email, extra = {}) => {
  adminT ??= await login('admin@lms.local', 'admin123');
  return call(adminT, 'POST', '/api/users', { name: 'New', email, password: 'secret1', ...extra });
};
const ENDPOINTS = [['register', register], ['POST /api/users', createUser]];
const long255 = 'a'.repeat(243) + '@example.com';

test('LMS-10: the 255-character fixture is 255 long and 254 is the limit', () => assert.equal(long255.length, 255));

for (const [ep, create] of ENDPOINTS) {
  for (const [label, email] of [['ana', 'ana'], ['@lms.local', '@lms.local'], ['ana@', 'ana@'], ['ana@lms', 'ana@lms'],
    ['ana @lms.local', 'ana @lms.local'], ['ana@lms .local', 'ana@lms .local'], ['a@b@lms.local', 'a@b@lms.local'],
    ['255 characters', long255], ['the number 5', 5], ['an array', ['ana@lms.local']], ['an object', { e: 'ana@lms.local' }], ['true', true]]) {
    test(`LMS-10 AC1: ${ep} rejects ${label} with 400 and creates no user`, async () => {
      const n = userCount();
      const r = await create(email);
      assert.equal(r.status, 400);
      assert.equal(r.data.error, INVALID);
      assert.equal(userCount(), n);
    });
  }
}

test('LMS-10 AC1: missing, empty or blank email keeps the existing "required" messages', async () => {
  for (const email of [undefined, '', '   ', null]) {
    const n = userCount();
    const r1 = await register(email);
    assert.equal(r1.status, 400);
    assert.equal(r1.data.error, 'Name, email and a password of 6+ characters are required');
    const r2 = await createUser(email);
    assert.equal(r2.status, 400);
    assert.equal(r2.data.error, 'Name, email and password are required');
    assert.equal(userCount(), n);
  }
});

test('LMS-10 AC1: a 254-character address is accepted (boundary)', async () => {
  const e = 'b'.repeat(242) + '@example.com';
  assert.equal(e.length, 254);
  assert.equal((await createUser(e)).status, 201);
});

test('LMS-10 AC2: POST /api/users trims and lower-cases; response and GET /api/users show the stored value', async () => {
  const r = await createUser('  Ana.Silva+x@LMS.Local ');
  assert.equal(r.status, 201);
  assert.equal(r.data.email, 'ana.silva+x@lms.local');
  assert.equal(userRow(r.data.id).email, 'ana.silva+x@lms.local');
  assert.equal((await call(adminT, 'GET', '/api/users')).data.find(x => x.id === r.data.id).email, 'ana.silva+x@lms.local');
  assert.equal((await loginRes('ana.silva+x@lms.local', 'secret1')).status, 200);
});

test('LMS-10 AC2: register trims and lower-cases; response and GET /api/users show the stored value', async () => {
  const r = await register('  Reg.User+y@LMS.Local ');
  assert.equal(r.status, 201);
  assert.equal(r.data.user.email, 'reg.user+y@lms.local');
  assert.ok(r.data.token);
  assert.equal((await call(adminT, 'GET', '/api/users')).data.find(x => x.id === r.data.user.id).email, 'reg.user+y@lms.local');
});

test('LMS-10 AC3: login succeeds with any letter case and surrounding spaces', async () => {
  const u = await freshUser();
  for (const e of [` ${u.email.toUpperCase()} `, u.email.toUpperCase(), `\t${u.email} `]) {
    assert.equal((await loginRes(e, u.password)).status, 200, JSON.stringify(e));
  }
});

test('LMS-10 AC3: lockout counts attempts in any case/spacing against the same account', async () => {
  const u = await freshUser();
  const variants = [u.email, u.email.toUpperCase(), ` ${u.email} `, ` ${u.email.toUpperCase()}`, u.email.replace(/^u/, 'U')];
  for (let i = 0; i < 5; i++) {
    assert.equal((await loginRes(variants[i], 'wrong-password')).status, 401);
    assert.equal(userRow(u.id).failed_logins, i + 1);
  }
  assert.equal((await loginRes(` ${u.email.toUpperCase()} `, u.password)).status, 423);
});

test('LMS-10 AC3: login does not format-check (non-string email is a plain 401)', async () => {
  assert.equal((await loginRes(['x'], 'secret1')).status, 401);
  assert.equal((await loginRes(5, 'secret1')).status, 401);
});

test('LMS-10 AC4: a legacy mixed-case row logs in with any case; same address in another case returns 409', async () => {
  const id = db.prepare(`INSERT INTO users (name, email, password_hash) VALUES ('Legacy', 'Mixed@Case.Test', ?)`)
    .run(userRow((await freshUser()).id).password_hash).lastInsertRowid;
  for (const e of ['Mixed@Case.Test', 'mixed@case.test', ' MIXED@CASE.TEST ']) assert.equal((await loginRes(e, 'secret1')).status, 200, e);
  const n = userCount();
  const r1 = await register('mixed@case.test');
  assert.equal(r1.status, 409);
  assert.equal(r1.data.error, 'Email already registered');
  const r2 = await createUser(' MIXED@case.TEST ');
  assert.equal(r2.status, 409);
  assert.equal(r2.data.error, 'Email already exists');
  assert.equal(userCount(), n);
  assert.equal(userRow(id).email, 'Mixed@Case.Test', 'legacy row not rewritten');
});

test('LMS-10 AC5: duplicates differing only in case or spaces return 409 and create no user', async () => {
  const u = await freshUser();
  const n = userCount();
  for (const e of [u.email.toUpperCase(), `  ${u.email} `, ` ${u.email.toUpperCase()}`]) {
    const r1 = await register(e);
    assert.equal(r1.status, 409, e);
    assert.equal(r1.data.error, 'Email already registered');
    const r2 = await createUser(e);
    assert.equal(r2.status, 409, e);
    assert.equal(r2.data.error, 'Email already exists');
  }
  assert.equal(userCount(), n);
});

test('LMS-10: a UNIQUE violation on the insert (concurrent duplicate) returns 409, not 500', async () => {
  // Simulate the race: a temp trigger inserts the same address just before the API's own INSERT runs.
  db.exec(`CREATE TEMP TRIGGER race_dup BEFORE INSERT ON users WHEN NEW.email = 'race@users.test' AND NEW.name <> 'Racer'
    BEGIN INSERT INTO users (name, email, password_hash) VALUES ('Racer', NEW.email, 'x'); END`);
  try {
    const r1 = await createUser('race@users.test');
    assert.equal(r1.status, 409);
    assert.equal(r1.data.error, 'Email already exists');
    const r2 = await register('Race@Users.Test');
    assert.equal(r2.status, 409);
    assert.equal(r2.data.error, 'Email already registered');
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM users WHERE email = 'race@users.test'`).get().n, 0, 'statement rolled back');
  } finally {
    db.exec('DROP TRIGGER race_dup');
  }
});

test('LMS-10 (m8): reset email hint does not break on a legacy email without "@"', async () => {
  const u = await freshUser();
  db.prepare('UPDATE users SET email = ? WHERE id = ?').run('legacy-no-at', u.id);
  const link = await call(adminT, 'POST', `/api/users/${u.id}/reset-link`);
  assert.equal(link.status, 201);
  const r = await call(null, 'POST', '/api/auth/reset/check', { token: link.data.url.split('/#/reset/')[1] });
  assert.equal(r.status, 200);
  assert.equal(r.data.email_hint, '•••');
  const v = await freshUser();
  const link2 = await call(adminT, 'POST', `/api/users/${v.id}/reset-link`);
  const r2 = await call(null, 'POST', '/api/auth/reset/check', { token: link2.data.url.split('/#/reset/')[1] });
  assert.equal(r2.data.email_hint, `u•••@users.test`, 'normal hint unchanged');
});

test('LMS-10 migration: trims stored emails, leaves colliding rows alone, startup does not throw, re-run is a no-op', async () => {
  const { spawnSync } = await import('node:child_process');
  const ins =db.prepare(`INSERT INTO users (name, email, password_hash) VALUES ('M', ?, 'x')`);
  const pad = ins.run(' pad@x.test ').lastInsertRowid;
  const keep = ins.run('dup@x.test').lastInsertRowid;
  const dup = ins.run(' DUP@x.test').lastInsertRowid;              // would collide with dup@x.test (case-insensitive)
  const twoA = ins.run(' two@x.test').lastInsertRowid;             // two untrimmed variants of the same address
  const twoB = ins.run('TWO@x.test  ').lastInsertRowid;
  const tab = ins.run('\ttab@x.test\r\n').lastInsertRowid;           // QA T4: tab/CR/LF padding, not just spaces
  const mixed = ins.run(' \n mix@x.test\t ').lastInsertRowid;
  const wsDup = ins.run('\tDUP@x.test').lastInsertRowid;             // whitespace variant colliding with dup@x.test
  // Re-import db.js on the same LMS_DB in a child process, as a restart of the server would.
  const runDbJs = () => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', "await import('./server/db.js')"],
    { env: { ...process.env, LMS_DB: dbFile }, cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8' });
  const first = runDbJs();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stderr, /LMS-10: 4 user email\(s\) with surrounding whitespace left untrimmed/);
  assert.doesNotMatch(first.stderr, /x\.test/, 'no addresses logged');
  const ids = [pad, keep, dup, twoA, twoB, tab, mixed, wsDup];
  const emails = () => Object.fromEntries(ids.map(id => [id, userRow(id).email]));
  assert.deepEqual(emails(), { [pad]: 'pad@x.test', [keep]: 'dup@x.test', [dup]: ' DUP@x.test', [twoA]: ' two@x.test', [twoB]: 'TWO@x.test  ',
    [tab]: 'tab@x.test', [mixed]: 'mix@x.test', [wsDup]: '\tDUP@x.test' });
  assert.equal((await loginRes(' TAB@x.test ', 'x')).status, 401, 'trimmed legacy row is found by login (wrong password, not unknown)');
  assert.equal(userRow(tab).failed_logins, 1);
  const snapshot = emails();
  assert.equal(runDbJs().status, 0);
  assert.deepEqual(emails(), snapshot, 're-run is a no-op');
  db.prepare(`DELETE FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).run(...ids);
});
