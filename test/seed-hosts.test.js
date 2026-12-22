// LMS-42: the demo seed is self-hosted (no external host) and its clips are long enough. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LMS_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-seedhosts-')), 'test.db');
const { server } = await import('../server/server.js');
const { db } = await import('../server/db.js');
const PUBLIC = path.resolve(import.meta.dirname, '..', 'public');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

// Length in seconds from the moov/mvhd box (timescale + duration), plain JS, no ffprobe.
function mp4Seconds(buf) {
  const find = (start, end, type) => {
    for (let o = start; o + 8 <= end;) {
      let size = buf.readUInt32BE(o);
      if (size === 1) size = Number(buf.readBigUInt64BE(o + 8));
      if (size < 8) break;
      if (buf.toString('latin1', o + 4, o + 8) === type) return [o, o + size];
      o += size;
    }
    return null;
  };
  const moov = find(0, buf.length, 'moov'); assert.ok(moov, 'moov box');
  const mvhd = find(moov[0] + 8, moov[1], 'mvhd'); assert.ok(mvhd, 'mvhd box');
  const b = mvhd[0] + 8, v = buf[b];
  const timescale = buf.readUInt32BE(b + (v === 1 ? 20 : 12));
  const duration = v === 1 ? Number(buf.readBigUInt64BE(b + 24)) : buf.readUInt32BE(b + 16);
  return duration / timescale;
}

const videos = () => db.prepare("SELECT title, video_url, duration_sec FROM lessons WHERE type = 'video'").all();

test('AC1: no seeded text field in any content table holds an absolute http(s) or protocol-relative URL', () => {
  for (const t of ['courses', 'modules', 'lessons', 'quizzes', 'questions']) {
    for (const row of db.prepare(`SELECT * FROM ${t}`).all()) {
      for (const [k, v] of Object.entries(row)) {
        if (typeof v === 'string') assert.doesNotMatch(v, /(https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}|googleapis|youtube/i, `${t}.${k}: ${v}`);
      }
    }
  }
});

test('AC1/AC2: every seeded video lesson points at a same-origin clip that exists and is long enough', () => {
  const rows = videos();
  assert.equal(rows.length, 4);
  for (const l of rows) {
    assert.match(l.video_url, /^\/demo\/[a-z-]+\.mp4$/, l.title);
    const file = path.join(PUBLIC, l.video_url);
    assert.ok(fs.existsSync(file), file);
    const secs = mp4Seconds(fs.readFileSync(file));
    assert.ok(secs >= l.duration_sec, `${l.title}: clip ${secs}s < duration_sec ${l.duration_sec}`);
  }
  assert.ok(rows.reduce((n, l) => n + fs.statSync(path.join(PUBLIC, l.video_url)).size, 0) < 1024 * 1024, 'clips under 1 MB in total');
});

test('every seeded clip is served with HTTP Range (206) so seeking works', async () => {
  for (const l of videos()) {
    const res = await fetch(base + l.video_url, { headers: { Range: 'bytes=0-99' } });
    assert.equal(res.status, 206, l.video_url);
    assert.match(res.headers.get('content-range'), /^bytes 0-99\/\d+$/);
    assert.equal((await res.arrayBuffer()).byteLength, 100);
  }
});
