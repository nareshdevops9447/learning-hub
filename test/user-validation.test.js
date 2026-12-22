// User create/edit validation: LMS-17 (password minimum on POST /api/users) and LMS-25 (role allow-list). Run: npm test
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-uservalid-')), 'test.db');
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

const REQUIRED = 'Name, email and password are required';
const EMAIL = 'Enter a valid email address';
const PASSWORD = 'Password must be at least 6 characters';
const ROLE = 'Role must be learner, instructor, manager or admin';
let seq = 0;
const freshEmail = () => `uv${++seq}@valid.test`;
const usersWith = (email) => db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get(email).n;
const create = (body, token = adminT) => call(token, 'POST', '/api/users', body);
const userRow = (id) => ({ ...db.prepare('SELECT name, role, department, password_hash FROM users WHERE id = ?').get(id) });
async function newUser(extra = {}) {
  const email = freshEmail();
  const r = await create({ name: 'Valid User', email, password: 'secret1', ...extra });
  assert.equal(r.status, 201);
  return { ...r.data, email };
}

describe('LMS-17', () => {
  for (const [label, password] of [['"12345"', '12345'], ['123456 (number)', 123456], ['true', true], ['["abcdef"]', ['abcdef']],
    ['{}', {}], ['0', 0], ['false', false]]) {
    test(`AC1: POST /api/users with password ${label} returns 400 and creates no user`, async () => {
      const email = freshEmail();
      const r = await create({ name: 'Short', email, password });
      assert.deepEqual([r.status, r.data.error], [400, PASSWORD]);
      assert.equal(usersWith(email), 0);
    });
  }

  test('AC2: a password of exactly 6 characters creates the user, who can log in', async () => {
    const email = freshEmail();
    const r = await create({ name: 'Six', email, password: 'abcdef' });
    assert.equal(r.status, 201);
    assert.ok(await login(email, 'abcdef'));
  });

  for (const [label, extra] of [['omitted', {}], ['null', { password: null }], ['""', { password: '' }]]) {
    test(`AC3: password ${label} keeps the "required" message`, async () => {
      const email = freshEmail();
      const r = await create({ name: 'Missing', email, ...extra });
      assert.deepEqual([r.status, r.data.error], [400, REQUIRED]);
      assert.equal(usersWith(email), 0);
    });
  }
});

describe('LMS-25', () => {
  const BAD_ROLES = [['"root"', 'root'], ['"Admin"', 'Admin'], ['5', 5], ['null', null], ['[]', []], ['""', ''], ['{}', {}], ['true', true]];

  for (const [label, role] of BAD_ROLES) {
    test(`AC1: POST /api/users with role ${label} returns 400 and creates no user`, async () => {
      const email = freshEmail();
      const r = await create({ name: 'Bad role', email, password: 'secret1', role });
      assert.deepEqual([r.status, r.data.error], [400, ROLE]);
      assert.equal(usersWith(email), 0);
    });

    test(`AC1: PUT /api/users/:id with role ${label} returns 400 and saves no field of the body`, async () => {
      const u = await newUser({ department: 'Ops' });
      const before = userRow(u.id);
      const r = await call(adminT, 'PUT', `/api/users/${u.id}`, { name: 'Changed', department: 'Changed', password: 'newpass1', role });
      assert.deepEqual([r.status, r.data.error], [400, ROLE]);
      assert.deepEqual(userRow(u.id), before);
      assert.ok(await login(u.email, 'secret1'), 'password unchanged');
    });
  }

  test('AC2: every valid role is accepted on create and edit; omitted means learner on create and unchanged on edit', async () => {
    for (const role of ['learner', 'instructor', 'manager', 'admin']) {
      const u = await newUser({ role });
      assert.equal(u.role, role);
      assert.equal(userRow(u.id).role, role);
    }
    const plain = await newUser();
    assert.equal(plain.role, 'learner');
    assert.equal((await call(adminT, 'PUT', `/api/users/${plain.id}`, { role: 'manager' })).status, 200);
    assert.equal(userRow(plain.id).role, 'manager');
    assert.equal((await call(adminT, 'PUT', `/api/users/${plain.id}`, { name: 'Renamed' })).status, 200);
    assert.deepEqual([userRow(plain.id).name, userRow(plain.id).role], ['Renamed', 'manager']);
  });

  test('AC2: instructor, manager and learner still get 403 on both routes', async () => {
    const target = await newUser();
    for (const [email, password] of [['instructor@lms.local', 'instructor123'], ['manager@lms.local', 'manager123'], ['learner@lms.local', 'learner123']]) {
      const t = await login(email, password);
      const email2 = freshEmail();
      assert.equal((await create({ name: 'X', email: email2, password: 'secret1', role: 'admin' }, t)).status, 403, email);
      assert.equal((await call(t, 'PUT', `/api/users/${target.id}`, { role: 'admin' })).status, 403, email);
      assert.equal(usersWith(email2), 0);
    }
    assert.equal(userRow(target.id).role, 'learner');
  });

  test('AC4: POST returns the first failing check in order: required, email, password, role, then 409 duplicate', async () => {
    const taken = (await newUser()).email;
    const cases = [
      [{ email: 'bad', password: '1', role: 'x' }, 400, REQUIRED],
      [{ name: 'N', email: 'bad', password: '1', role: 'x' }, 400, EMAIL],
      [{ name: 'N', email: taken, password: '1', role: 'x' }, 400, PASSWORD],
      [{ name: 'N', email: freshEmail(), password: 12345678, role: 'x' }, 400, PASSWORD],
      [{ name: 'N', email: taken, password: 'secret1', role: 'x' }, 400, ROLE],
      [{ name: 'N', email: taken.toUpperCase(), password: 'secret1', role: 'admin' }, 409, 'Email already exists'],
    ];
    const total = () => db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
    const before = total();
    for (const [body, status, error] of cases) {
      const r = await create(body);
      assert.deepEqual([r.status, r.data.error], [status, error], JSON.stringify(body));
    }
    assert.equal(total(), before, 'nothing saved');
  });

  test('AC4: PUT returns the password error before the role error, and saves nothing on either', async () => {
    const u = await newUser();
    const before = userRow(u.id);
    for (const [body, error] of [[{ name: 'Changed', password: '1', role: 'x' }, PASSWORD], [{ name: 'Changed', password: 'newpass1', role: 'x' }, ROLE]]) {
      const r = await call(adminT, 'PUT', `/api/users/${u.id}`, body);
      assert.deepEqual([r.status, r.data.error], [400, error]);
      assert.deepEqual(userRow(u.id), before);
    }
  });
});

describe('LMS-19', () => {
  const BLANK = [['six spaces', '      '], ['six tabs', '\t\t\t\t\t\t'], ['a mix', ' \t \n  '], ['six NBSP', '\u00a0'.repeat(6)]];
  const REGISTER = 'Name, email and a password of 6+ characters are required';
  const resetToken = async (u) => (await call(adminT, 'POST', `/api/users/${u.id}/reset-link`)).data.url.split('#/reset/')[1];

  for (const [label, pw] of BLANK) {
    test(`AC1: a whitespace-only password (${label}) is refused on all four routes and nothing is saved`, async () => {
      const regEmail = freshEmail();
      const reg = await call(null, 'POST', '/api/auth/register', { name: 'Blank', email: regEmail, password: pw });
      assert.deepEqual([reg.status, reg.data.error], [400, REGISTER], 'register');
      assert.equal(usersWith(regEmail), 0);

      const newEmail = freshEmail();
      const created = await create({ name: 'Blank', email: newEmail, password: pw });
      assert.deepEqual([created.status, created.data.error], [400, PASSWORD], 'POST /api/users');
      assert.equal(usersWith(newEmail), 0);

      const u = await newUser();
      const before = userRow(u.id);
      const put = await call(adminT, 'PUT', `/api/users/${u.id}`, { name: 'Changed', password: pw });
      assert.deepEqual([put.status, put.data.error], [400, PASSWORD], 'PUT /api/users/:id');
      assert.deepEqual(userRow(u.id), before);

      const token = await resetToken(u);
      const reset = await call(null, 'POST', '/api/auth/reset', { token, password: pw });
      assert.deepEqual([reset.status, reset.data.error], [400, PASSWORD], 'reset');
      assert.deepEqual(userRow(u.id), before);
      assert.equal((await call(null, 'POST', '/api/auth/reset/check', { token })).status, 200, 'the token stays usable');
      assert.ok(await login(u.email, 'secret1'));
    });
  }

  test('AC1 (accepted side effect): register and reset now refuse a non-string password instead of coercing it', async () => {
    const regEmail = freshEmail();
    const reg = await call(null, 'POST', '/api/auth/register', { name: 'Num', email: regEmail, password: 123456 });
    assert.deepEqual([reg.status, reg.data.error], [400, REGISTER]);
    assert.equal(usersWith(regEmail), 0);
    const u = await newUser();
    const token = await resetToken(u);
    const reset = await call(null, 'POST', '/api/auth/reset', { token, password: 123456 });
    assert.deepEqual([reset.status, reset.data.error], [400, PASSWORD]);
    assert.equal((await call(null, 'POST', '/api/auth/reset/check', { token })).status, 200);
  });

  test('AC2: surrounding spaces are kept exactly as sent on all four routes (login needs the same spaces)', async () => {
    const pw = ' abc def ';
    const expectExact = async (email, password) => {
      assert.ok(await login(email, password), `login with ${JSON.stringify(password)}`);
      assert.equal((await call(null, 'POST', '/api/auth/login', { email, password: password.trim() })).status, 401, 'trimmed password refused');
    };
    const regEmail = freshEmail();
    assert.equal((await call(null, 'POST', '/api/auth/register', { name: 'Spaces', email: regEmail, password: pw })).status, 201);
    await expectExact(regEmail, pw);

    const created = await newUser({ password: pw });
    await expectExact(created.email, pw);

    const edited = await newUser();
    assert.equal((await call(adminT, 'PUT', `/api/users/${edited.id}`, { password: '  edited pw  ' })).status, 200);
    await expectExact(edited.email, '  edited pw  ');

    const reset = await newUser();
    assert.equal((await call(null, 'POST', '/api/auth/reset', { token: await resetToken(reset), password: '\treset pw ' })).status, 200);
    await expectExact(reset.email, '\treset pw ');
  });
});
