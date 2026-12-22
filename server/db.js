// Database schema, helpers and seed data (uses Node's built-in SQLite).
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_PATH = process.env.LMS_DB || path.join(ROOT, 'data.db');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'learner' CHECK (role IN ('admin','instructor','manager','learner')),
  manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  department TEXT,
  job_title TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  thumbnail_url TEXT,
  level TEXT DEFAULT 'Beginner',
  sequential INTEGER NOT NULL DEFAULT 1,   -- lock items until previous ones are complete
  published INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS modules (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY,
  module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'video' CHECK (type IN ('video','text','pdf')),
  video_url TEXT,
  content TEXT,                 -- markdown-ish text / notes / transcript
  attachment_url TEXT,
  duration_sec INTEGER DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS quizzes (
  id INTEGER PRIMARY KEY,
  module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  pass_mark INTEGER NOT NULL DEFAULT 70,      -- percent
  max_attempts INTEGER NOT NULL DEFAULT 3,    -- 0 = unlimited
  time_limit_min INTEGER NOT NULL DEFAULT 0,  -- 0 = none
  shuffle INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 1000
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'single' CHECK (type IN ('single','multiple','truefalse')),
  options TEXT NOT NULL,        -- JSON array of strings
  correct TEXT NOT NULL,        -- JSON array of option indexes
  explanation TEXT,
  points INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS enrollments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  due_date TEXT,
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_activity_at TEXT,
  progress INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  UNIQUE (user_id, course_id)
);
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  last_position REAL NOT NULL DEFAULT 0,   -- resume point (seconds)
  watched_seconds REAL NOT NULL DEFAULT 0, -- real playback time, capped at duration
  duration REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  last_report_at INTEGER,                  -- epoch ms, used for anti-skip capping
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  submitted_at TEXT,
  score INTEGER,             -- percent
  points INTEGER,
  max_points INTEGER,
  passed INTEGER,
  answers TEXT               -- JSON {questionId: [optionIdx]}
);
CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, course_id)
);
CREATE TABLE IF NOT EXISTS competencies (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT
);
CREATE TABLE IF NOT EXISTS appraisals (
  id INTEGER PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  period TEXT NOT NULL,                 -- e.g. "2026 H2"
  status TEXT NOT NULL DEFAULT 'self_review'
    CHECK (status IN ('self_review','manager_review','completed','acknowledged')),
  self_ratings TEXT,                    -- JSON {competencyId: 1..5}
  self_comments TEXT,
  manager_ratings TEXT,                 -- JSON {competencyId: 1..5}
  manager_comments TEXT,
  goals TEXT,                           -- next-period goals
  overall_rating REAL,
  learning_snapshot TEXT,               -- JSON learning summary captured at completion
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_lessons_module ON lessons(module_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_module ON quizzes(module_id);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON quiz_attempts(user_id, quiz_id);
`);

// ---------- migrations (idempotent; safe on existing databases) ----------
// SQLite has no ADD COLUMN IF NOT EXISTS, so check PRAGMA table_info first.
// `table` and `ddl` are code constants, never user input.
function addColumn(table, column, ddl) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}
// LMS-7 / ADR-0003: account lockout state. locked_until is SQLite UTC 'YYYY-MM-DD HH:MM:SS'; NULL = not locked.
addColumn('users', 'failed_logins', 'failed_logins INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'locked_until', 'locked_until TEXT');
// LMS-6: questions drawn per attempt (0 = all) and the drawn ids stored with each attempt (JSON; NULL = all questions).
addColumn('quizzes', 'draw_count', 'draw_count INTEGER NOT NULL DEFAULT 0');
addColumn('quiz_attempts', 'question_ids', 'question_ids TEXT');
// Quiz settings used to be stored unvalidated: reset out-of-range or non-integer values to the column defaults (Sprint 3 review m2).
// A warning (count only, no values) is logged per column when rows were changed; a second start changes nothing and logs nothing.
const warnQuizReset = (column, changed) => {
  if (changed) console.warn(`Quiz settings: reset ${changed} quiz row(s) with an invalid ${column} to the default`);
};
warnQuizReset('pass_mark', db.prepare(`UPDATE quizzes SET pass_mark = 70 WHERE typeof(pass_mark) <> 'integer' OR pass_mark NOT BETWEEN 0 AND 100`).run().changes);
warnQuizReset('max_attempts', db.prepare(`UPDATE quizzes SET max_attempts = 3 WHERE typeof(max_attempts) <> 'integer' OR max_attempts NOT BETWEEN 0 AND 1000`).run().changes);
warnQuizReset('time_limit_min', db.prepare(`UPDATE quizzes SET time_limit_min = 0 WHERE typeof(time_limit_min) <> 'integer' OR time_limit_min NOT BETWEEN 0 AND 1440`).run().changes);
// LMS-7 / ADR-0003: admin-issued single-use reset links. Only sha256(token) is stored.
db.exec(`
CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id);
`);
// LMS-10: trim surrounding whitespace from stored emails (the API never trimmed). Case needs no migration: the column is
// COLLATE NOCASE. A row is left untouched if any other row trims to the same address (case-insensitively), so startup
// never hits the UNIQUE index, also when two rows are both untrimmed variants. Re-running is a no-op.
// SQLite's one-argument trim() strips only spaces; WS is the ASCII whitespace JS String#trim() strips at write time.
const WS = `' ' || char(9) || char(10) || char(11) || char(12) || char(13)`;
db.exec(`UPDATE users SET email = trim(email, ${WS})
  WHERE email <> trim(email, ${WS})
    AND NOT EXISTS (SELECT 1 FROM users o WHERE o.id <> users.id AND trim(o.email, ${WS}) = trim(users.email, ${WS}) COLLATE NOCASE)`);
const untrimmed = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE email <> trim(email, ${WS})`).get().n;
if (untrimmed) console.warn(`LMS-10: ${untrimmed} user email(s) with surrounding whitespace left untrimmed because the trimmed address is already in use`);

// LMS-5 / ADR-0007 section 1: learning paths. Progress is computed on read from enrollments, never stored.
db.exec(`
CREATE TABLE IF NOT EXISTS paths (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS path_courses (
  path_id INTEGER NOT NULL REFERENCES paths(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (path_id, course_id)
);
CREATE INDEX IF NOT EXISTS idx_path_courses_course ON path_courses(course_id);
CREATE TABLE IF NOT EXISTS path_assignments (
  id INTEGER PRIMARY KEY,
  path_id INTEGER NOT NULL REFERENCES paths(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  due_date TEXT,
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (path_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_path_assignments_user ON path_assignments(user_id);
CREATE TABLE IF NOT EXISTS path_certificates (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  path_id INTEGER REFERENCES paths(id) ON DELETE SET NULL,
  path_title TEXT NOT NULL,
  courses TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, path_id)
);
`);

// ---------- password helpers ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
export function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  const ref = Buffer.from(hash, 'hex');
  return ref.length === test.length && crypto.timingSafeEqual(ref, test);
}

// ---------- transactions ----------
// Re-entrant (ADR-0007 section 2): inside an open transaction fn simply joins it, and a throw rolls back the outermost one.
export function tx(fn) {
  if (db.isTransaction) return fn();
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ---------- seed ----------
function seed() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return;
  console.log('Seeding demo data…');
  tx(() => {
    const addUser = db.prepare(`INSERT INTO users (name,email,password_hash,role,manager_id,department,job_title)
      VALUES (?,?,?,?,?,?,?)`);
    const admin = addUser.run('Ada Admin', 'admin@lms.local', hashPassword('admin123'), 'admin', null, 'L&D', 'LMS Administrator').lastInsertRowid;
    const instr = addUser.run('Ian Instructor', 'instructor@lms.local', hashPassword('instructor123'), 'instructor', null, 'L&D', 'Senior Trainer').lastInsertRowid;
    const mgr = addUser.run('Maya Manager', 'manager@lms.local', hashPassword('manager123'), 'manager', null, 'Engineering', 'Engineering Manager').lastInsertRowid;
    const l1 = addUser.run('Leo Learner', 'learner@lms.local', hashPassword('learner123'), 'learner', mgr, 'Engineering', 'Software Engineer').lastInsertRowid;
    const l2 = addUser.run('Lina Lee', 'lina@lms.local', hashPassword('learner123'), 'learner', mgr, 'Engineering', 'QA Engineer').lastInsertRowid;

    const comp = db.prepare('INSERT INTO competencies (name, description) VALUES (?,?)');
    [['Technical skills', 'Depth and quality of job-specific technical work'],
     ['Communication', 'Clarity with peers, stakeholders and customers'],
     ['Ownership', 'Drives work to completion, takes accountability'],
     ['Collaboration', 'Works effectively across teams'],
     ['Learning agility', 'Picks up new skills; completes assigned training']].forEach(c => comp.run(...c));

    const addCourse = db.prepare(`INSERT INTO courses (title,description,category,level,sequential,published,created_by,thumbnail_url) VALUES (?,?,?,?,?,?,?,?)`);
    const addModule = db.prepare('INSERT INTO modules (course_id,title,position) VALUES (?,?,?)');
    const addLesson = db.prepare(`INSERT INTO lessons (module_id,title,type,video_url,content,duration_sec,position) VALUES (?,?,?,?,?,?,?)`);
    const addQuiz = db.prepare(`INSERT INTO quizzes (module_id,title,description,pass_mark,max_attempts,time_limit_min) VALUES (?,?,?,?,?,?)`);
    const addQ = db.prepare(`INSERT INTO questions (quiz_id,text,type,options,correct,explanation,points,position) VALUES (?,?,?,?,?,?,?,?)`);
    const V = '/demo/'; // self-hosted clips in public/demo (LMS-42): the demo seed contacts no external host

    // Course 1
    const c1 = addCourse.run('Workplace Safety Essentials',
      'Mandatory onboarding course covering hazard awareness, emergency procedures and incident reporting.',
      'Compliance', 'Beginner', 1, 1, instr, '').lastInsertRowid;
    const m11 = addModule.run(c1, 'Hazard Awareness', 1).lastInsertRowid;
    addLesson.run(m11, 'Welcome & course overview', 'text', null,
      '# Welcome\nThis course takes about 30 minutes.\n\n- Watch every video to at least **90%**\n- Pass each module quiz (70%)\n- Earn your certificate on completion', 0, 1);
    addLesson.run(m11, 'Identifying hazards', 'video', V + 'hazards.mp4', 'Key points: spot, assess, control.', 15, 2);
    addLesson.run(m11, 'Personal protective equipment', 'video', V + 'ppe.mp4', 'PPE must fit and be inspected before use.', 15, 3);
    const q1 = addQuiz.run(m11, 'Hazard Awareness Check', 'Five quick questions on module 1.', 70, 3, 10).lastInsertRowid;
    [['What is the first step in managing a hazard?', 'single', ['Ignore it', 'Identify it', 'Report it next week', 'Insure it'], [1], 'You cannot control what you have not identified.'],
     ['PPE should be inspected before every use.', 'truefalse', ['True', 'False'], [0], ''],
     ['Which are examples of PPE? (select all)', 'multiple', ['Safety glasses', 'Gloves', 'Coffee mug', 'Hard hat'], [0, 1, 3], ''],
     ['Who is responsible for workplace safety?', 'single', ['Only managers', 'Only the safety officer', 'Everyone', 'Nobody'], [2], ''],
     ['A wet floor with no sign is a…', 'single', ['Hazard', 'Feature', 'Policy', 'Risk assessment'], [0], '']]
      .forEach((q, i) => addQ.run(q1, q[0], q[1], JSON.stringify(q[2]), JSON.stringify(q[3]), q[4], 1, i));
    const m12 = addModule.run(c1, 'Emergencies & Reporting', 2).lastInsertRowid;
    addLesson.run(m12, 'Fire evacuation procedure', 'video', V + 'fire-evacuation.mp4', 'Know your two nearest exits.', 60, 1);
    addLesson.run(m12, 'Reporting an incident', 'text', null,
      '## How to report\n1. Make the area safe\n2. Get first aid if needed\n3. Log the incident in the portal within 24h', 0, 2);
    const q2 = addQuiz.run(m12, 'Final Assessment', 'Covers the whole course.', 80, 2, 15).lastInsertRowid;
    [['Incidents must be logged within…', 'single', ['1 hour', '24 hours', '1 week', '1 month'], [1], ''],
     ['During a fire alarm you should use the lift.', 'truefalse', ['True', 'False'], [1], 'Never use lifts during a fire.'],
     ['First action after an incident?', 'single', ['Make the area safe', 'Take photos for social media', 'Leave', 'Call a friend'], [0], '']]
      .forEach((q, i) => addQ.run(q2, q[0], q[1], JSON.stringify(q[2]), JSON.stringify(q[3]), q[4], 1, i));

    // Course 2
    const c2 = addCourse.run('Effective Communication',
      'Practical techniques for clear writing, active listening and running productive meetings.',
      'Soft skills', 'Intermediate', 0, 1, instr, '').lastInsertRowid;
    const m21 = addModule.run(c2, 'Listening & Speaking', 1).lastInsertRowid;
    addLesson.run(m21, 'Active listening', 'video', V + 'active-listening.mp4', 'Paraphrase, ask open questions, avoid interrupting.', 15, 1);
    addLesson.run(m21, 'Giving feedback (SBI model)', 'text', null, '**S**ituation – **B**ehaviour – **I**mpact', 0, 2);
    const q3 = addQuiz.run(m21, 'Communication Quiz', '', 60, 0, 0).lastInsertRowid;
    [['SBI stands for…', 'single', ['Situation, Behaviour, Impact', 'Speak, Breathe, Inform', 'Simple, Brief, Instant'], [0], ''],
     ['Active listening includes (select all):', 'multiple', ['Paraphrasing', 'Interrupting', 'Open questions'], [0, 2], '']]
      .forEach((q, i) => addQ.run(q3, q[0], q[1], JSON.stringify(q[2]), JSON.stringify(q[3]), q[4], 1, i));

    // Draft course
    const c3 = addCourse.run('Intro to Data Privacy (draft)', 'GDPR basics — not yet published.', 'Compliance', 'Beginner', 1, 0, instr, '').lastInsertRowid;
    addModule.run(c3, 'What is personal data?', 1);

    const enr = db.prepare('INSERT INTO enrollments (user_id,course_id,assigned_by,due_date) VALUES (?,?,?,?)');
    enr.run(l1, c1, admin, '2026-12-31');
    enr.run(l2, c1, admin, '2026-12-31');
    enr.run(l1, c2, mgr, null);

    db.prepare(`INSERT INTO appraisals (employee_id, reviewer_id, period, status) VALUES (?,?,?, 'self_review')`).run(l1, mgr, '2026 H2');
  });
}
seed();
