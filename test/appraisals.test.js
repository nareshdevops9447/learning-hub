// Appraisal visibility tests (BUG-1: manager's draft must not leak to the employee). Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;
const DRAFT = ['manager_ratings', 'manager_comments', 'goals', 'overall_rating'];

test('BUG-1: employee never sees the manager draft (list, detail, PUT) until completed; manager/admin always do', async () => {
  const l = await login('learner@lms.local', 'learner123');
  const m = await login('manager@lms.local', 'manager123');
  const a = await login('admin@lms.local', 'admin123');
  const comps = (await call(l, 'GET', '/api/competencies')).data;
  const id = (await call(l, 'GET', '/api/appraisals')).data[0].id;
  const fromList = async (t) => (await call(t, 'GET', '/api/appraisals')).data.find(x => x.id === id);
  const assertHidden = (obj, where) => { for (const k of DRAFT) if (k in obj) assert.equal(obj[k], null, `${where}: ${k} hidden`); };

  // Manager drafts while the employee is still in self_review.
  let r = await call(m, 'PUT', `/api/appraisals/${id}`, { manager_ratings: Object.fromEntries(comps.map(c => [c.id, 2])), manager_comments: 'Draft', goals: 'Draft goal' });
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'self_review');
  assert.equal(r.data.overall_rating, 2, 'manager sees own draft overall');
  assertHidden(await fromList(l), 'list in self_review');
  assertHidden((await call(l, 'GET', `/api/appraisals/${id}`)).data, 'detail in self_review');

  // Employee's own PUT response must not echo the draft either.
  r = await call(l, 'PUT', `/api/appraisals/${id}`, { self_ratings: Object.fromEntries(comps.map(c => [c.id, 4])), submit: true });
  assert.equal(r.data.status, 'manager_review');
  assertHidden(r.data, 'employee PUT response');

  // manager_review: still hidden for the employee, visible to manager and admin.
  r = await call(m, 'PUT', `/api/appraisals/${id}`, { manager_ratings: Object.fromEntries(comps.map((c, i) => [c.id, i % 2 ? 1 : 2])) });
  const draftOverall = r.data.overall_rating;
  assert.ok(draftOverall != null);
  const leoRow = await fromList(l);
  assert.equal(leoRow.status, 'manager_review');
  assertHidden(leoRow, 'list in manager_review');
  assertHidden((await call(l, 'GET', `/api/appraisals/${id}`)).data, 'detail in manager_review');
  assert.equal((await fromList(m)).overall_rating, draftOverall, 'reviewer sees draft overall in list');
  assert.equal((await fromList(a)).overall_rating, draftOverall, 'admin sees draft overall in list');
  assert.equal((await call(a, 'GET', `/api/appraisals/${id}`)).data.manager_comments, 'Draft', 'admin sees draft in detail');

  // completed: now the employee sees everything.
  r = await call(m, 'PUT', `/api/appraisals/${id}`, { complete: true, goals: 'Lead a project' });
  assert.equal(r.data.status, 'completed');
  assert.equal((await fromList(l)).overall_rating, r.data.overall_rating, 'employee sees overall in list once completed');
  const detail = (await call(l, 'GET', `/api/appraisals/${id}`)).data;
  assert.equal(detail.overall_rating, r.data.overall_rating);
  assert.equal(detail.goals, 'Lead a project');
  assert.equal(detail.manager_comments, 'Draft');
  assert.ok(detail.manager_ratings);

  // acknowledged: still visible.
  r = await call(l, 'PUT', `/api/appraisals/${id}`, { acknowledge: true });
  assert.equal(r.data.status, 'acknowledged');
  assert.equal(r.data.overall_rating, detail.overall_rating);
  assert.equal((await fromList(l)).overall_rating, detail.overall_rating);
});
