// LMS HTTP server — zero dependencies (node:http + node:sqlite).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db, tx, hashPassword, verifyPassword } from './db.js';
import { getNotifications } from './notifications.js';
import { mountPaths, issuePathCertificates, onCourseChanged, listPathCertificates, verifyPathCertificate } from './paths.js';
import { drawCountError, drawIds, pickQuestions } from './quiz-draw.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const UPLOADS = path.join(ROOT, 'uploads');
const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD = 500 * 1024 * 1024; // 500 MB
const VIDEO_COMPLETE_RATIO = 0.9;      // must really watch 90% of a video
fs.mkdirSync(UPLOADS, { recursive: true });

// ======================================================================
// Tiny router
// ======================================================================
const routes = [];
function route(method, pattern, ...handlers) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, re, keys, handlers });
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
async function readJson(req) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 2e6) fail(413, 'Body too large'); chunks.push(c); }
  if (!chunks.length) return {};
  let b;
  try { b = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail(400, 'Invalid JSON'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) fail(400, 'Invalid JSON'); // every route expects an object body
  return b;
}

// ======================================================================
// Auth middleware
// ======================================================================
function authenticate(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) fail(401, 'Not signed in');
  const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > datetime('now') AND u.active = 1`).get(token);
  if (!row) fail(401, 'Session expired');
  req.user = publicUser(row); req.token = token;
}
const auth = (req) => authenticate(req);
const roles = (...allowed) => (req) => { authenticate(req); if (!allowed.includes(req.user.role)) fail(403, 'Forbidden'); };
const STAFF = ['admin', 'instructor'];
const isStaff = (u) => STAFF.includes(u.role);
const publicUser = (u) => { if (!u) return u; const { password_hash, failed_logins, locked_until, ...rest } = u; return rest; };

// ======================================================================
// Domain logic: course outline, locking & progress
// ======================================================================
const sqlTime = (t) => new Date(String(t).replace(' ', 'T') + 'Z').getTime();
const parse = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };

function getCourse(id) {
  const c = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  if (!c) fail(404, 'Course not found');
  return c;
}
function getEnrollment(userId, courseId) {
  return db.prepare('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?').get(userId, courseId);
}

/** Ordered list of learning items (lessons then quizzes per module) with the user's status. */
function courseItems(courseId, userId) {
  const modules = db.prepare('SELECT * FROM modules WHERE course_id = ? ORDER BY position, id').all(courseId);
  const lessonStmt = db.prepare(`SELECT l.*, lp.completed, lp.last_position, lp.watched_seconds, lp.duration AS watched_duration
    FROM lessons l LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = ?
    WHERE l.module_id = ? ORDER BY l.position, l.id`);
  const quizStmt = db.prepare(`SELECT q.*,
      (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count,
      (SELECT MAX(score) FROM quiz_attempts WHERE quiz_id = q.id AND user_id = ? AND submitted_at IS NOT NULL) AS best_score,
      (SELECT MAX(passed) FROM quiz_attempts WHERE quiz_id = q.id AND user_id = ? AND submitted_at IS NOT NULL) AS passed,
      (SELECT COUNT(*) FROM quiz_attempts WHERE quiz_id = q.id AND user_id = ? AND submitted_at IS NOT NULL) AS attempts_used
    FROM quizzes q WHERE q.module_id = ? ORDER BY q.position, q.id`);
  const flat = [];
  for (const m of modules) {
    m.lessons = lessonStmt.all(userId, m.id).map(l => ({ ...l, kind: 'lesson', completed: !!l.completed }));
    m.quizzes = quizStmt.all(userId, userId, userId, m.id).map(q => ({ ...q, kind: 'quiz', completed: !!q.passed, passed: !!q.passed }));
    flat.push(...m.lessons, ...m.quizzes);
  }
  return { modules, flat };
}

function applyLocks(course, flat, bypass) {
  let prevDone = true;
  for (const it of flat) {
    it.locked = !bypass && course.sequential && !prevDone;
    prevDone = prevDone && it.completed;
  }
}

/** Recalculate a user's progress % for a course, issue certificate at 100%. */
function recomputeProgress(userId, courseId) {
  const enr = getEnrollment(userId, courseId);
  if (!enr) return null;
  const { flat } = courseItems(courseId, userId);
  const done = flat.filter(i => i.completed).length;
  const pct = flat.length ? Math.round((done / flat.length) * 100) : 0;
  const completedAt = pct === 100 ? (enr.completed_at || new Date().toISOString()) : null;
  db.prepare(`UPDATE enrollments SET progress = ?, completed_at = ?, last_activity_at = datetime('now') WHERE id = ?`)
    .run(pct, completedAt, enr.id);
  if (pct === 100) {
    db.prepare('INSERT OR IGNORE INTO certificates (user_id, course_id, code) VALUES (?,?,?)')
      .run(userId, courseId, crypto.randomBytes(6).toString('hex').toUpperCase());
    issuePathCertificates(userId, courseId); // LMS-5b: same transaction as the completion (callers wrap this in tx)
  }
  return { progress: pct, completed: done, total: flat.length, completed_at: completedAt };
}

/** Find an item, verify enrollment & lock state for a learner. Returns { course, item }. */
function accessItem(user, kind, id) {
  const table = kind === 'lesson' ? 'lessons' : 'quizzes';
  const row = db.prepare(`SELECT x.id, m.course_id FROM ${table} x JOIN modules m ON m.id = x.module_id WHERE x.id = ?`).get(id);
  if (!row) fail(404, `${kind} not found`);
  const course = getCourse(row.course_id);
  const staff = isStaff(user);
  if (!staff) {
    if (!course.published) fail(404, 'Course not available');
    if (!getEnrollment(user.id, course.id)) fail(403, 'Enroll in this course first');
  }
  const { flat } = courseItems(course.id, user.id);
  applyLocks(course, flat, staff);
  const item = flat.find(i => i.kind === kind && i.id === Number(id));
  if (item.locked) fail(423, 'Complete the previous items first');
  return { course, item, flat };
}

function learningSummary(userId) {
  const courses = db.prepare(`SELECT c.title, e.progress, e.completed_at, e.due_date FROM enrollments e
    JOIN courses c ON c.id = e.course_id WHERE e.user_id = ?`).all(userId);
  const quiz = db.prepare(`SELECT AVG(best) AS avg_score, COUNT(*) AS quizzes FROM
    (SELECT MAX(score) AS best FROM quiz_attempts WHERE user_id = ? AND submitted_at IS NOT NULL GROUP BY quiz_id)`).get(userId);
  const watched = db.prepare('SELECT COALESCE(SUM(watched_seconds),0) AS s FROM lesson_progress WHERE user_id = ?').get(userId).s;
  return {
    enrolled: courses.length,
    completed: courses.filter(c => c.completed_at).length,
    overdue: courses.filter(c => !c.completed_at && c.due_date && c.due_date < new Date().toISOString().slice(0, 10)).length,
    avg_quiz_score: quiz.avg_score == null ? null : Math.round(quiz.avg_score),
    quizzes_taken: quiz.quizzes,
    watch_minutes: Math.round(watched / 60),
    courses,
  };
}

// ======================================================================
// Routes: auth
// ======================================================================
function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))`).run(token, userId);
  return token;
}
// LMS-1: liveness + DB probe, no auth. A failed probe returns 503 without logging a stack per call.
route('GET', '/api/health', (req, res) => {
  try { db.prepare('SELECT 1 AS ok').get(); } catch { return send(res, 503, { status: 'error', db: 'error' }); }
  send(res, 200, { status: 'ok', db: 'ok' });
});

// LMS-7 / ADR-0003: lockout and admin-issued reset links.
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const RESET_TTL_HOURS = 24;
const INVALID_RESET = 'Invalid or expired reset link';
const TOKEN_RE = /^[0-9a-f]{64}$/;
const sha256hex = (s) => crypto.createHash('sha256').update(s).digest('hex');
const isoTime = (t) => (t == null ? null : new Date(sqlTime(t)).toISOString());

route('POST', '/api/auth/login', async (req, res) => {
  const { email, password } = await readJson(req);
  const u = db.prepare(`SELECT *, (locked_until IS NOT NULL AND locked_until > datetime('now')) AS is_locked
    FROM users WHERE email = ? AND active = 1`).get(typeof email === 'string' ? email.trim() : ''); // NOCASE column: any letter case
  if (!u) fail(401, 'Invalid email or password');
  if (u.is_locked) {
    // Locked: do not verify the password, count the attempt or extend the lock.
    return send(res, 423, { error: 'Account locked. Try again later or ask your administrator to reset your password.', locked_until: isoTime(u.locked_until) });
  }
  if (u.locked_until) db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(u.id); // expired lock: start fresh
  if (!verifyPassword(String(password || ''), u.password_hash)) {
    // One atomic statement so concurrent bad logins cannot skip the threshold.
    db.prepare(`UPDATE users SET failed_logins = failed_logins + 1,
      locked_until = CASE WHEN failed_logins + 1 >= ? THEN datetime('now', ?) ELSE NULL END WHERE id = ?`)
      .run(MAX_FAILED_LOGINS, `+${LOCK_MINUTES} minutes`, u.id);
    fail(401, 'Invalid email or password');
  }
  db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(u.id);
  const { is_locked, ...user } = u;
  send(res, 200, { token: createSession(u.id), user: publicUser(user) });
});

/** A valid (unused, unexpired, well-formed) reset row for this token, or undefined. */
function findReset(token) {
  token = String(token ?? '');
  if (!TOKEN_RE.test(token)) return undefined;
  return db.prepare(`SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')`).get(sha256hex(token));
}
const emailHint = (email) => {
  const at = email.lastIndexOf('@');
  return at < 1 ? '\u2022\u2022\u2022' : `${email[0]}\u2022\u2022\u2022${email.slice(at)}`; // legacy rows without a local part or '@'
};

// LMS-10: email rule. Normalise on write only; users.email is COLLATE NOCASE, so lookups are already case-insensitive.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVALID_EMAIL = 'Enter a valid email address';
/** Absent, falsy or blank after trimming: keeps the route's existing "required" message. */
// LMS-17/19: a string of 6+ characters that is not only whitespace. Never trimmed: it is hashed exactly as sent.
// Used by register, reset, POST /api/users and PUT /api/users/:id.
const passwordOk = (p) => typeof p === 'string' && p.length >= 6 && /\S/.test(p);
// LMS-25: role allow-list, case-sensitive, no coercion (the users.role CHECK stays as a backstop).
const ROLES = ['learner', 'instructor', 'manager', 'admin'];
const roleOk = (r) => typeof r === 'string' && ROLES.includes(r);
const ROLE_MSG = 'Role must be learner, instructor, manager or admin';
const missingEmail = (v) => !v || (typeof v === 'string' && !v.trim());
/** Trimmed, ASCII-lower-cased address (same folding as NOCASE), or fail(400). Call after the "required" check. */
function normEmail(v) {
  if (typeof v !== 'string') fail(400, INVALID_EMAIL);
  const e = v.trim().replace(/[A-Z]+/g, s => s.toLowerCase());
  if (e.length > 254 || !EMAIL_RE.test(e)) fail(400, INVALID_EMAIL);
  return e;
}
/** Run a users INSERT; a UNIQUE(email) violation (a concurrent duplicate) becomes 409 instead of 500. */
function insertUser(conflictMsg, insert) {
  try { return insert(); } catch (e) {
    if (e.errcode === 2067 && /users\.email/.test(e.message)) fail(409, conflictMsg); // SQLITE_CONSTRAINT_UNIQUE
    throw e;
  }
}

route('POST', '/api/auth/reset/check', async (req, res) => {
  const { token } = await readJson(req);
  const r = findReset(token) || fail(400, INVALID_RESET);
  const u = db.prepare('SELECT email FROM users WHERE id = ?').get(r.user_id);
  send(res, 200, { valid: true, email_hint: emailHint(u.email), expires_at: isoTime(r.expires_at) });
});
route('POST', '/api/auth/reset', async (req, res) => {
  const { token, password } = await readJson(req);
  const r = findReset(token) || fail(400, INVALID_RESET);
  if (!passwordOk(password)) fail(400, 'Password must be at least 6 characters'); // before the tx: the token stays usable
  tx(() => {
    if (db.prepare(`UPDATE password_resets SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL`).run(r.id).changes !== 1) fail(400, INVALID_RESET);
    db.prepare('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').run(hashPassword(password), r.user_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(r.user_id);
  });
  send(res, 200, { ok: true });
});
route('POST', '/api/auth/register', async (req, res) => {
  const { name, email: rawEmail, password } = await readJson(req);
  if (!name || missingEmail(rawEmail) || !passwordOk(password)) fail(400, 'Name, email and a password of 6+ characters are required');
  const email = normEmail(rawEmail);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'Email already registered');
  const id = insertUser('Email already registered', () => db.prepare(`INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?, 'learner')`)
    .run(name, email, hashPassword(password)).lastInsertRowid);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  send(res, 201, { token: createSession(id), user: publicUser(u) });
});
route('POST', '/api/auth/logout', auth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  send(res, 200, { ok: true });
});
route('GET', '/api/me', auth, (req, res) => send(res, 200, req.user));
// LMS-3 / ADR-0002: due-date notifications, computed at request time.
route('GET', '/api/notifications', auth, (req, res) => send(res, 200, getNotifications(req.user)));

// ======================================================================
// Routes: dashboard
// ======================================================================
route('GET', '/api/dashboard', auth, (req, res) => {
  const u = req.user;
  const mine = db.prepare(`SELECT c.id, c.title, c.category, c.thumbnail_url, e.progress, e.due_date, e.completed_at, e.last_activity_at
    FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? AND c.published = 1
    ORDER BY e.completed_at IS NOT NULL, e.last_activity_at DESC`).all(u.id);
  const out = { summary: learningSummary(u.id), courses: mine };
  if (u.role !== 'learner') {
    const mgr = u.role === 'manager';
    out.team = db.prepare(`SELECT u.id, u.name, u.job_title,
        COUNT(e.id) AS enrolled, SUM(e.completed_at IS NOT NULL) AS completed, ROUND(AVG(e.progress)) AS avg_progress,
        SUM(e.completed_at IS NULL AND e.due_date < date('now')) AS overdue
      FROM users u LEFT JOIN enrollments e ON e.user_id = u.id ${mgr ? 'WHERE u.manager_id = ?' : ''}
      ${mgr ? 'AND' : 'WHERE'} u.role = 'learner' GROUP BY u.id ORDER BY u.name`).all(...(mgr ? [u.id] : []));
    out.stats = db.prepare(`SELECT
        (SELECT COUNT(*) FROM users WHERE role='learner') AS learners,
        (SELECT COUNT(*) FROM courses WHERE published=1) AS courses,
        (SELECT COUNT(*) FROM enrollments) AS enrollments,
        (SELECT COUNT(*) FROM certificates) AS certificates`).get();
  }
  send(res, 200, out);
});

// ======================================================================
// Routes: courses / modules / lessons
// ======================================================================
route('GET', '/api/courses', auth, (req, res) => {
  const staff = isStaff(req.user);
  const rows = db.prepare(`SELECT c.*, e.progress, e.completed_at, e.due_date, (e.id IS NOT NULL) AS enrolled,
      (SELECT COUNT(*) FROM modules WHERE course_id = c.id) AS module_count,
      (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = c.id) AS lesson_count,
      (SELECT COUNT(*) FROM enrollments WHERE course_id = c.id) AS learner_count
    FROM courses c LEFT JOIN enrollments e ON e.course_id = c.id AND e.user_id = ?
    ${staff ? '' : 'WHERE c.published = 1'} ORDER BY c.created_at DESC`).all(req.user.id);
  send(res, 200, rows.map(r => ({ ...r, enrolled: !!r.enrolled })));
});
/**
 * Q3: a stored URL is either an absolute http(s) address (no credentials, parsable) or a same-origin path with a single
 * leading "/". Empty or null clears (returns ''). No whitespace, control characters, backslashes or quote, angle-bracket and backtick characters anywhere, at most 2048 
 * characters. Other schemes (javascript:, data:, vbscript:, blob:, file:) never pass. External hosts are not blocked here.
 */
function cleanUrl(v, message) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v !== 'string' || v.length > 2048 || /[\s\x00-\x1f\x7f\\"'<>`]/.test(v)) fail(400, message);
  if (/^\/(?![\/\\])/.test(v)) return v;
  if (/^https?:\/\/[^/?#]/i.test(v)) {
    let u; try { u = new URL(v); } catch { fail(400, message); }
    if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password && u.hostname && !/^https?:\/\/[^/?#]*@/i.test(v)) return v;
  }
  fail(400, message);
}
const VIDEO_URL_MSG = 'Video URL must be an http(s) address or a path starting with /';
const ATTACHMENT_URL_MSG = 'Attachment URL must be an http(s) address or a path starting with /';
const THUMBNAIL_URL_MSG = 'Thumbnail URL must be an http(s) address or a path starting with /';

route('POST', '/api/courses', roles(...STAFF), async (req, res) => {
  const b = await readJson(req);
  if (!b.title) fail(400, 'Title required');
  const thumbnail = cleanUrl(b.thumbnail_url, THUMBNAIL_URL_MSG);
  const id = db.prepare(`INSERT INTO courses (title, description, category, level, thumbnail_url, sequential, published, created_by)
    VALUES (?,?,?,?,?,?,?,?)`).run(b.title, b.description || '', b.category || '', b.level || 'Beginner',
    thumbnail, b.sequential ? 1 : 0, b.published ? 1 : 0, req.user.id).lastInsertRowid;
  send(res, 201, getCourse(id));
});
route('GET', '/api/courses/:id', auth, (req, res, p) => {
  const course = getCourse(p.id);
  const staff = isStaff(req.user);
  if (!staff && !course.published) fail(404, 'Course not found');
  const enrollment = getEnrollment(req.user.id, course.id) || null;
  const { modules, flat } = courseItems(course.id, req.user.id);
  applyLocks(course, flat, staff);
  const certificate = db.prepare('SELECT * FROM certificates WHERE user_id = ? AND course_id = ?').get(req.user.id, course.id) || null;
  send(res, 200, { ...course, modules, enrollment, certificate,
    total_items: flat.length, completed_items: flat.filter(i => i.completed).length });
});
route('PUT', '/api/courses/:id', roles(...STAFF), async (req, res, p) => {
  const c = getCourse(p.id); const b = await readJson(req);
  const thumbnail = 'thumbnail_url' in b ? cleanUrl(b.thumbnail_url, THUMBNAIL_URL_MSG) : c.thumbnail_url;
  onCourseChanged(c.id, () => db.prepare(`UPDATE courses SET title=?, description=?, category=?, level=?, thumbnail_url=?, sequential=?, published=? WHERE id=?`)
    .run(b.title ?? c.title, b.description ?? c.description, b.category ?? c.category, b.level ?? c.level,
      thumbnail, (b.sequential ?? c.sequential) ? 1 : 0, (b.published ?? c.published) ? 1 : 0, c.id));
  send(res, 200, getCourse(c.id));
});
route('DELETE', '/api/courses/:id', roles(...STAFF), (req, res, p) => {
  const id = getCourse(p.id).id;
  onCourseChanged(id, () => db.prepare('DELETE FROM courses WHERE id = ?').run(id));
  send(res, 200, { ok: true });
});
route('POST', '/api/courses/:id/enroll', auth, (req, res, p) => {
  const c = getCourse(p.id);
  if (!c.published && !isStaff(req.user)) fail(404, 'Course not found');
  db.prepare('INSERT OR IGNORE INTO enrollments (user_id, course_id) VALUES (?,?)').run(req.user.id, c.id);
  send(res, 200, recomputeProgress(req.user.id, c.id));
});

route('POST', '/api/courses/:id/modules', roles(...STAFF), async (req, res, p) => {
  const c = getCourse(p.id); const b = await readJson(req);
  const pos = db.prepare('SELECT COALESCE(MAX(position),0)+1 AS n FROM modules WHERE course_id = ?').get(c.id).n;
  const id = db.prepare('INSERT INTO modules (course_id, title, position) VALUES (?,?,?)').run(c.id, b.title || 'New module', pos).lastInsertRowid;
  send(res, 201, db.prepare('SELECT * FROM modules WHERE id = ?').get(id));
});
route('PUT', '/api/modules/:id', roles(...STAFF), async (req, res, p) => {
  const b = await readJson(req);
  const m = db.prepare('SELECT * FROM modules WHERE id = ?').get(p.id) || fail(404, 'Module not found');
  db.prepare('UPDATE modules SET title = ?, position = ? WHERE id = ?').run(b.title ?? m.title, b.position ?? m.position, m.id);
  send(res, 200, { ok: true });
});
route('DELETE', '/api/modules/:id', roles(...STAFF), (req, res, p) => {
  db.prepare('DELETE FROM modules WHERE id = ?').run(p.id); send(res, 200, { ok: true });
});

const LESSON_FIELDS = ['title', 'type', 'video_url', 'content', 'attachment_url', 'duration_sec', 'position'];
const MAX_VIDEO_SEC = 86400; // 24 h
const LESSON_TYPES = ['video', 'text', 'pdf']; // the lessons.type CHECK constraint
/**
 * Validate the saved row: a known type (else the CHECK constraint would 500), and duration_sec, the only duration video
 * completion trusts (LMS-16): an integer 1..86400 for a video, a non-negative integer for any other type.
 * No coercion: "60", 12.5 and null are refused.
 */
function checkLesson(type, sec) {
  if (!LESSON_TYPES.includes(type)) fail(400, 'Lesson type must be video, text or pdf');
  const ok = Number.isInteger(sec) && sec >= 0 && (type !== 'video' || (sec >= 1 && sec <= MAX_VIDEO_SEC));
  if (!ok) fail(400, 'Video lessons need a duration (duration_sec > 0)');
}
route('POST', '/api/modules/:id/lessons', roles(...STAFF), async (req, res, p) => {
  const b = await readJson(req);
  if (!db.prepare('SELECT 1 FROM modules WHERE id = ?').get(p.id)) fail(404, 'Module not found');
  const type = b.type || 'video';
  const durationSec = 'duration_sec' in b ? b.duration_sec : 0;
  checkLesson(type, durationSec);
  const videoUrl = cleanUrl(b.video_url, VIDEO_URL_MSG), attachmentUrl = cleanUrl(b.attachment_url, ATTACHMENT_URL_MSG);
  const pos = db.prepare('SELECT COALESCE(MAX(position),0)+1 AS n FROM lessons WHERE module_id = ?').get(p.id).n;
  const id = db.prepare(`INSERT INTO lessons (module_id, title, type, video_url, content, attachment_url, duration_sec, position)
    VALUES (?,?,?,?,?,?,?,?)`).run(p.id, b.title || 'New lesson', type, videoUrl || null, b.content || '',
    attachmentUrl || null, durationSec, pos).lastInsertRowid;
  send(res, 201, db.prepare('SELECT * FROM lessons WHERE id = ?').get(id));
});
route('PUT', '/api/lessons/:id', roles(...STAFF), async (req, res, p) => {
  const b = await readJson(req);
  const l = db.prepare('SELECT * FROM lessons WHERE id = ?').get(p.id) || fail(404, 'Lesson not found');
  // Validate the resulting row: a title-only edit of a legacy video with duration_sec = 0 is refused too.
  // An explicit duration_sec (even null) is checked as sent rather than falling back to the stored value.
  const next = Object.fromEntries(LESSON_FIELDS.map(f => [f, f === 'duration_sec' && f in b ? b[f] : b[f] ?? l[f]]));
  checkLesson(next.type, next.duration_sec);
  // Only URLs sent in this request are checked (and '' or null clears); stored legacy values are left alone.
  if ('video_url' in b) next.video_url = cleanUrl(b.video_url, VIDEO_URL_MSG) || null;
  if ('attachment_url' in b) next.attachment_url = cleanUrl(b.attachment_url, ATTACHMENT_URL_MSG) || null;
  const v = LESSON_FIELDS.map(f => next[f]);
  db.prepare(`UPDATE lessons SET ${LESSON_FIELDS.map(f => f + '=?').join(',')} WHERE id = ?`).run(...v, l.id);
  send(res, 200, db.prepare('SELECT * FROM lessons WHERE id = ?').get(l.id));
});
route('DELETE', '/api/lessons/:id', roles(...STAFF), (req, res, p) => {
  db.prepare('DELETE FROM lessons WHERE id = ?').run(p.id); send(res, 200, { ok: true });
});

route('GET', '/api/lessons/:id', auth, (req, res, p) => {
  const { course, item, flat } = accessItem(req.user, 'lesson', p.id);
  const idx = flat.indexOf(item);
  const nav = (i) => flat[i] ? { kind: flat[i].kind, id: flat[i].id, title: flat[i].title, locked: flat[i].locked } : null;
  db.prepare(`UPDATE enrollments SET last_activity_at = datetime('now') WHERE user_id = ? AND course_id = ?`).run(req.user.id, course.id);
  // Start the server-side watch clock: heartbeats can only credit time that has really elapsed since opening.
  db.prepare(`INSERT INTO lesson_progress (user_id, lesson_id, last_report_at) VALUES (?,?,?)
    ON CONFLICT(user_id, lesson_id) DO UPDATE SET last_report_at = excluded.last_report_at`).run(req.user.id, item.id, Date.now());
  send(res, 200, { ...item, course: { id: course.id, title: course.title }, prev: nav(idx - 1), next: nav(idx + 1),
    required_ratio: VIDEO_COMPLETE_RATIO });
});

/**
 * Video heartbeat. Client sends { position, watched_delta } every ~10s (a client `duration` is accepted but ignored).
 * watched_delta is real playback time since the last beat. It is capped by the wall-clock time since the previous
 * credited beat (or since GET /api/lessons/:id) times VIDEO_MAX_RATE, with no per-request grace, so the credits of
 * any number of beats add up to at most VIDEO_MAX_RATE x real time (LMS-20).
 * Completion uses only the staff-set lessons.duration_sec (LMS-16). With duration_sec = 0 the beat is still stored
 * (resume + capped watch time) but cannot complete, and the response says duration_required: true.
 */
const VIDEO_MAX_RATE = 2.05; // 2x playback plus a little headroom
const finite = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
route('POST', '/api/lessons/:id/progress', auth, async (req, res, p) => {
  const b = await readJson(req);
  // From here on the handler is synchronous: no await between reading lesson_progress and writing it, so two
  // concurrent beats cannot both claim the same elapsed time. The write and the course recompute share a
  // transaction, so a failed beat leaves last_report_at where it was.
  const { course, item } = accessItem(req.user, 'lesson', p.id);
  const now = Date.now();
  const duration = item.duration_sec;
  const lp = db.prepare('SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?').get(req.user.id, item.id);
  const elapsed = lp?.last_report_at ? Math.max(0, (now - lp.last_report_at) / 1000) : 0;
  const delta = Math.max(0, Math.min(finite(b.watched_delta), elapsed * VIDEO_MAX_RATE));
  const watched = Math.min(duration || Infinity, (lp?.watched_seconds || 0) + delta);
  const position = Math.max(0, Math.min(finite(b.position), duration || Infinity));
  const nowComplete = lp?.completed || (duration > 0 && watched >= duration * VIDEO_COMPLETE_RATIO) ? 1 : 0;
  const course_progress = tx(() => {
    db.prepare(`INSERT INTO lesson_progress (user_id, lesson_id, last_position, watched_seconds, duration, completed, completed_at, last_report_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?, datetime('now'))
      ON CONFLICT(user_id, lesson_id) DO UPDATE SET last_position=excluded.last_position, watched_seconds=excluded.watched_seconds,
        duration=excluded.duration, completed=excluded.completed, completed_at=COALESCE(lesson_progress.completed_at, excluded.completed_at),
        last_report_at=excluded.last_report_at, updated_at=excluded.updated_at`)
      .run(req.user.id, item.id, position, watched, duration, nowComplete, nowComplete ? new Date().toISOString() : null, now);
    return nowComplete && !lp?.completed ? recomputeProgress(req.user.id, course.id) : null;
  });
  send(res, 200, { watched_seconds: watched, duration, completed: !!nowComplete, just_completed: !!(nowComplete && !lp?.completed),
    duration_required: !duration, course_progress });
});

/** Mark a text/pdf lesson complete (videos complete only through watch time). */
route('POST', '/api/lessons/:id/complete', auth, (req, res, p) => {
  const { course, item } = accessItem(req.user, 'lesson', p.id);
  if (item.type === 'video' && !isStaff(req.user)) fail(400, `Watch at least ${VIDEO_COMPLETE_RATIO * 100}% of the video to complete it`);
  const course_progress = tx(() => {
    db.prepare(`INSERT INTO lesson_progress (user_id, lesson_id, completed, completed_at) VALUES (?,?,1, datetime('now'))
      ON CONFLICT(user_id, lesson_id) DO UPDATE SET completed = 1, completed_at = COALESCE(completed_at, datetime('now'))`).run(req.user.id, item.id);
    return recomputeProgress(req.user.id, course.id);
  });
  send(res, 200, { completed: true, course_progress });
});

// ======================================================================
// Routes: quizzes (assessment / appraisal of learning)
// ======================================================================
const QUIZ_FIELDS = ['title', 'description', 'pass_mark', 'max_attempts', 'time_limit_min', 'shuffle', 'position', 'draw_count'];
const isIntIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
/** Validates the quiz settings present in `b` (no coercion) and returns them cleaned. Throws 400 before any write. */
function quizSettings(b) {
  const out = {};
  if ('title' in b) {
    if (typeof b.title !== 'string' || !b.title.trim() || b.title.length > 200) fail(400, 'Title is required (200 characters at most)');
    out.title = b.title;
  }
  if ('description' in b) {
    if (typeof b.description !== 'string' || b.description.length > 2000) fail(400, 'Description must be at most 2000 characters');
    out.description = b.description;
  }
  if ('pass_mark' in b) {
    if (!isIntIn(b.pass_mark, 0, 100)) fail(400, 'Pass mark must be a whole number from 0 to 100');
    out.pass_mark = b.pass_mark;
  }
  if ('max_attempts' in b) {
    if (!isIntIn(b.max_attempts, 0, 1000)) fail(400, 'Max attempts must be a whole number from 0 to 1000');
    out.max_attempts = b.max_attempts;
  }
  if ('time_limit_min' in b) {
    if (!isIntIn(b.time_limit_min, 0, 1440)) fail(400, 'Time limit must be a whole number of minutes from 0 to 1440');
    out.time_limit_min = b.time_limit_min;
  }
  if ('shuffle' in b) {
    if (![0, 1, true, false].includes(b.shuffle)) fail(400, 'Shuffle must be true or false');
    out.shuffle = b.shuffle ? 1 : 0;
  }
  return out;
}
route('POST', '/api/modules/:id/quizzes', roles(...STAFF), async (req, res, p) => {
  const b = await readJson(req);
  if (!db.prepare('SELECT 1 FROM modules WHERE id = ?').get(p.id)) fail(404, 'Module not found');
  const v = quizSettings(b);
  const id = db.prepare(`INSERT INTO quizzes (module_id, title, description, pass_mark, max_attempts, time_limit_min) VALUES (?,?,?,?,?,?)`)
    .run(p.id, v.title ?? 'Quiz', v.description ?? '', v.pass_mark ?? 70, v.max_attempts ?? 3, v.time_limit_min ?? 0).lastInsertRowid;
  send(res, 201, db.prepare('SELECT * FROM quizzes WHERE id = ?').get(id));
});
route('PUT', '/api/quizzes/:id', roles(...STAFF), async (req, res, p) => {
  const b = await readJson(req);
  const q = db.prepare('SELECT * FROM quizzes WHERE id = ?').get(p.id) || fail(404, 'Quiz not found');
  const settings = quizSettings(b); // every field is validated before any write
  if ('position' in b && !isIntIn(b.position, 0, 100000)) fail(400, 'Position must be a whole number from 0 to 100000');
  if ('draw_count' in b) { // LMS-6: validated against the pool as it is now; 400 before the UPDATE, so nothing is saved
    const err = drawCountError(b.draw_count, db.prepare('SELECT COUNT(*) AS n FROM questions WHERE quiz_id = ?').get(q.id).n);
    if (err) fail(400, err);
  }
  const v = { ...b, ...settings };
  db.prepare(`UPDATE quizzes SET ${QUIZ_FIELDS.map(f => f + '=?').join(',')} WHERE id = ?`).run(...QUIZ_FIELDS.map(f => v[f] ?? q[f]), q.id);
  send(res, 200, db.prepare('SELECT * FROM quizzes WHERE id = ?').get(q.id));
});
route('DELETE', '/api/quizzes/:id', roles(...STAFF), (req, res, p) => {
  db.prepare('DELETE FROM quizzes WHERE id = ?').run(p.id); send(res, 200, { ok: true });
});
route('POST', '/api/quizzes/:id/questions', roles(...STAFF), async (req, res, p) => {
  const b = await readJson(req);
  const options = b.type === 'truefalse' ? ['True', 'False'] : (b.options || []).map(String).filter(Boolean);
  const correct = (b.correct || []).map(Number).filter(i => i >= 0 && i < options.length);
  if (!b.text || options.length < 2 || !correct.length) fail(400, 'Question text, 2+ options and at least one correct answer are required');
  if (b.type !== 'multiple' && correct.length !== 1) fail(400, 'Single-answer questions need exactly one correct option');
  const pos = db.prepare('SELECT COALESCE(MAX(position),0)+1 AS n FROM questions WHERE quiz_id = ?').get(p.id).n;
  const id = db.prepare(`INSERT INTO questions (quiz_id, text, type, options, correct, explanation, points, position) VALUES (?,?,?,?,?,?,?,?)`)
    .run(p.id, b.text, b.type || 'single', JSON.stringify(options), JSON.stringify(correct), b.explanation || '', Number(b.points) || 1, pos).lastInsertRowid;
  send(res, 201, { id });
});
route('DELETE', '/api/questions/:id', roles(...STAFF), (req, res, p) => {
  db.prepare('DELETE FROM questions WHERE id = ?').run(p.id); send(res, 200, { ok: true });
});

route('GET', '/api/quizzes/:id', auth, (req, res, p) => {
  const { course, item } = accessItem(req.user, 'quiz', p.id);
  const staff = isStaff(req.user);
  const questions = db.prepare('SELECT * FROM questions WHERE quiz_id = ? ORDER BY position, id').all(item.id)
    .map(q => ({ id: q.id, text: q.text, type: q.type, options: parse(q.options, []), points: q.points,
      ...(staff ? { correct: parse(q.correct, []), explanation: q.explanation } : {}) }));
  const attempts = db.prepare(`SELECT id, started_at, submitted_at, score, passed FROM quiz_attempts
    WHERE quiz_id = ? AND user_id = ? ORDER BY id DESC`).all(item.id, req.user.id);
  const open = attempts.find(a => !a.submitted_at);
  send(res, 200, { ...item, course: { id: course.id, title: course.title }, questions: staff ? questions : undefined,
    question_count: questions.length,
    questions_per_attempt: item.draw_count > 0 ? Math.min(item.draw_count, questions.length) : questions.length,
    open_attempt: open ? { id: open.id, started_at: isoTime(open.started_at), deadline: attemptDeadline(item, open) } : null,
    attempts });
});

const attemptDeadline = (quiz, at) => (quiz.time_limit_min ? new Date(sqlTime(at.started_at) + quiz.time_limit_min * 60000).toISOString() : null);

/**
 * Start (or resume) an attempt: returns questions with answers hidden. LMS-6: with draw_count > 0 a new attempt draws
 * its questions once and stores the ids (question_ids, in display order); resuming returns that same draw.
 * draw_count = 0 (and legacy attempts with question_ids NULL) keep the old behaviour: every question, shuffled per call.
 * Synchronous after accessItem, so two concurrent starts cannot create two open attempts.
 */
route('POST', '/api/quizzes/:id/start', auth, (req, res, p) => {
  const { item } = accessItem(req.user, 'quiz', p.id);
  if (item.passed && !isStaff(req.user)) fail(400, 'You already passed this assessment');
  if (item.max_attempts > 0 && item.attempts_used >= item.max_attempts) fail(400, 'No attempts left');
  const all = db.prepare('SELECT id, text, type, options, points FROM questions WHERE quiz_id = ? ORDER BY position, id').all(item.id)
    .map(q => ({ ...q, options: parse(q.options, []) }));
  let open = db.prepare('SELECT * FROM quiz_attempts WHERE quiz_id = ? AND user_id = ? AND submitted_at IS NULL').get(item.id, req.user.id);
  if (!open) {
    const drawn = item.draw_count > 0 ? JSON.stringify(drawIds(all.map(q => q.id), item.draw_count, item.shuffle)) : null;
    const id = db.prepare('INSERT INTO quiz_attempts (user_id, quiz_id, question_ids) VALUES (?,?,?)').run(req.user.id, item.id, drawn).lastInsertRowid;
    open = db.prepare('SELECT * FROM quiz_attempts WHERE id = ?').get(id);
  }
  let qs;
  if (open.question_ids != null) qs = pickQuestions(all, JSON.parse(open.question_ids));
  else qs = item.shuffle ? all.sort(() => Math.random() - 0.5) : all;
  send(res, 200, { attempt_id: open.id, started_at: open.started_at, deadline: attemptDeadline(item, open), questions: qs, question_count: qs.length });
});

/**
 * Grade an attempt. LMS-6: only the drawn questions (question_ids) are graded, shown in review and stored; answers to
 * other questions are dropped. The body is read first, so the rest is synchronous (no double submit), and the
 * attempt update and recomputeProgress share one transaction.
 */
route('POST', '/api/attempts/:id/submit', auth, async (req, res, p) => {
  const body = await readJson(req);
  const at = db.prepare('SELECT * FROM quiz_attempts WHERE id = ? AND user_id = ?').get(p.id, req.user.id) || fail(404, 'Attempt not found');
  if (at.submitted_at) fail(400, 'Attempt already submitted');
  const { course, item } = accessItem(req.user, 'quiz', at.quiz_id);
  const grace = 30_000;
  const late = item.time_limit_min && Date.now() > sqlTime(at.started_at) + item.time_limit_min * 60000 + grace;
  const pool = db.prepare('SELECT * FROM questions WHERE quiz_id = ?').all(item.id);
  const qs = at.question_ids != null ? pickQuestions(pool, JSON.parse(at.question_ids)) : pool;
  let answers = body.answers ?? {};
  // BUG-6: validate before grading or writing; the attempt stays open. null/missing values mean "unanswered".
  if (typeof answers !== 'object' || Array.isArray(answers)
    || !Object.values(answers).every(v => v == null || (Array.isArray(v) && v.every(Number.isInteger)))) fail(400, 'Answers must be lists of option numbers');
  if (at.question_ids != null) answers = Object.fromEntries(qs.filter(q => Object.hasOwn(answers, q.id)).map(q => [q.id, answers[q.id]]));
  let points = 0, max = 0;
  const review = qs.map(q => {
    const correct = parse(q.correct, []).slice().sort();
    const given = (answers[q.id] || []).map(Number).sort();
    const ok = !late && correct.length === given.length && correct.every((v, i) => v === given[i]);
    max += q.points; if (ok) points += q.points;
    return { id: q.id, text: q.text, options: parse(q.options, []), given, correct, ok, explanation: q.explanation };
  });
  const score = max ? Math.round((points / max) * 100) : 0;
  const passed = score >= item.pass_mark ? 1 : 0;
  const course_progress = tx(() => {
    db.prepare(`UPDATE quiz_attempts SET submitted_at = datetime('now'), score = ?, points = ?, max_points = ?, passed = ?, answers = ? WHERE id = ?`)
      .run(score, points, max, passed, JSON.stringify(answers), at.id);
    return recomputeProgress(req.user.id, course.id);
  });
  send(res, 200, { score, points, max_points: max, passed: !!passed, late: !!late, pass_mark: item.pass_mark,
    attempts_left: item.max_attempts ? Math.max(0, item.max_attempts - item.attempts_used - 1) : null, review, course_progress });
});

// ======================================================================
// Routes: certificates
// ======================================================================
route('GET', '/api/certificates', auth, (req, res) => {
  const courses = db.prepare(`SELECT ce.*, c.title AS course_title FROM certificates ce JOIN courses c ON c.id = ce.course_id
    WHERE ce.user_id = ? ORDER BY issued_at DESC`).all(req.user.id).map(r => ({ ...r, kind: 'course' }));
  send(res, 200, [...listPathCertificates(req.user.id), ...courses]);
});
route('GET', '/api/certificates/verify/:code', (req, res, p) => {
  const r = db.prepare(`SELECT ce.code, ce.issued_at, u.name, c.title AS course_title FROM certificates ce
    JOIN users u ON u.id = ce.user_id JOIN courses c ON c.id = ce.course_id WHERE ce.code = ?`).get(String(p.code).toUpperCase());
  const found = r || verifyPathCertificate(String(p.code).toUpperCase());
  found ? send(res, 200, found) : fail(404, 'Certificate not found');
});

// ======================================================================
// Routes: users, enrollment assignment, reports
// ======================================================================
route('GET', '/api/users', roles('admin', 'instructor', 'manager'), (req, res) => {
  const mgr = req.user.role === 'manager';
  const rows = db.prepare(`SELECT u.id, u.name, u.email, u.role, u.department, u.job_title, u.active, u.manager_id, m.name AS manager_name, u.created_at,
      (u.locked_until IS NOT NULL AND u.locked_until > datetime('now')) AS locked, u.locked_until
    FROM users u LEFT JOIN users m ON m.id = u.manager_id ${mgr ? 'WHERE u.manager_id = ?' : ''} ORDER BY u.name`).all(...(mgr ? [req.user.id] : []));
  send(res, 200, rows.map(u => ({ ...u, locked: !!u.locked, locked_until: u.locked ? isoTime(u.locked_until) : null })));
});
route('POST', '/api/users', roles('admin'), async (req, res) => {
  const b = await readJson(req);
  // Every check runs before hashing and any write, in this order: required, email, password, role, then 409 duplicate.
  if (!b.name || missingEmail(b.email) || b.password == null || b.password === '') fail(400, 'Name, email and password are required');
  const email = normEmail(b.email);
  if (!passwordOk(b.password)) fail(400, 'Password must be at least 6 characters');
  if ('role' in b && !roleOk(b.role)) fail(400, ROLE_MSG);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'Email already exists');
  const id = insertUser('Email already exists', () => db.prepare(`INSERT INTO users (name, email, password_hash, role, manager_id, department, job_title) VALUES (?,?,?,?,?,?,?)`)
    .run(b.name, email, hashPassword(b.password), b.role ?? 'learner', b.manager_id || null, b.department || '', b.job_title || '').lastInsertRowid);
  send(res, 201, publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)));
});
route('PUT', '/api/users/:id', roles('admin'), async (req, res, p) => {
  const b = await readJson(req);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(p.id) || fail(404, 'User not found');
  // LMS-9: absent, null or "" = no password change. Validate before any write; hash outside the transaction.
  const setPw = !(b.password == null || b.password === '');
  if (setPw && !passwordOk(b.password)) fail(400, 'Password must be at least 6 characters');
  if ('role' in b && !roleOk(b.role)) fail(400, ROLE_MSG); // LMS-25: omitted = unchanged; checked before the tx
  const hash = setPw ? hashPassword(b.password) : null;
  tx(() => {
    db.prepare(`UPDATE users SET name=?, role=?, manager_id=?, department=?, job_title=?, active=? WHERE id=?`)
      .run(b.name ?? u.name, b.role ?? u.role, b.manager_id === undefined ? u.manager_id : (b.manager_id || null),
        b.department ?? u.department, b.job_title ?? u.job_title, (b.active ?? u.active) ? 1 : 0, u.id);
    if (setPw) {
      // New password: clear the lock and sign out every session of this user except the caller's own.
      db.prepare('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').run(hash, u.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(u.id, req.token);
      // LMS-18: an outstanding reset link must not undo the new password (used rows stay for the audit trail).
      db.prepare('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL').run(u.id);
    }
  });
  send(res, 200, { ok: true });
});
route('POST', '/api/users/:id/unlock', roles('admin'), (req, res, p) => {
  if (!db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(p.id).changes) fail(404, 'User not found');
  send(res, 200, { ok: true });
});
route('POST', '/api/users/:id/reset-link', roles('admin'), (req, res, p) => {
  const u = db.prepare('SELECT id FROM users WHERE id = ?').get(p.id) || fail(404, 'User not found');
  const token = crypto.randomBytes(32).toString('hex');
  const expires = tx(() => {
    db.prepare('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL').run(u.id); // newest link wins
    return db.prepare(`INSERT INTO password_resets (user_id, token_hash, created_by, expires_at)
      VALUES (?, ?, ?, datetime('now', ?)) RETURNING expires_at`).get(u.id, sha256hex(token), req.user.id, `+${RESET_TTL_HOURS} hours`).expires_at;
  });
  const origin = process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/+$/, '')
    : `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}`;
  send(res, 201, { url: `${origin}/#/reset/${token}`, expires_at: isoTime(expires) });
});

// LMS-11: a real calendar date in exactly YYYY-MM-DD. The round-trip rejects 2026-02-30; typeof rejects numbers, booleans, arrays, objects.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isIsoDate = (s) => {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

// Shared by POST /api/enrollments and the learning-path routes (ADR-0007 section 3). Each helper throws HttpError.
const assignment = {
  /** LMS-11: null for "no date", the date string if valid, else 400. */
  parseDue(due_date) {
    const due = due_date === undefined || due_date === null || due_date === '' ? null : due_date;
    if (due !== null && !isIsoDate(due)) fail(400, 'Due date must be a valid date (YYYY-MM-DD)');
    return due;
  },
  /** user_ids shape (400), unknown ids (400), then for a manager the team rule (403). `beforeTeamCheck` runs between the
   *  unknown-id and team checks (POST /api/enrollments looks up its course there, which fixes the order of its errors). */
  checkAssignees(actor, user_ids, beforeTeamCheck) {
    if (!Array.isArray(user_ids) || !user_ids.length || !user_ids.every(id => Number.isSafeInteger(id) && id > 0)) {
      fail(400, 'user_ids must be a non-empty array of user ids');
    }
    const unknown = user_ids.filter(uid => !db.prepare('SELECT 1 FROM users WHERE id = ?').get(uid));
    if (unknown.length) fail(400, `Unknown user id: ${unknown.join(', ')}`);
    if (beforeTeamCheck) beforeTeamCheck();
    if (actor.role === 'manager') {
      for (const uid of user_ids) {
        if (!db.prepare('SELECT 1 FROM users WHERE id = ? AND manager_id = ?').get(uid, actor.id)) fail(403, 'You can only assign your own team');
      }
    }
  },
  /** Creates or updates one enrolment (no transaction of its own). Returns true when the enrolment is new.
   *  keepDueWhenNull: a null `due` leaves an existing due date alone instead of clearing it (used by paths, A6). */
  upsertEnrollment(userId, courseId, actorId, due, { keepDueWhenNull = false } = {}) {
    const isNew = !getEnrollment(userId, courseId);
    db.prepare(`INSERT INTO enrollments (user_id, course_id, assigned_by, due_date) VALUES (?,?,?,?)
      ON CONFLICT(user_id, course_id) DO UPDATE SET due_date = CASE WHEN ? THEN COALESCE(excluded.due_date, enrollments.due_date) ELSE excluded.due_date END`)
      .run(userId, courseId, actorId, due, keepDueWhenNull ? 1 : 0);
    return isNew;
  },
};

route('POST', '/api/enrollments', roles('admin', 'instructor', 'manager'), async (req, res) => {
  const { user_ids, course_id, due_date } = await readJson(req);
  // Validate before any lookup or write, so bad input changes nothing (past dates are allowed).
  const due = assignment.parseDue(due_date);
  assignment.checkAssignees(req.user, user_ids, () => getCourse(course_id));
  tx(() => { for (const uid of user_ids) assignment.upsertEnrollment(uid, course_id, req.user.id, due); });
  user_ids.forEach(uid => recomputeProgress(uid, course_id));
  send(res, 200, { ok: true, assigned: user_ids.length });
});
route('DELETE', '/api/enrollments/:id', roles('admin', 'instructor'), (req, res, p) => {
  db.prepare('DELETE FROM enrollments WHERE id = ?').run(p.id); send(res, 200, { ok: true });
});

function canSeeUser(viewer, userId) {
  if (isStaff(viewer) || viewer.id === Number(userId)) return true;
  return viewer.role === 'manager' && !!db.prepare('SELECT 1 FROM users WHERE id = ? AND manager_id = ?').get(userId, viewer.id);
}

/** Course report: every enrolled learner's progress, per-item status and quiz scores. */
route('GET', '/api/reports/courses/:id', roles('admin', 'instructor', 'manager'), (req, res, p) => {
  const course = getCourse(p.id);
  const mgr = req.user.role === 'manager';
  const learners = db.prepare(`SELECT e.id AS enrollment_id, u.id, u.name, u.email, e.progress, e.enrolled_at, e.due_date, e.completed_at, e.last_activity_at
    FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.course_id = ? ${mgr ? 'AND u.manager_id = ?' : ''} ORDER BY u.name`)
    .all(course.id, ...(mgr ? [req.user.id] : []));
  const { flat } = courseItems(course.id, 0);
  const items = flat.map(i => ({ kind: i.kind, id: i.id, title: i.title, type: i.type }));
  for (const l of learners) {
    const mine = courseItems(course.id, l.id).flat;
    l.items = mine.map(i => ({ completed: i.completed, score: i.kind === 'quiz' ? i.best_score : undefined,
      watched_pct: i.kind === 'lesson' && i.watched_duration ? Math.round((i.watched_seconds / i.watched_duration) * 100) : undefined }));
  }
  send(res, 200, { course, items, learners });
});

/** Learner transcript: all courses, lesson progress, quiz attempts. */
route('GET', '/api/reports/users/:id', auth, (req, res, p) => {
  if (!canSeeUser(req.user, p.id)) fail(403, 'Forbidden');
  const user = publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(p.id)) || fail(404, 'User not found');
  const attempts = db.prepare(`SELECT a.id, a.score, a.passed, a.submitted_at, q.title AS quiz, c.title AS course FROM quiz_attempts a
    JOIN quizzes q ON q.id = a.quiz_id JOIN modules m ON m.id = q.module_id JOIN courses c ON c.id = m.course_id
    WHERE a.user_id = ? AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC`).all(user.id);
  const courses = db.prepare(`SELECT c.id, c.title, e.id AS enrollment_id, e.progress, e.due_date, e.completed_at, e.last_activity_at FROM enrollments e
    JOIN courses c ON c.id = e.course_id WHERE e.user_id = ?`).all(user.id);
  send(res, 200, { user, summary: learningSummary(user.id), courses, attempts });
});

// ======================================================================
// Routes: performance appraisals (linked to learning data)
// ======================================================================
const canManageAppraisal = (u, a) => u.role === 'admin' || a.reviewer_id === u.id;
/** Employees don't see the manager's draft (ratings, comments, goals, overall) until the review is completed. */
const MANAGER_DRAFT_FIELDS = ['manager_ratings', 'manager_comments', 'goals', 'overall_rating'];
function hideManagerDraft(u, a) {
  if (a.employee_id === u.id && !canManageAppraisal(u, a) && !['completed', 'acknowledged'].includes(a.status)) {
    for (const k of MANAGER_DRAFT_FIELDS) if (k in a) a[k] = null;
  }
  return a;
}
function loadAppraisal(id) {
  const a = db.prepare(`SELECT a.*, e.name AS employee_name, e.job_title, r.name AS reviewer_name FROM appraisals a
    JOIN users e ON e.id = a.employee_id LEFT JOIN users r ON r.id = a.reviewer_id WHERE a.id = ?`).get(id);
  if (!a) fail(404, 'Appraisal not found');
  for (const k of ['self_ratings', 'manager_ratings', 'learning_snapshot']) a[k] = parse(a[k], null);
  return a;
}
route('GET', '/api/competencies', auth, (req, res) => send(res, 200, db.prepare('SELECT * FROM competencies ORDER BY id').all()));
route('POST', '/api/competencies', roles('admin'), async (req, res) => {
  const b = await readJson(req); if (!b.name) fail(400, 'Name required');
  send(res, 201, { id: db.prepare('INSERT INTO competencies (name, description) VALUES (?,?)').run(b.name, b.description || '').lastInsertRowid });
});
route('GET', '/api/appraisals', auth, (req, res) => {
  const u = req.user;
  const where = u.role === 'admin' ? '' : 'WHERE a.employee_id = ? OR a.reviewer_id = ?';
  const args = u.role === 'admin' ? [] : [u.id, u.id];
  send(res, 200, db.prepare(`SELECT a.id, a.period, a.status, a.overall_rating, a.updated_at, a.employee_id, a.reviewer_id,
      e.name AS employee_name, r.name AS reviewer_name FROM appraisals a JOIN users e ON e.id = a.employee_id
      LEFT JOIN users r ON r.id = a.reviewer_id ${where} ORDER BY a.updated_at DESC`).all(...args).map(a => hideManagerDraft(u, a)));
});
route('POST', '/api/appraisals', roles('admin', 'manager'), async (req, res) => {
  const { employee_id, period, reviewer_id } = await readJson(req);
  if (!employee_id || !period) fail(400, 'Employee and period required');
  if (req.user.role === 'manager' && !canSeeUser(req.user, employee_id)) fail(403, 'Not your direct report');
  const id = db.prepare(`INSERT INTO appraisals (employee_id, reviewer_id, period) VALUES (?,?,?)`)
    .run(employee_id, req.user.role === 'admin' ? (reviewer_id || req.user.id) : req.user.id, period).lastInsertRowid;
  send(res, 201, loadAppraisal(id));
});
route('GET', '/api/appraisals/:id', auth, (req, res, p) => {
  const a = loadAppraisal(p.id);
  if (a.employee_id !== req.user.id && !canManageAppraisal(req.user, a)) fail(403, 'Forbidden');
  hideManagerDraft(req.user, a);
  send(res, 200, { ...a, live_learning: learningSummary(a.employee_id) });
});
/** Workflow: self_review → (employee submits) → manager_review → (manager completes) → completed → (employee acks) → acknowledged */
route('PUT', '/api/appraisals/:id', auth, async (req, res, p) => {
  const a = loadAppraisal(p.id); const b = await readJson(req); const u = req.user;
  const isEmployee = a.employee_id === u.id, isReviewer = canManageAppraisal(u, a);
  if (!isEmployee && !isReviewer) fail(403, 'Forbidden');
  const clamp = (r) => r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.max(1, Math.min(5, Number(v) || 1))]));
  if (isEmployee && a.status === 'self_review') {
    db.prepare(`UPDATE appraisals SET self_ratings = ?, self_comments = ?, status = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(JSON.stringify(clamp(b.self_ratings) || a.self_ratings || {}), b.self_comments ?? a.self_comments, b.submit ? 'manager_review' : 'self_review', a.id);
  } else if (isReviewer && ['self_review', 'manager_review'].includes(a.status)) {
    const ratings = clamp(b.manager_ratings) || a.manager_ratings || {};
    const vals = Object.values(ratings);
    const overall = vals.length ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10 : null;
    db.prepare(`UPDATE appraisals SET manager_ratings = ?, manager_comments = ?, goals = ?, overall_rating = ?, status = ?,
        learning_snapshot = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(JSON.stringify(ratings), b.manager_comments ?? a.manager_comments, b.goals ?? a.goals, overall,
        b.complete ? 'completed' : a.status, b.complete ? JSON.stringify(learningSummary(a.employee_id)) : null, a.id);
  } else if (isEmployee && a.status === 'completed' && b.acknowledge) {
    db.prepare(`UPDATE appraisals SET status = 'acknowledged', updated_at = datetime('now') WHERE id = ?`).run(a.id);
  } else fail(400, `Nothing you can change while status is "${a.status}"`);
  send(res, 200, hideManagerDraft(u, loadAppraisal(a.id)));
});

// ======================================================================
// Routes: file upload (videos, PDFs, images)
// ======================================================================
const ALLOWED_EXT = new Set(['.mp4', '.webm', '.ogg', '.mov', '.m4v', '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.vtt']);
route('POST', '/api/uploads', roles(...STAFF), async (req, res) => {
  const original = decodeURIComponent(String(req.headers['x-filename'] || 'file'));
  const ext = path.extname(original).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) fail(400, 'File type not allowed');
  const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const dest = path.join(UPLOADS, name);
  const out = fs.createWriteStream(dest); let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_UPLOAD) fail(413, 'File too large');
      if (!out.write(chunk)) await new Promise(r => out.once('drain', r));
    }
    await new Promise((r, j) => out.end(e => e ? j(e) : r()));
  } catch (e) { out.destroy(); fs.rmSync(dest, { force: true }); throw e; }
  send(res, 201, { url: `/uploads/${name}`, size, name: original });
});

// ======================================================================
// Static files (with HTTP Range support so videos can seek)
// ======================================================================
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.ogg': 'video/ogg',
  '.mov': 'video/quicktime', '.pdf': 'application/pdf', '.vtt': 'text/vtt', '.ico': 'image/x-icon' };

function serveStatic(req, res, pathname) {
  let base = PUBLIC, rel = pathname;
  if (pathname.startsWith('/uploads/')) { base = UPLOADS; rel = pathname.slice('/uploads'.length); }
  let file = path.join(base, path.normalize(decodeURIComponent(rel)).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (base === UPLOADS) { res.writeHead(404); return res.end('Not found'); }
    file = path.join(PUBLIC, 'index.html'); // SPA fallback
  }
  const stat = fs.statSync(file);
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
    if (m && !m[1] && m[2]) { start = stat.size - parseInt(m[2], 10); end = stat.size - 1; }
    if (start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); return res.end();
    }
    res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes',
    'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=300' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

mountPaths({ route, auth, roles, fail, send, readJson, isStaff, assignment, recomputeProgress });

// ======================================================================
// Server
// ======================================================================
export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(url.pathname);
        if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        req.query = Object.fromEntries(url.searchParams);
        for (const h of r.handlers) { await h(req, res, params); if (res.writableEnded) return; }
        return;
      }
      fail(404, 'API route not found');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') fail(405, 'Method not allowed');
    serveStatic(req, res, url.pathname);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Internal server error' });
    else res.end();
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`LMS running at http://localhost:${PORT}`));
}
