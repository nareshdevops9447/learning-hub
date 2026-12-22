// LMS-5a / ADR-0007: learning paths (ordered published courses, assignment, progress computed on read).
// Literal SQL only: sets of ids are bound as one JSON array through json_each(?) (the m1 guard has no allow-list for this file).
import crypto from 'node:crypto';
import { db, tx } from './db.js';

const MAX_COURSES = 50;
const MAX_TITLE = 120;
const MAX_DESC = 2000;

/** Every course of the path in order with the user's enrolment (not enrolled: progress 0). */
const courseRows = (pathId, userId) => db.prepare(`
  SELECT c.id, c.title, c.published, pc.position, e.id AS enrollment_id,
         COALESCE(e.progress, 0) AS progress, e.completed_at, e.due_date
  FROM path_courses pc JOIN courses c ON c.id = pc.course_id
  LEFT JOIN enrollments e ON e.course_id = c.id AND e.user_id = ?
  WHERE pc.path_id = ? ORDER BY pc.position`).all(userId, pathId);

/** Progress over the published courses only; complete needs at least one and all of them completed. */
function summarise(rows) {
  const live = rows.filter(r => r.published);
  const progress = live.length ? Math.round(live.reduce((n, r) => n + r.progress, 0) / live.length) : 0;
  return { course_count: live.length, progress, completed: live.length > 0 && live.every(r => r.completed_at) };
}


/** The path's published courses as a snapshot for the certificate. */
const snapshot = (rows) => JSON.stringify(rows.filter(r => r.published).map(r => ({ id: r.id, title: r.title })));

/** Issues the certificate for one assigned user and path if the path is complete and none exists. Joins the caller's
 *  transaction (ADR-0007 section 6). INSERT OR IGNORE plus UNIQUE (user_id, path_id) makes it idempotent. */
function issueOne(userId, path) {
  const rows = courseRows(path.id, userId);
  if (!summarise(rows).completed) return;
  db.prepare('INSERT OR IGNORE INTO path_certificates (user_id, path_id, path_title, courses, code) VALUES (?,?,?,?,?)')
    .run(userId, path.id, path.title, snapshot(rows), 'P' + crypto.randomBytes(6).toString('hex').toUpperCase());
}

/** For every path assigned to the user that has no certificate yet (and contains courseId, if given). */
export function issuePathCertificates(userId, courseId = null) {
  const paths = db.prepare(`SELECT p.* FROM path_assignments pa JOIN paths p ON p.id = pa.path_id
    WHERE pa.user_id = ? AND NOT EXISTS (SELECT 1 FROM path_certificates pc WHERE pc.path_id = p.id AND pc.user_id = pa.user_id)
      AND (? IS NULL OR EXISTS (SELECT 1 FROM path_courses c WHERE c.path_id = p.id AND c.course_id = ?))`).all(userId, courseId, courseId);
  for (const path of paths) issueOne(userId, path);
}

const issueForAssignees = (path) => {
  for (const { user_id } of db.prepare('SELECT user_id FROM path_assignments WHERE path_id = ?').all(path.id)) issueOne(user_id, path);
};

/** Runs `change` (the course update or delete) and then issues certificates for the assignees of every path that holds
 *  the course, all in one transaction. The paths are read first because deleting a course drops it from path_courses. */
export function onCourseChanged(courseId, change) {
  return tx(() => {
    const paths = db.prepare('SELECT p.* FROM path_courses pc JOIN paths p ON p.id = pc.path_id WHERE pc.course_id = ?').all(courseId);
    const result = change();
    for (const path of paths) issueForAssignees(path);
    return result;
  });
}

export const listPathCertificates = (userId) => db.prepare(`SELECT id, path_id, path_title, courses, code, issued_at
  FROM path_certificates WHERE user_id = ? ORDER BY issued_at DESC, id DESC`).all(userId)
  .map(r => ({ kind: 'path', ...r, courses: JSON.parse(r.courses) }));

/** Public verify for an upper-cased code; null when it is not a path certificate. */
export function verifyPathCertificate(code) {
  const r = db.prepare(`SELECT pc.code, pc.issued_at, u.name, pc.path_title, pc.courses
    FROM path_certificates pc JOIN users u ON u.id = pc.user_id WHERE pc.code = ?`).get(code);
  return r ? { kind: 'path', code: r.code, issued_at: r.issued_at, name: r.name, path_title: r.path_title, courses: JSON.parse(r.courses) } : null;
}

export function mountPaths({ route, auth, roles, fail, send, readJson, isStaff, assignment, recomputeProgress }) {
  const staffOnly = roles('admin', 'instructor');
  const teamRoles = roles('admin', 'instructor', 'manager');

  const getPath = (id) => db.prepare('SELECT * FROM paths WHERE id = ?').get(Number(id)) || fail(404, 'Path not found');
  const isAssigned = (userId, pathId) => !!db.prepare('SELECT 1 FROM path_assignments WHERE path_id = ? AND user_id = ?').get(pathId, userId);

  function teamStats(user, pathId) {
    const rows = db.prepare(`SELECT pa.user_id FROM path_assignments pa JOIN users u ON u.id = pa.user_id
      WHERE pa.path_id = ? AND (? IS NULL OR u.manager_id = ?)`).all(pathId, user.role === 'manager' ? user.id : null, user.id);
    return { assigned: rows.length, completed: rows.filter(r => summarise(courseRows(pathId, r.user_id)).completed).length };
  }

  function listFields(path, user) {
    const mine = db.prepare('SELECT due_date FROM path_assignments WHERE path_id = ? AND user_id = ?').get(path.id, user.id);
    const s = summarise(courseRows(path.id, user.id));
    const cert = db.prepare('SELECT code FROM path_certificates WHERE path_id = ? AND user_id = ?').get(path.id, user.id);
    return {
      id: path.id, title: path.title, description: path.description, course_count: s.course_count,
      assigned: !!mine, progress: mine ? s.progress : null, completed: mine ? s.completed : null,
      due_date: mine ? mine.due_date : null, certificate_code: cert ? cert.code : null,
      team: user.role === 'learner' ? null : teamStats(user, path.id),
    };
  }

  function detail(path, user) {
    const rows = courseRows(path.id, user.id).filter(r => r.published || isStaff(user));
    return {
      ...listFields(path, user),
      courses: rows.map(r => ({ id: r.id, title: r.title, position: r.position, published: !!r.published, enrolled: r.enrollment_id != null,
        progress: r.progress, completed_at: r.completed_at, due_date: r.due_date })),
    };
  }

  /** Validates a POST body, or the fields present in a PUT body. Returns the cleaned values; throws 400 and writes nothing. */
  function validate(b, existingIds) {
    const out = {};
    if (!existingIds || 'title' in b) {
      if (typeof b.title !== 'string' || !b.title.trim()) fail(400, 'Path title is required');
      out.title = b.title.trim();
      if (out.title.length > MAX_TITLE) fail(400, `Path title must be ${MAX_TITLE} characters or fewer`);
    }
    if ('description' in b) {
      if (typeof b.description !== 'string') fail(400, 'Description must be text');
      if (b.description.length > MAX_DESC) fail(400, `Description must be ${MAX_DESC} characters or fewer`);
      out.description = b.description;
    }
    if (!existingIds || 'course_ids' in b) {
      const ids = b.course_ids;
      if (!Array.isArray(ids) || !ids.length) fail(400, 'Add at least one course to the path');
      if (!ids.every(id => Number.isSafeInteger(id) && id > 0)) fail(400, 'course_ids must be an array of course ids');
      if (ids.length > MAX_COURSES) fail(400, `A path can have at most ${MAX_COURSES} courses`);
      if (new Set(ids).size !== ids.length) fail(400, 'A course can appear only once in a path');
      const found = new Map(db.prepare('SELECT id, published FROM courses WHERE id IN (SELECT value FROM json_each(?))')
        .all(JSON.stringify(ids)).map(c => [c.id, c.published]));
      const unknown = ids.filter(id => !found.has(id));
      if (unknown.length) fail(400, `Unknown course id: ${unknown.join(', ')}`);
      const drafts = ids.filter(id => !found.get(id) && !(existingIds && existingIds.has(id)));
      if (drafts.length) fail(400, `Only published courses can be added: ${drafts.join(', ')}`);
      out.course_ids = ids;
    }
    return out;
  }

  const setCourses = (pathId, ids) => {
    db.prepare('DELETE FROM path_courses WHERE path_id = ?').run(pathId);
    const ins = db.prepare('INSERT INTO path_courses (path_id, course_id, position) VALUES (?,?,?)');
    ids.forEach((id, i) => ins.run(pathId, id, i + 1));
  };

  route('GET', '/api/paths', auth, (req, res) => {
    const all = db.prepare('SELECT * FROM paths ORDER BY title COLLATE NOCASE, id').all();
    const visible = req.user.role === 'learner' ? all.filter(p => isAssigned(req.user.id, p.id)) : all;
    send(res, 200, visible.map(p => listFields(p, req.user)));
  });

  route('GET', '/api/paths/:id', auth, (req, res, p) => {
    const path = getPath(p.id);
    if (req.user.role === 'learner' && !isAssigned(req.user.id, path.id)) fail(404, 'Path not found');
    send(res, 200, detail(path, req.user));
  });

  route('POST', '/api/paths', staffOnly, async (req, res) => {
    const v = validate(await readJson(req), null);
    const id = tx(() => {
      const pid = db.prepare('INSERT INTO paths (title, description, created_by) VALUES (?,?,?)')
        .run(v.title, v.description ?? '', req.user.id).lastInsertRowid;
      setCourses(pid, v.course_ids);
      return Number(pid);
    });
    send(res, 201, detail(getPath(id), req.user));
  });

  route('PUT', '/api/paths/:id', staffOnly, async (req, res, p) => {
    const path = getPath(p.id);
    const existing = new Set(db.prepare('SELECT course_id FROM path_courses WHERE path_id = ?').all(path.id).map(r => r.course_id));
    const v = validate(await readJson(req), existing);
    tx(() => {
      db.prepare(`UPDATE paths SET title = ?, description = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(v.title ?? path.title, v.description ?? path.description, path.id);
      if (v.course_ids) { setCourses(path.id, v.course_ids); issueForAssignees(getPath(path.id)); }
    });
    send(res, 200, detail(getPath(path.id), req.user));
  });

  route('DELETE', '/api/paths/:id', staffOnly, (req, res, p) => {
    db.prepare('DELETE FROM paths WHERE id = ?').run(getPath(p.id).id);
    send(res, 200, { ok: true });
  });

  route('POST', '/api/paths/:id/assign', teamRoles, async (req, res, p) => {
    const path = getPath(p.id);
    const b = await readJson(req);
    const due = assignment.parseDue(b.due_date);
    assignment.checkAssignees(req.user, b.user_ids);
    const courseIds = courseRows(path.id, req.user.id).filter(r => r.published).map(r => r.id);
    if (!courseIds.length) fail(400, 'This path has no published courses');
    let enrolled = 0;
    tx(() => {
      for (const uid of b.user_ids) {
        for (const cid of courseIds) {
          if (assignment.upsertEnrollment(uid, cid, req.user.id, due, { keepDueWhenNull: true })) { enrolled++; recomputeProgress(uid, cid); }
        }
        db.prepare(`INSERT INTO path_assignments (path_id, user_id, assigned_by, due_date) VALUES (?,?,?,?)
          ON CONFLICT(path_id, user_id) DO UPDATE SET due_date = COALESCE(excluded.due_date, path_assignments.due_date)`)
          .run(path.id, uid, req.user.id, due);
        issueOne(uid, path);
      }
    });
    send(res, 200, { ok: true, assigned: b.user_ids.length, enrolled });
  });

  route('GET', '/api/paths/:id/assignments', teamRoles, (req, res, p) => {
    const path = getPath(p.id);
    const users = db.prepare(`SELECT u.id, u.name, u.email, pa.assigned_at, pa.due_date
      FROM path_assignments pa JOIN users u ON u.id = pa.user_id
      WHERE pa.path_id = ? AND (? IS NULL OR u.manager_id = ?) ORDER BY u.name COLLATE NOCASE, u.id`)
      .all(path.id, req.user.role === 'manager' ? req.user.id : null, req.user.id);
    send(res, 200, users.map(u => {
      const live = courseRows(path.id, u.id).filter(r => r.published);
      const s = summarise(live);
      return { user_id: u.id, name: u.name, email: u.email, assigned_at: u.assigned_at, due_date: u.due_date,
        progress: s.progress, completed: s.completed,
        courses: live.map(r => ({ course_id: r.id, progress: r.progress, completed_at: r.completed_at })) };
    }));
  });
}
