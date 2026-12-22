// Q3: lesson video/attachment URLs and course thumbnails accept only http(s) addresses or same-origin paths. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LMS_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-url-')), 'test.db');
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
let base, adminT, learnerT, mod;
async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => (await call(null, 'POST', '/api/auth/login', { email, password })).data.token;
before(async () => {
  await new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }));
  adminT = await login('admin@lms.local', 'admin123');
  learnerT = await login('learner@lms.local', 'learner123');
  const c = (await call(adminT, 'POST', '/api/courses', { title: 'URLs', published: true })).data.id;
  mod = (await call(adminT, 'POST', `/api/courses/${c}/modules`, { title: 'M' })).data.id;
});
after(() => server.close());

const MSG = { video_url: 'Video URL must be an http(s) address or a path starting with /',
  attachment_url: 'Attachment URL must be an http(s) address or a path starting with /',
  thumbnail_url: 'Thumbnail URL must be an http(s) address or a path starting with /' };
const BAD = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'java\nscript:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>1</script>',
  'vbscript:msgbox(1)', 'blob:http://x/1', 'file:///etc/passwd', '//evil.example/x.mp4', '/\\evil.example', '/a\\b', '/a b', '/a\tb', '/a\u0000b', 'relative/path.mp4',
  'http://user:pw@example.com/x', 'https://@example.com/x', 'http://', 'http:///x', 'ftp://example.com/x', 'http:example.com', ' http://example.com', 'http://exa mple.com',
  'https://example.com/' + 'a'.repeat(2048), 5, true, {}, ['/x'], 'x'.repeat(10)];
const GOOD = ['/uploads/abc.mp4', '/demo/hazards.mp4', '/uploads/a%20b.pdf', 'http://example.com/v.mp4', 'https://cdn.example.com:8443/a/b.mp4?x=1#t', 'HTTPS://EXAMPLE.COM/x'];
const MAXLEN = 'https://example.com/' + 'a'.repeat(2048 - 20);

const lessonBody = (field, v, extra = {}) => ({ title: 'L', type: field === 'attachment_url' ? 'pdf' : 'video', duration_sec: field === 'attachment_url' ? 0 : 30, [field]: v, ...extra });
const lessonCount = () => db.prepare('SELECT COUNT(*) AS n FROM lessons').get().n;
const lessonRow = (id) => db.prepare('SELECT * FROM lessons WHERE id = ?').get(id);

for (const field of ['video_url', 'attachment_url']) {
  test(`lesson create: ${field} hostile and malformed values are a 400 and nothing is saved`, async () => {
    const n = lessonCount();
    for (const v of BAD) {
      const r = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, lessonBody(field, v));
      assert.equal(r.status, 400, JSON.stringify(v).slice(0, 60));
      assert.equal(r.data.error, MSG[field]);
    }
    assert.equal(lessonCount(), n);
  });
  test(`lesson create: ${field} accepts http(s) and same-origin paths (incl. the 2048 limit); empty or null clears`, async () => {
    for (const v of [...GOOD, MAXLEN]) {
      const r = await call(adminT, 'POST', `/api/modules/${mod}/lessons`, lessonBody(field, v));
      assert.equal(r.status, 201, v.slice(0, 60));
      assert.equal(r.data[field], v);
    }
    for (const v of ['', null]) assert.equal((await call(adminT, 'POST', `/api/modules/${mod}/lessons`, lessonBody(field, v))).data[field], null);
    const omitted = lessonBody(field, 1); delete omitted[field];
    assert.equal((await call(adminT, 'POST', `/api/modules/${mod}/lessons`, omitted)).data[field], null);
  });
  test(`lesson update: ${field} is validated, a failure saves nothing, a good value and a clear work`, async () => {
    const l = (await call(adminT, 'POST', `/api/modules/${mod}/lessons`, lessonBody(field, '/uploads/ok.mp4'))).data;
    const snap = lessonRow(l.id);
    for (const v of BAD) {
      const r = await call(adminT, 'PUT', `/api/lessons/${l.id}`, { title: 'Changed', [field]: v });
      assert.equal(r.status, 400, JSON.stringify(v).slice(0, 60));
      assert.equal(r.data.error, MSG[field]);
      assert.deepEqual(lessonRow(l.id), snap);
    }
    assert.equal((await call(adminT, 'PUT', `/api/lessons/${l.id}`, { [field]: 'https://example.com/n.mp4' })).data[field], 'https://example.com/n.mp4');
    assert.equal((await call(adminT, 'PUT', `/api/lessons/${l.id}`, { title: 'only title' })).data[field], 'https://example.com/n.mp4', 'omitted keeps the value');
    assert.equal((await call(adminT, 'PUT', `/api/lessons/${l.id}`, { [field]: '' })).data[field], null);
  });
}

test('lesson update: a stored legacy bad URL is left alone by an edit that does not send it', async () => {
  const l = (await call(adminT, 'POST', `/api/modules/${mod}/lessons`, lessonBody('video_url', '/uploads/ok.mp4'))).data;
  db.prepare('UPDATE lessons SET video_url = ? WHERE id = ?').run('javascript:legacy()', l.id);
  const r = await call(adminT, 'PUT', `/api/lessons/${l.id}`, { title: 'Renamed' });
  assert.equal(r.status, 200);
  assert.equal(r.data.video_url, 'javascript:legacy()');
});

test('error order on lessons: type, then duration (LMS-16), then video_url, then attachment_url', async () => {
  const p = (b) => call(adminT, 'POST', `/api/modules/${mod}/lessons`, b);
  assert.equal((await p({ type: 'zip', video_url: 'javascript:1', attachment_url: 'javascript:1', duration_sec: 0 })).data.error, 'Lesson type must be video, text or pdf');
  assert.equal((await p({ type: 'video', video_url: 'javascript:1', duration_sec: 0 })).data.error, 'Video lessons need a duration (duration_sec > 0)');
  assert.equal((await p({ type: 'video', duration_sec: 10, video_url: 'javascript:1', attachment_url: 'javascript:1' })).data.error, MSG.video_url);
  assert.equal((await p({ type: 'video', duration_sec: 10, video_url: '/ok', attachment_url: 'javascript:1' })).data.error, MSG.attachment_url);
});

test('course create and update: thumbnail_url is validated, cleared by empty or null, and a failure saves nothing', async () => {
  const n = db.prepare('SELECT COUNT(*) AS n FROM courses').get().n;
  for (const v of [...BAD, `/x.png');background:url(//evil/x`, '/x.png")}</style><script>1</script>']) {
    const r = await call(adminT, 'POST', '/api/courses', { title: 'T', thumbnail_url: v });
    assert.equal(r.status, 400, JSON.stringify(v).slice(0, 60));
    assert.equal(r.data.error, MSG.thumbnail_url);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM courses').get().n, n);
  const c = (await call(adminT, 'POST', '/api/courses', { title: 'T', thumbnail_url: '/uploads/t.png' })).data;
  assert.equal(c.thumbnail_url, '/uploads/t.png');
  assert.equal((await call(adminT, 'POST', '/api/courses', { title: 'T' })).data.thumbnail_url, '');
  for (const v of BAD) {
    const r = await call(adminT, 'PUT', `/api/courses/${c.id}`, { title: 'Changed', thumbnail_url: v });
    assert.equal(r.status, 400); assert.equal(r.data.error, MSG.thumbnail_url);
  }
  assert.deepEqual({ ...db.prepare('SELECT title, thumbnail_url FROM courses WHERE id = ?').get(c.id) }, { title: 'T', thumbnail_url: '/uploads/t.png' });
  assert.equal((await call(adminT, 'PUT', `/api/courses/${c.id}`, { thumbnail_url: 'https://example.com/t.png' })).data.thumbnail_url, 'https://example.com/t.png');
  assert.equal((await call(adminT, 'PUT', `/api/courses/${c.id}`, { title: 'Only title' })).data.thumbnail_url, 'https://example.com/t.png');
  for (const v of ['', null]) {
    await call(adminT, 'PUT', `/api/courses/${c.id}`, { thumbnail_url: 'https://example.com/t.png' });
    assert.equal((await call(adminT, 'PUT', `/api/courses/${c.id}`, { thumbnail_url: v })).data.thumbnail_url, '');
  }
});

test('learners still get 403 before any validation', async () => {
  assert.equal((await call(learnerT, 'POST', `/api/modules/${mod}/lessons`, lessonBody('video_url', 'javascript:1'))).status, 403);
  assert.equal((await call(learnerT, 'POST', '/api/courses', { title: 'x', thumbnail_url: 'javascript:1' })).status, 403);
  assert.equal((await call(learnerT, 'PUT', '/api/courses/1', { thumbnail_url: 'javascript:1' })).status, 403);
});
