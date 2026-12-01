// LMS-1 AC1: GET /api/health (no auth; 200 when the DB answers, 503 when it does not). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LMS_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-health-')), 'test.db');
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

test('AC1: GET /api/health without auth returns 200 {status:"ok", db:"ok"}, uncached', async () => {
  const res = await fetch(base + '/api/health');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { status: 'ok', db: 'ok' });
});

test('health ignores a bad or expired Authorization header (no auth involved)', async () => {
  const res = await fetch(base + '/api/health', { headers: { Authorization: 'Bearer not-a-real-token' } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok', db: 'ok' });
});

test('a trailing slash also routes; other methods are 404', async () => {
  assert.equal((await fetch(base + '/api/health/')).status, 200);
  assert.equal((await fetch(base + '/api/health', { method: 'POST' })).status, 404);
});

// Must run last: it closes this process's DB (each test file has its own process and temp DB).
test('when the DB query fails, health returns 503 {status:"error", db:"error"} without logging a stack', async () => {
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a);
  try {
    db.close();
    const res = await fetch(base + '/api/health');
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { status: 'error', db: 'error' });
  } finally { console.error = orig; }
  assert.deepEqual(errors, [], 'no stack logged per probe');
});
