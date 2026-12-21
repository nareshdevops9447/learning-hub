// LMS-8: the manager scope is a bound SQL parameter in the dashboard and course report. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lms-scope-')), 'test.db');
process.env.LMS_DB = dbFile;
const { server } = await import('../server/server.js');
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

async function call(token, method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const login = async (email, password) => {
  const r = await call(null, 'POST', '/api/auth/login', { email, password });
  assert.equal(r.status, 200, `login ${email}`);
  return r.data.token;
};

test('LMS-8 AC1: no server source builds SQL by concatenating a value', () => {
  for (const [f, src] of serverSources()) {
    assert.doesNotMatch(src, /'\s*\+\s*Number\(/, `${f}: string + Number(...) concatenation`);
    assert.doesNotMatch(src, /manager_id = '\s*\+/, `${f}: manager_id = ' + concatenation`);
  }
});

// ---- Review m1: every SQL string passed to db.prepare/db.exec is a literal; `${...}` is allowed only for code constants.
function serverSources() {
  const dir = path.resolve(import.meta.dirname, '..', 'server');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  assert.ok(files.includes('server.js') && files.includes('db.js'));
  return files.map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
}
/**
 * Identifiers that may be interpolated, per file, each with the only definition(s) allowed for it, so renaming a
 * user value to an allowed name does not pass. Everything else must be bound with `?`.
 */
const ALLOWED_IDS = {
  'server.js': {
    table: [/const table = kind === 'lesson' \? 'lessons' : 'quizzes';/],
    where: [/const where = u\.role === 'admin' \? '' : 'WHERE a\.employee_id = \? OR a\.reviewer_id = \?';/],
  },
  'db.js': {
    table: [/function addColumn\(table, column, ddl\)/],
    ddl: [/function addColumn\(table, column, ddl\)/],
    WS: [/const WS = `[^`$]*`;/],
  },
};
const STR = String.raw`'[^'\\]*'`;
const SAFE_EXPR = [
  new RegExp(String.raw`^\w+ \? ${STR} : ${STR}$`), // a flag choosing between two string literals
  /^[A-Z_]+_FIELDS\.map\(f => f \+ '=\?'\)\.join\(','\)$/, // a constant column list, values bound with ?
];
/** Read a JS string/template literal starting at src[i]; returns { end, exprs } (end = index after the closing quote). */
function readLiteral(src, i) {
  const q = src[i]; const exprs = []; i++;
  while (i < src.length && src[i] !== q) {
    if (src[i] === '\\') { i += 2; continue; }
    if (q === '`' && src[i] === '$' && src[i + 1] === '{') {
      let depth = 1, j = i + 2;
      while (depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; else if ("'\"`".includes(src[j])) { j = readLiteral(src, j).end; continue; } j++; }
      exprs.push(src.slice(i + 2, j - 1).trim()); i = j; continue;
    }
    i++;
  }
  return { end: i + 1, exprs };
}
/**
 * The identifier has its pinned definition, and every other mention of it in the file is a `${id}` use: no
 * reassignment (`=`, `+=`), destructuring or parameter of the same name can feed it. Whole-line comments are skipped.
 */
function allowedDefinition(src, id, defs) {
  if (!defs.every(re => re.test(src))) return false;
  const mentions = new RegExp(String.raw`\b${id}\b`);
  return src.split('\n').every(line => {
    if (/^\s*(\/\/|\/?\*)/.test(line)) return true;
    let rest = line;
    for (const re of defs) rest = rest.replace(re, '');
    return !mentions.test(rest.replaceAll('${' + id + '}', ''));
  });
}
function sqlInterpolationProblems(file, src) {
  const problems = []; const allowed = ALLOWED_IDS[file] || {};
  const line = (i) => src.slice(0, i).split('\n').length;
  for (const m of src.matchAll(/\b(?:db|database)\.(?:prepare|exec)\(\s*/g)) {
    const at = m.index + m[0].length; const where = `${file}:${line(m.index)}`;
    if (!"'\"`".includes(src[at])) {
      const id = /^[A-Z_][A-Z0-9_]*(?=\s*\))/.exec(src.slice(at))?.[0];
      const def = id && new RegExp(String.raw`const ${id} = (\`[^\`$]*\`|'[^']*');`).test(src);
      if (!def) problems.push(`${where}: SQL is not a literal or a constant without interpolation`);
      continue;
    }
    const { end, exprs } = readLiteral(src, at);
    if (!/^\s*[),]/.test(src.slice(end))) problems.push(`${where}: SQL literal is concatenated`);
    for (const e of exprs) {
      const ok = SAFE_EXPR.some(re => re.test(e)) || (allowed[e] && allowedDefinition(src, e, allowed[e]));
      if (!ok) problems.push(`${where}: \${${e}} interpolated into SQL`);
    }
  }
  if (file === 'db.js') { // addColumn's table and ddl are interpolated, so its call sites must pass literals
    for (const c of src.matchAll(/\baddColumn\(([^)]*)\)/g)) {
      if (c[1] !== 'table, column, ddl' && !new RegExp(String.raw`^${STR}, ${STR}, ${STR}$`).test(c[1])) problems.push(`${file}: addColumn(${c[1]}) with a non-literal`);
    }
  }
  return problems;
}

test('review m1: SQL template literals interpolate only allow-listed code constants (server/*.js)', () => {
  let sites = 0;
  for (const [f, src] of serverSources()) {
    assert.deepEqual(sqlInterpolationProblems(f, src), [], f);
    for (const m of src.matchAll(/\b(?:db|database)\.(?:prepare|exec)\(\s*`/g)) sites += readLiteral(src, m.index + m[0].length - 1).exprs.length;
  }
  assert.ok(sites >= 12, `the scan sees the known constant interpolations (${sites})`);
});

test('review m1: the guard flags interpolated or concatenated values (planted examples)', () => {
  const planted = [
    "db.prepare(`SELECT * FROM users WHERE id = ${u.id}`).get();",
    "db.prepare(`SELECT * FROM users WHERE email = '${b.email}'`).get();",
    "db.exec(`DELETE FROM sessions WHERE token = ${req.token}`);",
    "db.prepare(`SELECT * FROM users ${mgr ? `WHERE id = ${u.id}` : ''}`).all();",
    "db.prepare(`SELECT * FROM users ORDER BY ${b.sort}`).all();",
    "const where = b.filter; db.prepare(`SELECT * FROM appraisals ${where}`).all();",
    "const where = u.role === 'admin' ? '' : 'WHERE a.employee_id = ? OR a.reviewer_id = ?';\n" +
      "const x = 1; where = 'WHERE id = ' + p.id; db.prepare(`SELECT * FROM appraisals ${where}`).all();",
    // T19 n2: compound assignment, destructuring and a parameter that shadows an allow-listed name
    "const where = u.role === 'admin' ? '' : 'WHERE a.employee_id = ? OR a.reviewer_id = ?';\n" +
      "where += ' OR 1=' + b.x; db.prepare(`SELECT * FROM appraisals ${where}`).all();",
    "const where = u.role === 'admin' ? '' : 'WHERE a.employee_id = ? OR a.reviewer_id = ?';\n" +
      "({ where } = b); db.prepare(`SELECT * FROM appraisals ${where}`).all();",
    "const where = u.role === 'admin' ? '' : 'WHERE a.employee_id = ? OR a.reviewer_id = ?';\n" +
      "function f(where) { return db.prepare(`SELECT * FROM appraisals ${where}`).all(); }",
    "const where = u.role === 'admin' ? '' : 'WHERE a.employee_id = ? OR a.reviewer_id = ?'; where = b.x;\n" +
      "db.prepare(`SELECT * FROM appraisals ${where}`).all();",
    "db.prepare('SELECT * FROM users WHERE id = ' + id).get();",
    "const sql = `SELECT ${x}`; db.prepare(sql).get();",
    "const LIST = `SELECT ${x}`; db.prepare(LIST).get();",
  ];
  for (const src of planted) assert.notDeepEqual(sqlInterpolationProblems('server.js', src), [], src);
  assert.notDeepEqual(sqlInterpolationProblems('db.js', 'function addColumn(table, column, ddl) {}\naddColumn(name, "x", "y");'), []);
  const fine = [
    "db.prepare('SELECT * FROM users WHERE id = ?').get(id);",
    "db.prepare(`SELECT * FROM users ${mgr ? 'WHERE manager_id = ?' : ''}`).all();",
    "db.prepare(`UPDATE lessons SET ${LESSON_FIELDS.map(f => f + '=?').join(',')} WHERE id = ?`).run();",
    "const OWN_SQL = `SELECT 1`; database.prepare(OWN_SQL).all();",
  ];
  for (const src of fine) assert.deepEqual(sqlInterpolationProblems('server.js', src), [], src);
});

let ctx;
async function setup() {
  if (ctx) return ctx;
  const adminT = await login('admin@lms.local', 'admin123');
  const mk = async (body) => {
    const r = await call(adminT, 'POST', '/api/users', { password: 'secret1', ...body });
    assert.equal(r.status, 201);
    return r.data;
  };
  const mgr = await mk({ name: 'Scope Manager', email: 'scope.mgr@scope.test', role: 'manager' });
  const report = await mk({ name: 'Scope Report', email: 'scope.report@scope.test', manager_id: mgr.id });
  const other = await mk({ name: 'Scope Other', email: 'scope.other@scope.test' });
  const instr = await mk({ name: 'Scope Instructor', email: 'scope.instr@scope.test', role: 'instructor' });
  const course = (await call(adminT, 'POST', '/api/courses', { title: 'Scope course', published: true })).data;
  assert.ok(course.id);
  const r = await call(adminT, 'POST', '/api/enrollments', { user_ids: [report.id, other.id], course_id: course.id });
  assert.equal(r.status, 200);
  ctx = { adminT, mgr, report, other, course, mgrT: await login('scope.mgr@scope.test', 'secret1'), instrT: await login(instr.email, 'secret1') };
  return ctx;
}

test('LMS-8 AC2: manager dashboard team includes the direct report, not the non-report', async () => {
  const { mgrT, report, other } = await setup();
  const r = await call(mgrT, 'GET', '/api/dashboard');
  assert.equal(r.status, 200);
  const ids = r.data.team.map(t => t.id);
  assert.ok(ids.includes(report.id), 'report included');
  assert.ok(!ids.includes(other.id), 'non-report excluded');
  assert.equal(r.data.team.find(t => t.id === report.id).enrolled, 1);
});

test('LMS-8 AC3: manager course report learners include the direct report, not the non-report', async () => {
  const { mgrT, report, other, course } = await setup();
  const r = await call(mgrT, 'GET', `/api/reports/courses/${course.id}`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.learners.map(l => l.id), [report.id]);
  assert.ok(!r.data.learners.some(l => l.id === other.id));
});

test('LMS-8 AC4: admin and instructor still see all learners on both routes', async () => {
  const { adminT, instrT, report, other, course } = await setup();
  for (const t of [adminT, instrT]) {
    const team = (await call(t, 'GET', '/api/dashboard')).data.team.map(x => x.id);
    assert.ok(team.includes(report.id) && team.includes(other.id));
    const learners = (await call(t, 'GET', `/api/reports/courses/${course.id}`)).data.learners.map(l => l.id);
    assert.ok(learners.includes(report.id) && learners.includes(other.id));
  }
});
