// Q2 (Sprint 3): permanent XSS-sink regression test. Hostile values are written DIRECTLY into the harness temp DB, as
// legacy rows the API may no longer accept: HTML in every text field (titles, descriptions, names, option texts,
// explanations, periods), javascript:/data:/"java\tscript:" URLs in video_url/attachment_url/thumbnail_url, a quote/paren
// CSS payload in thumbnail_url, and markup in numeric columns (pass_mark, max_attempts, time_limit_min, draw_count,
// points, duration_sec). Then every screen that renders them is opened as admin, instructor, manager and learner.
// Asserted on every screen: window.__xss stays undefined; no injected <img src=x>; no href/src/action/formaction/poster
// starting with javascript:/data:/vbscript: (after stripping whitespace and control characters); no frame ever navigates
// to such a URL; each course thumbnail's url() stays closed (one url(), no extra declarations); zero page errors.
// Run: npm run e2e
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { USERS, startServer, launchBrowser, newPage, login, loginAs, closePage } = require('./helpers.cjs');

const X = '"><img src=x onerror=window.__xss=1>';
const XN = `${X}'><svg onload=window.__xss=2>`;        // also breaks single-quoted attributes
const PW = 'learner123';
const JS_URLS = ['javascript:window.__xss=3', 'data:text/html,<script>parent.__xss=4</script>', 'java\tscript:window.__xss=5', ' JaVaScRiPt:window.__xss=6'];
const CSS_PAYLOAD = "/demo/hazards.mp4'); color: rgb(255, 0, 0); background-image: url('/demo/ppe.mp4";

let srv, browser, adminToken, sqlite;
const ids = {};

async function api(token, p, method = 'GET', body) {
  const r = await fetch(srv.base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}
async function admin(p, method, body) {
  const r = await api(adminToken, p, method, body);
  assert.ok(r.status < 300, `${method || 'GET'} ${p} -> ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}
const set = (table, id, values) => {
  const cols = Object.keys(values);
  // Column names come from this file only (never from data); values are bound.
  sqlite.prepare(`UPDATE ${table} SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => values[c]), id);
};

/** Build the hostile data set: valid rows through the API first, then hostile values written straight into the DB. */
async function seedHostile() {
  const mgr = await admin('/api/users', 'POST', { name: 'Hostile Manager', email: 'hmgr@test.local', password: PW, role: 'manager' });
  const lrn = await admin('/api/users', 'POST', { name: 'Hostile Learner', email: 'hlrn@test.local', password: PW, role: 'learner', manager_id: mgr.id });
  Object.assign(ids, { mgr: mgr.id, lrn: lrn.id });
  const lt = (await api(null, '/api/auth/login', 'POST', { email: 'hlrn@test.local', password: PW })).data.token;

  // Course A: everything hostile. Courses B-E: one hostile thumbnail each.
  const A = await admin('/api/courses', 'POST', { title: 'A', description: 'd', published: true, sequential: false });
  const m = await admin(`/api/courses/${A.id}/modules`, 'POST', { title: 'M' });
  const video = await admin(`/api/modules/${m.id}/lessons`, 'POST', { title: 'v', type: 'video', video_url: '/demo/hazards.mp4', duration_sec: 16 });
  const pdf = await admin(`/api/modules/${m.id}/lessons`, 'POST', { title: 'p', type: 'pdf', attachment_url: '/x.pdf' });
  const text = await admin(`/api/modules/${m.id}/lessons`, 'POST', { title: 't', type: 'text', content: 'c', attachment_url: '/x.txt' });
  const q1 = await admin(`/api/modules/${m.id}/quizzes`, 'POST', { title: 'q1' });   // hostile numbers (editor, intro)
  const q2 = await admin(`/api/modules/${m.id}/quizzes`, 'POST', { title: 'q2' });   // hostile text, valid numbers (taking, review)
  for (const q of [q1, q2]) {
    for (let i = 0; i < 2; i++) await admin(`/api/quizzes/${q.id}/questions`, 'POST', { text: 'q', type: 'single', options: ['a', 'b'], correct: [0], points: 1, explanation: 'e' });
  }
  await admin(`/api/quizzes/${q2.id}`, 'PUT', { pass_mark: 0, max_attempts: 0 });
  Object.assign(ids, { A: A.id, video: video.id, pdf: pdf.id, text: text.id, q1: q1.id, q2: q2.id });

  set('users', mgr.id, { name: `Mgr ${XN}`, department: X, job_title: X });
  set('users', lrn.id, { name: `Lrn ${XN}`, department: X, job_title: X });
  set('courses', A.id, { title: `Course ${XN}`, description: `Desc ${XN}`, category: X, level: X, thumbnail_url: JS_URLS[0] });
  set('modules', m.id, { title: `Module ${XN}` });
  set('lessons', video.id, { title: `Video ${XN}`, video_url: JS_URLS[0], duration_sec: X, content: `[click](${JS_URLS[0]}) [data](data:text/html,x) ${XN}` });
  set('lessons', pdf.id, { title: `Pdf ${XN}`, attachment_url: JS_URLS[0] });
  set('lessons', text.id, { title: `Text ${XN}`, attachment_url: JS_URLS[2], content: `# ${XN}\n- [x](javascript:window.__xss=7)\n**${X}**` });
  set('quizzes', q1.id, { title: `Quiz1 ${XN}`, description: `QD ${XN}`, pass_mark: X, max_attempts: X, time_limit_min: X, draw_count: X });
  set('quizzes', q2.id, { title: `Quiz2 ${XN}`, description: `QD2 ${XN}` });
  for (const q of [q1, q2]) {
    for (const row of sqlite.prepare('SELECT id FROM questions WHERE quiz_id = ?').all(q.id)) {
      set('questions', row.id, { text: `Q ${XN}`, options: JSON.stringify([`opt ${XN}`, `opt2 ${X}`]), explanation: `Expl ${XN}`, ...(q === q1 ? { points: X } : {}) });
    }
  }
  const thumbs = [JS_URLS[1], JS_URLS[2], JS_URLS[3], CSS_PAYLOAD];
  ids.thumbCourses = [];
  for (const [i, t] of thumbs.entries()) {
    const c = await admin('/api/courses', 'POST', { title: `Thumb ${i}`, description: 'd', published: true });
    set('courses', c.id, { thumbnail_url: t, title: `Thumb ${i} ${X}` });
    ids.thumbCourses.push(c.id);
  }
  // Course C: one hostile text lesson, completed by the learner -> a certificate with a hostile course title.
  const C = await admin('/api/courses', 'POST', { title: 'C', description: 'd', published: true });
  const cm = await admin(`/api/courses/${C.id}/modules`, 'POST', { title: 'M' });
  const cl = await admin(`/api/modules/${cm.id}/lessons`, 'POST', { title: 'cl', type: 'text', content: 'x' });
  for (const id of [A.id, C.id]) assert.equal((await api(lt, `/api/courses/${id}/enroll`, 'POST')).status, 200);
  assert.equal((await api(lt, `/api/lessons/${cl.id}/complete`, 'POST')).status, 200);
  set('courses', C.id, { title: `Cert course ${XN}` });
  ids.C = C.id;
  ids.cert = (await api(lt, '/api/certificates')).data.find(c => c.course_id === C.id).code;
  // A path with hostile title/description, assigned to the learner (path certificate issued: course C is complete).
  const p = await admin('/api/paths', 'POST', { title: 'P', description: 'd', course_ids: [C.id] });
  await admin(`/api/paths/${p.id}/assign`, 'POST', { user_ids: [lrn.id] });
  set('paths', p.id, { title: `Path ${XN}`, description: `PDesc ${XN}` });
  ids.path = p.id;
  const pc = (await api(lt, '/api/certificates')).data.find(c => c.kind === 'path');
  if (pc) { sqlite.prepare('UPDATE path_certificates SET path_title = ?, courses = ? WHERE code = ?').run(`PathCert ${XN}`, JSON.stringify([{ id: C.id, title: `Snap ${XN}` }]), pc.code); ids.pathCert = pc.code; }
  // An appraisal for the learner with a hostile period.
  const ap = await admin('/api/appraisals', 'POST', { employee_id: lrn.id, reviewer_id: mgr.id, period: 'H2' });
  set('appraisals', ap.id, { period: `Period ${XN}`, self_comments: `SC ${XN}` });
  ids.appraisal = ap.id;
}

/** Page that records every frame navigation, to prove no javascript:/data: URL is ever navigated to. */
async function auditedPage() {
  const page = await newPage(browser, srv.base, { viewport: { width: 1280, height: 900 } });
  page.navs = [];
  page.on('framenavigated', f => page.navs.push(f.url()));
  return page;
}
const BAD_SCHEME = /^(javascript|data|vbscript):/i;
/** Assert the current screen is clean of every sink this test plants. */
async function audit(page, label) {
  await page.waitForLoadState('networkidle').catch(() => {});
  const r = await page.evaluate(() => {
    const norm = (v) => String(v || '').replace(/[\u0000-\u0020\u007f-\u00a0]+/g, '').toLowerCase();
    const bad = [];
    for (const el of document.querySelectorAll('*')) {
      for (const a of ['href', 'src', 'action', 'formaction', 'poster', 'xlink:href', 'srcdoc']) {
        const v = el.getAttribute(a);
        if (v != null && (a === 'srcdoc' || /^(javascript|data|vbscript):/.test(norm(v)))) bad.push(`<${el.tagName.toLowerCase()} ${a}="${v.slice(0, 60)}">`);
      }
    }
    const thumbs = [...document.querySelectorAll('.thumb')].map(t => ({
      urls: (getComputedStyle(t).backgroundImage.match(/url\(/g) || []).length,
      color: t.style.getPropertyValue('color'), bgImage: t.style.getPropertyValue('background-image'),
    }));
    return { xss: window.__xss, injected: document.querySelectorAll('img[src="x"], svg[onload]').length, bad, thumbs };
  });
  assert.equal(r.xss, undefined, `${label}: injected script ran (window.__xss = ${r.xss})`);
  assert.equal(r.injected, 0, `${label}: injected element in the DOM`);
  assert.deepEqual(r.bad, [], `${label}: dangerous URL attributes`);
  for (const t of r.thumbs) {
    assert.ok(t.urls <= 1, `${label}: thumbnail url() broke out (${t.urls} url() values)`);
    assert.equal(t.color, '', `${label}: thumbnail style gained a color declaration`);
  }
  assert.deepEqual(page.navs.filter(u => BAD_SCHEME.test(u.trim())), [], `${label}: navigated to a dangerous URL`);
  assert.deepEqual(page.errors, [], `${label}: page errors:\n${page.errors.join('\n')}`);
}
async function visit(page, hash, label, ready) {
  await page.goto('/' + hash);
  await page.locator('#view').waitFor();
  await page.waitForFunction(() => !document.querySelector('#view')?.textContent.startsWith('Loading'), null, { timeout: 15000 });
  if (ready) await ready(page);
  await audit(page, `${label} ${hash}`);
}
/** Click every link inside a container that is not a plain in-app hash link, then audit (no dangerous navigation). */
async function clickLinks(page, selector, label) {
  const links = page.locator(`${selector} a`);
  const n = await links.count();
  for (let i = 0; i < n; i++) {
    const href = (await links.nth(i).getAttribute('href')) || '';
    if (href.startsWith('#/')) continue;
    await links.nth(i).click({ modifiers: ['Alt'] }).catch(() => {});
  }
  await audit(page, `${label} after clicking links in ${selector}`);
}

before(async () => {
  srv = await startServer();
  browser = await launchBrowser();
  adminToken = (await api(null, '/api/auth/login', 'POST', { email: USERS.admin.email, password: USERS.admin.password })).data.token;
  sqlite = new DatabaseSync(srv.dbFile);
  sqlite.exec('PRAGMA busy_timeout = 5000');
  await seedHostile();
});
after(async () => { sqlite?.close(); await browser?.close(); await srv?.stop(); });

describe('Q2 XSS sinks with hostile legacy rows', () => {
  test('Q2 admin: catalog, course, builder, lessons (PDF/video/text), quiz editor and intro, reports, people, paths, certificates, appraisals', async () => {
    const page = await auditedPage();
    await loginAs(page, 'admin');
    await visit(page, '#/dashboard', 'admin');
    await visit(page, '#/catalog', 'admin', p => p.locator('#list a.card').first().waitFor());
    // Thumbnails: the CSS payload stays inside one url(); javascript:/data: thumbnails fall back to the colour tile.
    const tiles = await page.evaluate((cids) => cids.map(id => {
      const card = [...document.querySelectorAll('#list a.card')].find(a => a.getAttribute('href') === `#/course/${id}`);
      const t = card?.querySelector('.thumb');
      return t ? { bg: getComputedStyle(t).backgroundImage, color: getComputedStyle(t).color } : null;
    }), ids.thumbCourses);
    for (const [i, t] of tiles.entries()) {
      assert.ok(t, `thumb course ${i} rendered`);
      if (i < 3) assert.equal(t.bg, 'none', `thumb ${i}: dangerous scheme is not loaded`);
    }
    assert.notEqual(tiles[3].color, 'rgb(255, 0, 0)', 'CSS payload did not set a colour');
    assert.equal((tiles[3].bg.match(/url\(/g) || []).length, 1, 'CSS payload: exactly one url()');
    await visit(page, `#/course/${ids.A}`, 'admin');
    await visit(page, '#/admin/courses', 'admin');
    await visit(page, `#/admin/course/${ids.A}`, 'admin', p => p.locator('[data-addl]').first().waitFor());
    for (const lid of [ids.video, ids.pdf, ids.text]) {
      await page.locator(`[data-editl="${lid}"]`).click();
      await page.locator('#lf').waitFor();
      if (lid === ids.video) {
        // BUG-7 (fixed): the duration probe refuses the unsafe legacy URL, so no request is made and no error is logged.
        await page.locator('#lfDurStatus', { hasText: "Couldn't read the length" }).waitFor({ timeout: 12000 });
        assert.equal(await page.locator('#lf [name=video_url]').inputValue(), JS_URLS[0], 'the stored URL stays visible as text');
      }
      await audit(page, `admin lesson editor ${lid}`);
      await page.locator('#lcancel').click();
    }
    await visit(page, `#/lesson/${ids.pdf}`, 'admin');
    assert.equal(await page.locator('iframe').count(), 0, 'no iframe for a javascript: PDF URL');
    await visit(page, `#/lesson/${ids.video}`, 'admin');
    assert.equal(await page.locator('#vid').count(), 0, 'no <video> for a javascript: video URL');
    await visit(page, `#/lesson/${ids.text}`, 'admin');
    assert.equal(await page.getByRole('link', { name: /Download attachment/ }).count(), 0, 'no download link for java\\tscript:');
    await clickLinks(page, '.lesson-content', 'admin text lesson');
    await visit(page, `#/admin/quiz/${ids.q1}`, 'admin', p => p.locator('#qsDraw').waitFor());
    for (const id of ['qsPass', 'qsAttempts', 'qsTime', 'qsDraw']) {
      assert.equal(await page.locator(`#${id}`).inputValue(), '0', `${id} shows 0, not markup`);
    }
    await visit(page, `#/quiz/${ids.q1}`, 'admin');
    await visit(page, `#/reports/${ids.A}`, 'admin');
    await visit(page, '#/people', 'admin', p => p.locator('[data-edit]').first().waitFor());
    await page.locator(`[data-edit="${ids.lrn}"]`).click();
    await page.locator('#uf').waitFor();
    await audit(page, 'admin edit user form');
    await visit(page, `#/people/${ids.lrn}`, 'admin');
    await visit(page, '#/admin/paths', 'admin');
    await visit(page, `#/admin/path/${ids.path}`, 'admin', p => p.locator('#pfList').waitFor());
    await visit(page, `#/path/${ids.path}`, 'admin');
    await visit(page, '#/appraisals', 'admin');
    await visit(page, `#/appraisal/${ids.appraisal}`, 'admin');
    await closePage(page);
  });

  test('Q2 BUG-7: opening the editor of a legacy video lesson with a javascript: URL makes no request for it', async () => {
    const page = await auditedPage();
    await loginAs(page, 'admin');
    await page.goto(`/#/admin/course/${ids.A}`);
    await page.locator(`[data-editl="${ids.video}"]`).click();
    await page.locator('#lfDurStatus', { hasText: "Couldn't read the length" }).waitFor({ timeout: 12000 });
    await audit(page, 'BUG-7 editor probe');
    // Typed URLs are refused the same way (no probe request, no console error).
    for (const u of [JS_URLS[1], JS_URLS[2]]) {
      await page.locator('#lf [name=video_url]').fill(u);
      await page.locator('#lf [name=video_url]').press('Tab');
      await page.locator('#lfDurStatus', { hasText: "Couldn't read the length" }).waitFor();
      await audit(page, `BUG-7 typed ${JSON.stringify(u.slice(0, 12))}`);
    }
    await closePage(page);
  });

  test('Q2 instructor and manager: catalog, builder, quiz editor, reports, people, team paths, appraisals', async () => {
    const ins = await auditedPage();
    await loginAs(ins, 'instructor');
    for (const h of ['#/catalog', `#/course/${ids.A}`, '#/admin/courses', `#/admin/course/${ids.A}`, `#/admin/quiz/${ids.q1}`, `#/admin/quiz/${ids.q2}`,
      `#/reports/${ids.A}`, '#/admin/paths', `#/path/${ids.path}`, '#/dashboard']) await visit(ins, h, 'instructor');
    await closePage(ins);
    const mgr = await auditedPage();
    await login(mgr, 'hmgr@test.local', PW);
    for (const h of ['#/dashboard', '#/catalog', `#/reports/${ids.A}`, '#/people', `#/people/${ids.lrn}`, '#/paths?tab=team', `#/path/${ids.path}`,
      '#/appraisals', `#/appraisal/${ids.appraisal}`]) await visit(mgr, h, 'manager');
    await closePage(mgr);
  });

  test('Q2 learner: dashboard, catalog, course, lessons, quiz intro/taking/review, paths, certificates (course and path), appraisal', async () => {
    const page = await auditedPage();
    await login(page, 'hlrn@test.local', PW);
    for (const h of ['#/dashboard', '#/catalog', `#/course/${ids.A}`, `#/lesson/${ids.pdf}`, `#/lesson/${ids.video}`, `#/lesson/${ids.text}`]) await visit(page, h, 'learner');
    await clickLinks(page, '.lesson-content', 'learner text lesson');
    await visit(page, `#/quiz/${ids.q1}`, 'learner');
    await visit(page, `#/quiz/${ids.q2}`, 'learner');
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.locator('#quizForm').waitFor();
    await audit(page, 'learner quiz taking');
    await page.locator('#quizForm input').first().check();
    await page.getByRole('button', { name: 'Submit answers' }).click();   // the harness accepts the confirm
    await page.locator('h2', { hasText: /^Review/ }).waitFor();
    await audit(page, 'learner quiz review');
    for (const h of ['#/paths', `#/path/${ids.path}`, '#/certificates', `#/certificate/${ids.cert}`,
      ...(ids.pathCert ? [`#/certificate/${ids.pathCert}`] : []), '#/appraisals', `#/appraisal/${ids.appraisal}`]) await visit(page, h, 'learner');
    await closePage(page);
    // Public (signed-out) certificate views.
    const pub = await auditedPage();
    await visit(pub, `#/certificate/${ids.cert}`, 'public');
    if (ids.pathCert) await visit(pub, `#/certificate/${ids.pathCert}`, 'public');
    await closePage(pub);
  });
});

// ==================================================================== Q2 server validation surfaced in the UI
describe('Q2 server validation messages in the editors', () => {
  const EXPECTED_400 = /^console\.error: Failed to load resource: the server responded with a status of 400\b/;
  async function staffPage() {
    const page = await auditedPage();
    await page.addInitScript(() => {
      window.__toasts = [];
      new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(x => { if (x.classList?.contains('toast')) window.__toasts.push(x.textContent); })))
        .observe(document, { childList: true, subtree: true });
    });
    await loginAs(page, 'admin');
    return page;
  }
  const waitToast = (page, text) => page.waitForFunction(t => window.__toasts.includes(t), text, { timeout: 10000 });
  const clean = async (page, label) => { page.errors = page.errors.filter(e => !EXPECTED_400.test(e)); await audit(page, label); };

  test('Q2: quiz settings out of range get the server 400 as a toast, and nothing is saved', async () => {
    const c = await admin('/api/courses', 'POST', { title: 'Validation course', description: 'd', published: true });
    const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'M' });
    const q = await admin(`/api/modules/${m.id}/quizzes`, 'POST', { title: 'Validation quiz' });
    const page = await staffPage();
    await page.goto(`/#/admin/quiz/${q.id}`);
    await page.locator('#qsSave').waitFor();
    // The number inputs' min/max stop these values in the browser, so the body is rewritten and the REAL server answers.
    const cases = [[{ pass_mark: 150 }, 'Pass mark must be a whole number from 0 to 100'],
      [{ max_attempts: 5000 }, 'Max attempts must be a whole number from 0 to 1000'],
      [{ time_limit_min: 2000 }, 'Time limit must be a whole number of minutes from 0 to 1440']];
    for (const [patch, msg] of cases) {
      await page.route(`**/api/quizzes/${q.id}`, route => route.request().method() === 'PUT'
        ? route.continue({ postData: JSON.stringify({ ...JSON.parse(route.request().postData()), ...patch }) }) : route.continue());
      await page.locator('#qsSave').click();
      await waitToast(page, msg);
      await page.unroute(`**/api/quizzes/${q.id}`);
      assert.equal(await page.locator('#qsSave').isDisabled(), false, 'Save re-enabled');
    }
    const saved = await admin(`/api/quizzes/${q.id}`);
    assert.deepEqual([saved.pass_mark, saved.max_attempts, saved.time_limit_min], [70, 3, 0], 'nothing saved');
    assert.ok(!(await page.evaluate(() => window.__toasts)).includes('Saved'));
    await clean(page, 'quiz settings 400');
    await closePage(page);
  });

  test('Q2: unsafe video, attachment and thumbnail URLs typed by staff get the server 400 and are not saved', async () => {
    const c = await admin('/api/courses', 'POST', { title: 'URL course', description: 'd', published: true });
    const m = await admin(`/api/courses/${c.id}/modules`, 'POST', { title: 'M' });
    const page = await staffPage();
    await page.goto(`/#/admin/course/${c.id}`);
    // Video lesson with a javascript: URL (no probe request: BUG-7), valid duration -> server 400 toast.
    await page.locator(`[data-addl="${m.id}"]`).click();
    await page.getByLabel('Lesson title', { exact: true }).fill('Bad video');
    await page.getByLabel('Video — paste a URL (.mp4/.webm) or upload a file', { exact: true }).fill('javascript:alert(1)');
    await page.getByLabel('Duration', { exact: true }).fill('4:30');
    await page.locator('#lsave').click();
    await waitToast(page, 'Video URL must be an http(s) address or a path starting with /');
    // PDF lesson with a data: attachment (fresh form, so the hidden video URL field is empty).
    await page.locator('#lcancel').click();
    await page.locator(`[data-addl="${m.id}"]`).click();
    await page.getByLabel('Type', { exact: true }).selectOption('pdf');
    await page.getByLabel('Lesson title', { exact: true }).fill('Bad pdf');
    await page.getByLabel('Document (PDF) or attachment', { exact: true }).fill('data:text/html,<b>x</b>');
    await page.locator('#lsave').click();
    await waitToast(page, 'Attachment URL must be an http(s) address or a path starting with /');
    const lessons = (await admin(`/api/courses/${c.id}`)).modules[0].lessons;
    assert.equal(lessons.length, 0, 'no lesson saved');
    // Course settings thumbnail.
    await page.locator('summary', { hasText: 'Course settings' }).click();
    await page.locator('#courseForm [name=thumbnail_url]').fill(' javascript:alert(1)');
    await page.getByRole('button', { name: 'Save course' }).click();
    await waitToast(page, 'Thumbnail URL must be an http(s) address or a path starting with /');
    assert.equal((await admin(`/api/courses/${c.id}`)).thumbnail_url || '', '', 'thumbnail not saved');
    await clean(page, 'URL 400s');
    await closePage(page);
  });
});
