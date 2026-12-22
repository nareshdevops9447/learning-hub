// Learning Hub — single-page front end (vanilla JS, no build step).
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Q2 (tech review T28 m2): a numeric API field rendered into HTML. Anything that is not a finite number renders as 0, never as markup. */
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
/** Q2: URL for href/src. Only http(s) URLs and same-origin paths pass; javascript:, data:, vbscript: and the rest become ''. */
const safeUrl = (u) => {
  const s = String(u ?? '').trim();
  if (!s) return '';
  try { const p = new URL(s, location.href).protocol; return p === 'http:' || p === 'https:' ? s : ''; } catch { return ''; }
};
/** Q2: URL inside CSS url('…'): a safe URL with quotes, parens, backslashes and whitespace percent-encoded (no breaking out of url()). */
const cssUrl = (u) => safeUrl(u).replace(/['"()\\\s]/g, (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
const fmtDate = (d) => d ? new Date(String(d).includes('T') ? d : String(d).replace(' ', 'T') + 'Z').toLocaleDateString() : '—';
const fmtTime = (s) => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const today = () => new Date().toISOString().slice(0, 10);

/** LMS-17 + LMS-19: same rule as the server's passwordOk (6+ characters, not only whitespace). The value is never trimmed when sent. */
const pwProblem = (v) => v.length < 6 || !v.trim();
const ROLE_LABELS = [['learner', 'Learner'], ['manager', 'Manager'], ['instructor', 'Instructor'], ['admin', 'Admin']];
const roleLabel = (r) => (ROLE_LABELS.find(([v]) => v === r) || [r, r])[1];

/** Same rule as the server (LMS-10): trimmed, at most 254 chars, one @, a dot in the domain, no spaces. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validEmail = (v) => v.length <= 254 && EMAIL_RE.test(v);

/** Add or remove one id in an input's aria-describedby, keeping any others (error ids stay first). */
function describedBy(input, id, on) {
  const ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(x => x && x !== id);
  if (on) id.endsWith('Err') ? ids.unshift(id) : ids.push(id);
  if (ids.length) input.setAttribute('aria-describedby', ids.join(' ')); else input.removeAttribute('aria-describedby');
}

/** Inline field error (LMS-7 pattern, shared by LMS-10/11). Text only: msg is set with textContent, never as HTML. */
function setFieldError(input, errId, msg) {
  const el = document.getElementById(errId);
  if (el) el.textContent = msg || '';
  if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  describedBy(input, errId, !!msg);
}

// ---------------------------------------------------------------- state & API
const state = { token: localStorage.getItem('lms_token'), user: null, cleanup: [] };

async function api(path, { method = 'GET', body, raw, headers = {} } = {}) {
  const opts = { method, headers: { ...headers } };
  if (state.token) opts.headers.Authorization = `Bearer ${state.token}`;
  if (raw) opts.body = raw;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/api/auth')) { logout(false); throw new Error('Please sign in again'); }
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status, data });
  return data;
}

// UX M1 (WCAG 4.1.3): one persistent polite live region, created at load, so screen readers announce every toast.
const toastRegion = Object.assign(document.createElement('div'), { id: 'toasts', className: 'toasts' });
toastRegion.setAttribute('role', 'status'); toastRegion.setAttribute('aria-live', 'polite');
document.body.appendChild(toastRegion);
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  toastRegion.appendChild(t); setTimeout(() => t.remove(), Math.max(3200, String(msg).length * 60));   // UX S3 m3: long toasts stay longer
}
const isStaff = () => ['admin', 'instructor'].includes(state.user?.role);
const canReport = () => ['admin', 'instructor', 'manager'].includes(state.user?.role);

function progressBar(pct) {
  pct = num(pct);   // Q2: rendered into title= and style=, so numbers only
  return `<div class="progress ${pct >= 100 ? 'done' : ''}" title="${pct}%"><span style="width:${pct}%"></span></div>`;
}
function statusBadge(e) {
  if (!e) return '';
  if (e.completed_at) return '<span class="badge ok">Completed</span>';
  if (e.due_date && e.due_date < today()) return '<span class="badge bad">Overdue</span>';
  if (e.progress > 0) return '<span class="badge info">In progress</span>';
  return '<span class="badge">Not started</span>';
}
const palette = ['#4f46e5', '#0891b2', '#16a34a', '#c2410c', '#9333ea', '#be123c'];
// Q2: esc() alone is not enough inside style="…url('…')": the browser decodes &#39; back to ' before CSS parsing.
const thumb = (c) => cssUrl(c.thumbnail_url)
  ? `<div class="thumb" style="background:center/cover url('${esc(cssUrl(c.thumbnail_url))}')"></div>`
  : `<div class="thumb" style="background:${palette[c.id % palette.length]}">${esc((c.title || '?')[0])}</div>`;

/** Very small, safe markdown subset: headings, bold, italics, lists, links, paragraphs. */
function md(src) {
  const lines = esc(src || '').split('\n'); let html = '', list = null;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const l of lines) {
    let m;
    if ((m = /^(#{1,3})\s+(.*)/.exec(l))) { close(); html += `<h${m[1].length + 1}>${inline(m[2])}</h${m[1].length + 1}>`; }
    else if ((m = /^\s*[-*]\s+(.*)/.exec(l))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = /^\s*\d+\.\s+(.*)/.exec(l))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
    else if (!l.trim()) close();
    else { close(); html += `<p>${inline(l)}</p>`; }
  }
  close(); return html;
}

// ---------------------------------------------------------------- router
const routes = [];
// Role gates for typed URLs (UX S3 T9 M1), matching the nav: every /admin/* page is staff-only (isStaff),
// reports and the People list need canReport. A route can override with opts { staff, report }.
const REPORT_ROUTES = ['/reports', '/reports/:id', '/people'];
const on = (pattern, fn, opts = {}) => routes.push({ re: new RegExp('^' + pattern.replace(/:(\w+)/g, '([^/]+)') + '$'), fn,
  staff: pattern.startsWith('/admin/'), report: REPORT_ROUTES.includes(pattern), ...opts });
const go = (hash) => { location.hash = hash; };

// BUG-8: every render gets an id. Work that finishes later (a request, a timer, an event from the old view) calls
// the alive() it captured and skips its DOM updates when the page has since been re-rendered or left.
let renderId = 0;
const viewToken = () => { const id = renderId; return () => id === renderId; };

async function router() {
  renderId++;
  const alive = viewToken();
  state.cleanup.splice(0).forEach(fn => { try { fn(); } catch {} });
  // A query part (e.g. #/paths?tab=team) is not part of the route match; views read it from state.query.
  const [hash, qs = ''] = (location.hash.slice(1) || '/dashboard').split('?');
  state.query = new URLSearchParams(qs);
  const r = routes.find(r => r.re.test(hash));
  if (!r) return go('/dashboard');
  let params;
  // A malformed % escape (e.g. #/course/%E0%A4%A) makes decodeURIComponent throw: treat it as not found.
  try { params = r.re.exec(hash).slice(1).map(decodeURIComponent); }
  catch { return go('/dashboard'); }
  if (!r.public && !state.user) {
    if (state.token) { try { state.user = await api('/api/me'); } catch { return renderLogin(); } }
    else return renderLogin();
  }
  // UX S3 T9 M1: staff-only and reporting pages are not rendered for other roles on a typed URL (the server still returns 403).
  if (state.user && ((r.staff && !isStaff()) || (r.report && !canReport()))) {
    toast("You don't have access to that page.");
    return go('/dashboard');
  }
  if (r.bare || !state.user) { $('#root').innerHTML = '<div id="view"></div>'; }
  else { shell(hash); loadNotifications(); }
  const view = $('#view');
  view.innerHTML = '<p class="muted">Loading…</p>';
  try { await r.fn(view, ...params); }
  catch (e) { if (alive()) view.innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; }
  if (!alive()) return;   // BUG-8: a newer render owns the page now; don't scroll or move its focus
  window.scrollTo(0, 0);
  // UX S3 T21 m2 (also T6 m2, T9 m1): a re-render removes the focused element, so focus would drop to <body>.
  // Move it to the new page's h1 unless the handler already placed focus; handlers that focus after `await router()` still win.
  if (!document.activeElement || document.activeElement === document.body) {
    const h1 = $('#view h1');
    if (h1) { if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
  }
}
window.addEventListener('hashchange', router);

function shell(hash) {
  const u = state.user;
  const link = (href, label) => `<a href="#${href}" class="${hash.startsWith(href) ? 'active' : ''}">${label}</a>`;
  $('#root').innerHTML = `
  <div class="topbar"><button class="btn sm" id="menuBtn" aria-label="Menu">☰</button><strong>Learning Hub</strong><span class="spacer"></span>${bellHtml()}</div>
  <div class="app">
    <aside class="sidebar" id="sidebar">
      <div class="brand"><span class="logo">LH</span> Learning Hub${bellHtml()}</div>
      <nav class="nav">
        ${link('/dashboard', 'Dashboard')}
        ${link('/catalog', 'Course catalog')}
        ${link('/my-learning', 'My learning')}
        ${link('/paths', 'My paths')}
        ${link('/certificates', 'Certificates')}
        ${link('/appraisals', 'Appraisals')}
        ${canReport() ? `<div class="section">Manage</div>${link('/reports', 'Progress reports')}${link('/people', u.role === 'manager' ? 'My team' : 'People')}` : ''}
        ${isStaff() ? link('/admin/courses', 'Course builder') + link('/admin/paths', 'Learning paths') : ''}
      </nav>
      <div class="userbox">
        <div><strong>${esc(u.name)}</strong></div>
        <div class="muted small">${esc(u.email)} · ${esc(u.role)}</div>
        <button class="btn sm" id="logoutBtn" style="margin-top:.6rem">Sign out</button>
      </div>
    </aside>
    <main id="view"></main>
  </div>`;
  $('#logoutBtn').onclick = () => logout(true);
  $('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');
  $$('#sidebar a').forEach(a => a.addEventListener('click', () => $('#sidebar').classList.remove('open')));
  bindBell();
}

// ---------------------------------------------------------------- LMS-3: notifications bell
// Fetched in the background on every router() run (no polling); the panel reuses the last result.
// While a refresh is in flight the last good result (for the same user) stays shown, so the badge does not flicker.
const notif = { data: null, userId: null, error: false, loading: false, seq: 0 };
const notifData = () => (notif.data && notif.userId === state.user?.id ? notif.data : null);
const BELL_SVG = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
const CLOCK_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const bellHtml = () => `<div class="bell"><button type="button" class="btn sm bell-btn" aria-expanded="false" aria-controls="notifPanel" aria-label="Notifications">${BELL_SVG}<span class="bell-count" aria-hidden="true" hidden></span></button></div>`;
/** Date-only 'YYYY-MM-DD' → e.g. "3 Dec 2026", formatted in UTC so it never shifts a day. */
const fmtDueDate = (d) => {
  const t = Date.parse(String(d || '').slice(0, 10) + 'T00:00:00Z');
  return Number.isNaN(t) ? esc(d || '—') : new Date(t).toLocaleDateString([], { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
};
const daysLeft = (d) => Math.round((Date.parse(String(d).slice(0, 10)) - Date.parse(today())) / 86400000);
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

async function loadNotifications() {
  const seq = ++notif.seq, userId = state.user?.id;
  notif.loading = true;
  if (notif.error) { notif.error = false; renderPanel(); } // retry: show Loading… instead of the old error
  try {
    const data = await api('/api/notifications');
    if (seq !== notif.seq) return;
    Object.assign(notif, { data, userId, error: false });
  } catch {
    if (seq !== notif.seq) return;
    Object.assign(notif, { data: null, error: true }); // never show a stale or invented count
  } finally {
    if (seq === notif.seq) notif.loading = false;
  }
  if (state.user) { updateBells(); renderPanel(); }
}

function updateBells() {
  const d = notifData(), n = d?.count || 0;
  const label = !d ? 'Notifications' : n ? `Notifications, ${n} item${n === 1 ? '' : 's'}` : 'Notifications, none';
  $$('.bell-btn').forEach(b => b.setAttribute('aria-label', label));
  $$('.bell-count').forEach(c => { c.textContent = n > 9 ? '9+' : String(n); c.hidden = !n; });
}

function notifItem(it) {
  const team = it.type === 'team_overdue';
  let badge;
  if (team || it.type === 'overdue') badge = '<span class="badge bad">Overdue</span>';
  else {
    const d = Math.max(0, daysLeft(it.due_date));
    badge = `<span class="badge warn">${d === 0 ? 'Due today' : `Due in ${d} day${d === 1 ? '' : 's'}`}</span>`;
  }
  const icon = team ? esc(initials(it.user_name)) : it.type === 'overdue' ? '!' : CLOCK_SVG;
  const iconCls = team ? 'icon' : it.type === 'overdue' ? 'icon notif-bad' : 'icon notif-warn';
  const title = team ? `${esc(it.user_name)}: overdue` : esc(it.course_title);
  const sub = team ? `${esc(it.course_title)} · Due ${fmtDueDate(it.due_date)}` : `Due ${fmtDueDate(it.due_date)}`;
  const href = team ? `#/people/${encodeURIComponent(it.user_id)}` : `#/course/${encodeURIComponent(it.course_id)}`;
  return `<a class="item" href="${href}"><span class="${iconCls}" aria-hidden="true">${icon}</span>
    <div class="notif-body"><div class="notif-line"><span class="title">${title}</span>${badge}</div><div class="small muted">${sub}</div></div></a>`;
}

function panelBody() {
  if (notif.error) return `<div class="alert bad notif-error" role="alert">Couldn't load notifications.
    <div style="margin-top:.5rem"><button type="button" class="btn sm" data-notif-retry>Try again</button></div></div>`;
  const d = notifData();
  if (!d) return '<p class="muted" style="padding:1rem;margin:0">Loading…</p>';
  const items = d.items || [];
  if (!items.length) return `<div class="notif-empty"><div><strong>You're all caught up</strong></div><div class="small muted">Nothing is due in the next 3 days.</div></div>`;
  const own = items.filter(i => i.type !== 'team_overdue'), team = items.filter(i => i.type === 'team_overdue');
  const both = own.length && team.length;
  return (own.length ? (both ? '<div class="section">Your courses</div>' : '') + own.map(notifItem).join('') : '')
    + (team.length ? (both ? '<div class="section">Your team</div>' : '') + team.map(notifItem).join('') : '');
}

function renderPanel() {
  const p = $('#notifPanel'); if (!p) return;
  const n = notif.error ? 0 : (notifData()?.count || 0);
  p.innerHTML = `<h2 id="notifTitle">Notifications${n ? ` (${n})` : ''}</h2>${panelBody()}`;
  const retry = $('[data-notif-retry]', p);
  if (retry) retry.onclick = (ev) => { ev.stopPropagation(); loadNotifications(); };
  $$('a.item', p).forEach(a => a.addEventListener('click', () => closePanel(false)));
}

function positionPanel(p, btn) {
  if (matchMedia('(max-width: 860px)').matches) { p.style.top = p.style.left = ''; return; }
  const r = btn.getBoundingClientRect(), w = p.offsetWidth || 360, h = p.offsetHeight;
  const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
  const top = Math.max(8, Math.min(r.bottom + 8, innerHeight - h - 8));
  p.style.left = left + 'px'; p.style.top = top + 'px';
}

function openPanel(btn) {
  closePanel(false);
  $('#sidebar')?.classList.remove('open');
  const p = document.createElement('div');
  p.className = 'card notif-panel'; p.id = 'notifPanel';
  p.setAttribute('role', 'region'); p.setAttribute('aria-labelledby', 'notifTitle');
  btn.after(p); btn.setAttribute('aria-expanded', 'true');
  renderPanel(); positionPanel(p, btn);
  if (notif.error && !notif.loading) loadNotifications(); // refetch on open only when the last fetch failed
}

function closePanel(returnFocus) {
  const p = $('#notifPanel'); if (!p) return;
  const btn = p.previousElementSibling;
  p.remove();
  $$('.bell-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (returnFocus && btn) btn.focus();
}

function bindBell() {
  $$('.bell-btn').forEach(btn => btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (btn.getAttribute('aria-expanded') === 'true') closePanel(false); else openPanel(btn);
  }));
  updateBells();
  const onDocClick = (ev) => { if ($('#notifPanel') && !ev.target.closest('.bell')) closePanel(false); };
  const onKey = (ev) => { if (ev.key === 'Escape' && $('#notifPanel')) { ev.preventDefault(); closePanel(true); } };
  const onResize = () => { const p = $('#notifPanel'); if (p) positionPanel(p, p.previousElementSibling); };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  state.cleanup.push(() => {
    closePanel(false);
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
  });
}

async function logout(callApi) {
  if (callApi) await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.token = null; state.user = null; localStorage.removeItem('lms_token');
  renderLogin();
}

// ---------------------------------------------------------------- auth
function renderLogin(mode = 'login') {
  const reg = mode === 'register';
  $('#root').innerHTML = `
  <div class="auth"><div class="card">
    <div class="brand"><span class="logo">LH</span> Learning Hub</div>
    <h1>${reg ? 'Create account' : 'Sign in'}</h1>
    <p class="muted">${reg ? 'Join as a learner.' : 'Track your courses, assessments and appraisals.'}</p>
    <div id="err" role="alert" aria-live="assertive"></div>
    <form id="authForm"${reg ? ' novalidate' : ''}>
      ${reg ? '<div class="field"><label for="authName">Full name</label><input id="authName" name="name" required autocomplete="name"></div>' : ''}
      <div class="field"><label for="authEmail">Email</label><input id="authEmail" name="email" type="email" required autocomplete="username" autocapitalize="none" spellcheck="false" ${reg ? '' : 'autofocus'}>${reg ? '<div class="field-error" id="authEmailErr"></div>' : ''}</div>
      <div class="field"><label for="authPw">Password</label><input id="authPw" name="password" type="password" required autocomplete="${reg ? 'new-password' : 'current-password'}">${reg ? '<div class="field-error" id="authPwErr"></div>' : ''}</div>
      <button class="btn primary" id="authBtn" style="width:100%;justify-content:center">${reg ? 'Create account' : 'Sign in'}</button>
    </form>
    ${reg ? '' : '<p class="small muted" id="forgotHint">Forgot your password? Ask your administrator for a reset link.</p>'}
    <p class="small"><a href="#" id="switch">${reg ? 'Have an account? Sign in' : 'New here? Create an account'}</a></p>
    ${reg ? '' : `<div class="demo-accounts small muted">Demo accounts:<br>
      ${[['admin', 'admin123'], ['instructor', 'instructor123'], ['manager', 'manager123'], ['learner', 'learner123']]
        .map(([r, p]) => `<button class="btn sm" data-e="${r}@lms.local" data-p="${p}">${r}</button>`).join('')}</div>`}
  </div></div>`;
  $('#switch').onclick = (e) => { e.preventDefault(); renderLogin(reg ? 'login' : 'register'); };
  $$('.demo-accounts button').forEach(b => b.onclick = () => { $('[name=email]').value = b.dataset.e; $('[name=password]').value = b.dataset.p; });
  const emailIn = $('#authEmail');
  const emailErr = (msg) => { $('#err').innerHTML = ''; setFieldError(emailIn, 'authEmailErr', msg); emailIn.focus(); };
  if (reg) emailIn.addEventListener('input', () => setFieldError(emailIn, 'authEmailErr', ''));
  const pwIn = $('#authPw');
  if (reg) pwIn.addEventListener('input', () => setFieldError(pwIn, 'authPwErr', ''));
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    const btn = $('#authBtn'), label = btn.textContent, pw = $('[name=password]');
    if (reg) {
      // LMS-10: client check first (no API call). Empty falls through to the server's "required" message.
      const v = String(body.email || '').trim();
      if (v && !validEmail(v)) return emailErr('Enter a valid email address');
      setFieldError(emailIn, 'authEmailErr', '');
      // LMS-19 AC3: whitespace-only is refused inline with no API call. Empty and short (non-blank) passwords still go to the
      // server's form-level message, as the baseline e2e (validation.e2e.cjs, LMS-10 AC6) requires; see the T5b report.
      if (body.password && !body.password.trim()) { $('#err').innerHTML = ''; setFieldError(pwIn, 'authPwErr', 'Use at least 6 characters.'); return pwIn.focus(); }
      setFieldError(pwIn, 'authPwErr', '');
    }
    btn.disabled = true; btn.textContent = reg ? 'Creating account…' : 'Signing in…';
    $('#err').innerHTML = '';
    try {
      const r = await api(reg ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body });
      state.token = r.token; state.user = r.user; localStorage.setItem('lms_token', r.token);
      if (!location.hash || location.hash === '#/login' || location.hash.startsWith('#/reset/')) location.hash = '/dashboard'; else router();
    } catch (err) {
      btn.disabled = false; btn.textContent = label;
      if (reg) {
        if (err.status === 409 || (err.status === 400 && /valid email/i.test(err.message))) return emailErr(err.message);
        $('#err').innerHTML = `<div class="alert bad">${esc(err.message)}</div>`; return;
      }
      if (err.status === 423) {
        const until = Date.parse(err.data?.locked_until ?? '');
        const n = Number.isFinite(until) ? Math.max(1, Math.ceil((until - Date.now()) / 60000)) : null;
        $('#err').innerHTML = `<div class="alert warn">${esc(err.message)}${n ? `<div class="small">You can try again in about ${n} ${n === 1 ? 'minute' : 'minutes'}.</div>` : ''}</div>`;
        pw.value = '';
      } else if (err.status === 401) {
        $('#err').innerHTML = `<div class="alert bad">${esc(err.message || 'Invalid email or password')}</div>`;
        pw.value = ''; pw.focus();
      } else if (err.status && err.status < 500) {
        $('#err').innerHTML = `<div class="alert bad">${esc(err.message)}</div>`;
      } else {
        $('#err').innerHTML = '<div class="alert bad">Couldn\'t sign you in. Check your connection and try again.</div>';
      }
    }
  };
}

// ---------------------------------------------------------------- dashboard
on('/dashboard', async (view) => {
  const d = await api('/api/dashboard');
  const s = d.summary;
  const cont = d.courses.filter(c => !c.completed_at);
  view.innerHTML = `
    <h1>Welcome back, ${esc(state.user.name.split(' ')[0])}</h1>
    <p class="muted">Here is where your learning stands.</p>
    <div class="stats">
      <div class="card stat"><div class="value">${s.enrolled}</div><div class="label">Courses enrolled</div></div>
      <div class="card stat"><div class="value">${s.completed}</div><div class="label">Completed</div></div>
      <div class="card stat"><div class="value">${s.avg_quiz_score ?? '—'}${s.avg_quiz_score != null ? '%' : ''}</div><div class="label">Avg. assessment score</div></div>
      <div class="card stat"><div class="value">${s.watch_minutes}</div><div class="label">Minutes watched</div></div>
      ${s.overdue ? `<div class="card stat"><div class="value" style="color:var(--bad)">${s.overdue}</div><div class="label">Overdue</div></div>` : ''}
    </div>
    <h2>Continue learning</h2>
    ${cont.length ? `<div class="grid">${cont.map(courseCard).join('')}</div>` : '<p class="muted">Nothing in progress. <a href="#/catalog">Browse the catalog</a>.</p>'}
    ${d.stats ? `
      <h2>Organisation overview</h2>
      <div class="stats">
        <div class="card stat"><div class="value">${d.stats.learners}</div><div class="label">Learners</div></div>
        <div class="card stat"><div class="value">${d.stats.courses}</div><div class="label">Published courses</div></div>
        <div class="card stat"><div class="value">${d.stats.enrollments}</div><div class="label">Enrollments</div></div>
        <div class="card stat"><div class="value">${d.stats.certificates}</div><div class="label">Certificates issued</div></div>
      </div>` : ''}
    ${d.team ? `
      <h2>${state.user.role === 'manager' ? 'My team' : 'Learners'}</h2>
      <div class="card table-wrap"><table>
        <thead><tr><th>Name</th><th>Enrolled</th><th>Completed</th><th style="width:30%">Avg. progress</th><th>Overdue</th></tr></thead>
        <tbody>${d.team.map(t => `<tr>
          <td><a href="#/people/${t.id}">${esc(t.name)}</a><div class="muted small">${esc(t.job_title || '')}</div></td>
          <td>${t.enrolled}</td><td>${t.completed || 0}</td>
          <td><div class="row"><div style="flex:1">${progressBar(t.avg_progress || 0)}</div><span class="small">${t.avg_progress || 0}%</span></div></td>
          <td>${t.overdue ? `<span class="badge bad">${t.overdue}</span>` : '0'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No learners yet.</td></tr>'}
        </tbody></table></div>` : ''}`;
});

function courseCard(c) {
  return `<a class="card" href="#/course/${c.id}" style="color:inherit;text-decoration:none">
    ${thumb(c)}
    <div class="row" style="margin-bottom:.3rem">${c.category ? `<span class="badge">${esc(c.category)}</span>` : ''}${c.enrolled !== false && c.progress != null ? statusBadge(c) : ''}
      ${c.published === 0 ? '<span class="badge warn">Draft</span>' : ''}</div>
    <h3>${esc(c.title)}</h3>
    ${c.description ? `<p class="muted small" style="margin:.2rem 0 .7rem">${esc(c.description).slice(0, 120)}</p>` : ''}
    ${c.progress != null && c.enrolled !== false ? `${progressBar(c.progress)}<div class="row small muted" style="margin-top:.35rem"><span>${c.progress}% complete</span><span class="spacer"></span>${c.due_date ? `<span>Due ${fmtDueDate(c.due_date)}</span>` : ''}</div>` : ''}
  </a>`;
}

// ---------------------------------------------------------------- catalog & my learning
on('/catalog', async (view) => {
  const courses = (await api('/api/courses')).filter(c => c.published);
  const cats = [...new Set(courses.map(c => c.category).filter(Boolean))];
  view.innerHTML = `<h1>Course catalog</h1><p class="muted">${courses.length} courses available</p>
    <div class="row" style="margin:1rem 0"><input id="q" placeholder="Search courses…" style="max-width:320px">
      <select id="cat" style="max-width:200px"><option value="">All categories</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
    <div class="grid" id="list"></div>`;
  const draw = () => {
    const q = $('#q').value.toLowerCase(), cat = $('#cat').value;
    const list = courses.filter(c => (!cat || c.category === cat) && (c.title + ' ' + c.description).toLowerCase().includes(q));
    $('#list').innerHTML = list.map(c => courseCard({ ...c, progress: c.enrolled ? c.progress : null })).join('') || '<p class="muted">No matches.</p>';
  };
  $('#q').oninput = draw; $('#cat').onchange = draw; draw();
});

on('/my-learning', async (view) => {
  const courses = (await api('/api/courses')).filter(c => c.enrolled);
  const groups = [['In progress', courses.filter(c => !c.completed_at && c.progress > 0)],
    ['Not started', courses.filter(c => !c.completed_at && !c.progress)], ['Completed', courses.filter(c => c.completed_at)]];
  view.innerHTML = `<h1>My learning</h1>` + groups.map(([t, list]) =>
    `<h2>${t} <span class="muted small">(${list.length})</span></h2>${list.length ? `<div class="grid">${list.map(courseCard).join('')}</div>` : '<p class="muted small">None.</p>'}`).join('');
});

// ---------------------------------------------------------------- course page
const itemIcon = (it) => it.completed ? '<span class="icon done">✓</span>'
  : it.locked ? '<span class="icon">🔒</span>' : `<span class="icon">${it.kind === 'quiz' ? '?' : it.type === 'video' ? '▶' : '≡'}</span>`;
const itemHref = (it) => `#/${it.kind}/${it.id}`;
function itemMeta(it) {
  if (it.kind === 'quiz') return `${num(it.question_count)} questions · pass ${num(it.pass_mark)}%${it.best_score != null ? ` · best ${num(it.best_score)}%` : ''}`;
  if (it.type === 'video') {
    const pct = it.watched_duration ? Math.min(100, Math.round(it.watched_seconds / it.watched_duration * 100)) : 0;
    return `Video${it.duration_sec ? ' · ' + fmtDuration(it.duration_sec) : ''}${pct && !it.completed ? ` · ${pct}% watched` : ''}`;
  }
  return it.type === 'pdf' ? 'Document' : 'Reading';
}

on('/course/:id', async (view, id) => {
  const c = await api(`/api/courses/${id}`);
  const enrolled = !!c.enrollment || isStaff();
  const pct = c.enrollment?.progress ?? 0;
  const items = c.modules.flatMap(m => [...m.lessons, ...m.quizzes]);
  const nextItem = items.find(i => !i.completed && !i.locked);
  view.innerHTML = `
    <p class="small"><a href="#/catalog">← Catalog</a></p>
    <div class="row" style="align-items:flex-start">
      <div style="flex:1;min-width:260px">
        <div class="row">${c.category ? `<span class="badge">${esc(c.category)}</span>` : ''}<span class="badge">${esc(c.level)}</span>
          ${c.sequential ? '<span class="badge">Sequential</span>' : ''}${c.published ? '' : '<span class="badge warn">Draft</span>'}</div>
        <h1 style="margin-top:.5rem">${esc(c.title)}</h1>
        <p class="muted">${esc(c.description)}</p>
      </div>
      <div class="card" style="width:300px;max-width:100%">
        ${c.enrollment ? `
          <div class="row"><strong>${pct}% complete</strong><span class="spacer"></span>${statusBadge(c.enrollment)}</div>
          <div style="margin:.5rem 0">${progressBar(pct)}</div>
          <div class="small muted">${c.completed_items} of ${c.total_items} items · enrolled ${fmtDate(c.enrollment.enrolled_at)}
          ${c.enrollment.due_date ? `<br>Due ${fmtDueDate(c.enrollment.due_date)}` : ''}</div>
          <div style="margin-top:.8rem" class="row">
            ${nextItem ? `<a class="btn primary" href="${itemHref(nextItem)}">${pct ? 'Continue' : 'Start course'}</a>` : ''}
            ${c.certificate ? `<a class="btn" href="#/certificate/${encodeURIComponent(c.certificate.code)}">View certificate</a>` : ''}
          </div>`
        : `<p class="muted small">${c.total_items} learning items</p>
           <button class="btn primary" id="enrollBtn">Enroll now</button>`}
        ${isStaff() ? `<div class="row" style="margin-top:.6rem"><a class="btn sm" href="#/admin/course/${c.id}">Edit course</a><a class="btn sm" href="#/reports/${c.id}">Report</a></div>` : ''}
      </div>
    </div>
    <h2>Course content</h2>
    ${c.modules.map((m, i) => {
      const its = [...m.lessons, ...m.quizzes]; const done = its.filter(x => x.completed).length;
      return `<div class="module"><div class="module-head"><span>Module ${i + 1}: ${esc(m.title)}</span><span class="spacer"></span><span class="small muted">${done}/${its.length}</span></div>
        ${its.map(it => {
          const inner = `${itemIcon(it)}<div style="flex:1"><div>${esc(it.title)}</div><div class="small muted">${itemMeta(it)}</div></div>
            ${it.kind === 'quiz' ? (it.passed ? '<span class="badge ok">Passed</span>' : it.attempts_used ? '<span class="badge warn">Not passed</span>' : '<span class="badge">Assessment</span>') : ''}`;
          return enrolled && !it.locked ? `<a class="item" href="${itemHref(it)}">${inner}</a>` : `<div class="item ${it.locked ? 'locked' : ''}">${inner}</div>`;
        }).join('') || '<div class="item muted small">No items yet.</div>'}</div>`;
    }).join('') || '<p class="muted">This course has no content yet.</p>'}`;
  const btn = $('#enrollBtn');
  if (btn) btn.onclick = async () => { await api(`/api/courses/${id}/enroll`, { method: 'POST' }); toast('Enrolled!'); router(); };
});

// ---------------------------------------------------------------- lesson player (with progress tracking)
on('/lesson/:id', async (view, id) => {
  const alive = viewToken();   // BUG-8: completion responses, heartbeats and video events can arrive after the learner has left
  const [l] = await Promise.all([api(`/api/lessons/${id}`)]);
  const course = await api(`/api/courses/${l.course.id}`);
  const items = course.modules.flatMap(m => [...m.lessons, ...m.quizzes]);
  // Q2: lesson URLs are staff-entered. Only http(s) and same-origin paths are loaded or linked (no javascript:/data:).
  const videoSrc = safeUrl(l.video_url), attachUrl = safeUrl(l.attachment_url);
  const isVideo = l.type === 'video' && videoSrc;
  view.innerHTML = `
    <p class="small"><a href="#/course/${course.id}">← ${esc(course.title)}</a></p>
    <div class="player-layout">
      <div class="stack">
        <h1>${esc(l.title)}</h1>
        ${isVideo ? `<video id="vid" controls playsinline preload="metadata" src="${esc(videoSrc)}"></video>
          <div class="card small">
            <div class="row"><strong id="watchLabel">Watched 0%</strong><span class="spacer"></span><span id="watchStatus" class="badge ${l.completed ? 'ok' : ''}">${l.completed ? 'Completed' : `Watch ${Math.round(l.required_ratio * 100)}% to complete`}</span></div>
            <div style="margin-top:.4rem" id="watchBar">${progressBar(0)}</div>
            <div class="muted" style="margin-top:.3rem">Progress is saved automatically — you can leave and resume where you stopped. Skipping ahead doesn't count as watching.</div>
          </div>
          <div id="durNotice" role="status"></div>` : ''}
        ${l.type === 'pdf' && attachUrl ? `<iframe src="${esc(attachUrl)}" style="width:100%;height:70vh;border:1px solid var(--border);border-radius:12px"></iframe>` : ''}
        ${attachUrl && l.type !== 'pdf' ? `<p><a class="btn sm" href="${esc(attachUrl)}" target="_blank" rel="noopener">⬇ Download attachment</a></p>` : ''}
        ${l.content ? `<div class="card lesson-content">${md(l.content)}</div>` : ''}
        <div class="row no-print">
          ${l.prev && !l.prev.locked ? `<a class="btn" href="#/${l.prev.kind}/${l.prev.id}">← Previous</a>` : ''}
          <span class="spacer"></span>
          ${!isVideo && !l.completed ? '<button class="btn primary" id="doneBtn">Mark as complete</button>' : ''}
          ${l.next ? `<a class="btn ${l.completed ? 'primary' : ''}" id="nextBtn" href="#/${l.next.kind}/${l.next.id}" ${!l.completed && course.sequential ? 'style="display:none"' : ''}>Next: ${esc(l.next.title)} →</a>` : ''}
        </div>
      </div>
      <aside class="card outline-mini" style="padding:0;overflow:hidden">
        <div style="padding:.8rem 1rem"><strong>${esc(course.title)}</strong>
          <div style="margin-top:.4rem" id="courseBar">${progressBar(course.enrollment?.progress || 0)}</div>
          <div class="small muted" id="coursePct">${course.enrollment?.progress || 0}% complete</div></div>
        ${items.map(it => `<${it.locked ? 'div' : 'a'} class="item ${it.locked ? 'locked' : ''} ${it.kind === 'lesson' && it.id === l.id ? 'current' : ''}" ${it.locked ? '' : `href="${itemHref(it)}"`}>
          ${itemIcon(it)}<span>${esc(it.title)}</span></${it.locked ? 'div' : 'a'}>`).join('')}
      </aside>
    </div>`;

  const onCourseProgress = (cp) => {
    if (!cp) return;
    if (alive()) { $('#courseBar').innerHTML = progressBar(cp.progress); $('#coursePct').textContent = `${cp.progress}% complete`; }
    if (cp.progress === 100) toast('🎉 Course complete — your certificate is ready!');   // toasts live outside the view
  };
  const revealNext = () => { const n = alive() && $('#nextBtn'); if (n) { n.style.display = ''; n.classList.add('primary'); } };

  const doneBtn = $('#doneBtn');
  if (doneBtn) doneBtn.onclick = async () => {
    let r;
    try { r = await api(`/api/lessons/${l.id}/complete`, { method: 'POST' }); } catch (err) { return toast(err.message); }
    doneBtn.remove(); toast('Lesson completed'); onCourseProgress(r.course_progress); revealNext();
  };

  if (!isVideo) return;
  // ---- Video tracking: accumulate real playback time; heartbeat every 10s, on pause, end and page leave.
  const v = $('#vid');
  let lastT = null, pending = 0, completed = !!l.completed, watched = l.watched_seconds || 0;
  // LMS-16: a lesson without a staff-set duration cannot complete (fail closed). Non-blocking: the video still plays.
  // Tech-lead n4: with no staff-set length there is no meaningful "Watched %" (the browser's length is not trusted),
  // so the bar is hidden and the label says why, consistent with the notice. Lessons with a duration are unchanged.
  let noDuration = false;
  const setNoDuration = (on) => {
    if (on === noDuration || !alive()) return;
    noDuration = on;
    const n = $('#durNotice'), st = $('#watchStatus');
    n.innerHTML = on ? `<div class="alert warn">This video can't be marked complete until your instructor sets its length.</div>` : '';
    $('#watchBar').hidden = on;
    if (!completed) { st.textContent = on ? 'Length not set' : `Watch ${Math.round(l.required_ratio * 100)}% to complete`; st.className = on ? 'badge warn' : 'badge'; }
    updateUi(serverDur || v.duration);
  };
  let serverDur = l.duration_sec || 0;
  const updateUi = (dur) => {
    if (!alive()) return;
    if (noDuration) { $('#watchLabel').textContent = 'Progress is saved; completion needs the video length'; return; }
    const pct = dur ? Math.min(100, Math.round(watched / dur * 100)) : 0;
    $('#watchLabel').textContent = `Watched ${pct}%`; $('#watchBar').innerHTML = progressBar(pct);
  };
  if (!completed && !(l.duration_sec > 0)) setNoDuration(true);
  v.addEventListener('loadedmetadata', () => {
    if (!alive()) return;
    if (l.last_position && l.last_position < v.duration - 3) { v.currentTime = l.last_position; toast(`Resuming at ${fmtTime(l.last_position)}`); }
    updateUi(v.duration);
  }, { once: true });
  v.addEventListener('timeupdate', () => {
    const t = v.currentTime;
    if (lastT != null && !v.seeking && !v.paused) {
      const d = t - lastT;
      if (d > 0 && d < 1.5 * Math.max(1, v.playbackRate)) { pending += d; watched = Math.min(v.duration || Infinity, watched + d); updateUi(v.duration); }
    }
    lastT = t;
  });
  v.addEventListener('seeking', () => { lastT = null; });
  const beat = async (useBeacon = false) => {
    if (!v.duration) return;
    const body = { position: v.currentTime, duration: v.duration, watched_delta: pending };
    pending = 0;
    if (useBeacon) {
      fetch(`/api/lessons/${l.id}/progress`, { method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` }, body: JSON.stringify(body) }).catch(() => {});
      return;
    }
    try {
      const r = await api(`/api/lessons/${l.id}/progress`, { method: 'POST', body });
      watched = r.watched_seconds; serverDur = r.duration || 0;
      if (!completed) setNoDuration(!!r.duration_required || !(serverDur > 0));
      updateUi(serverDur || v.duration);
      if (r.just_completed && !completed) {
        completed = true;
        const st = alive() && $('#watchStatus'); if (st) { st.textContent = 'Completed'; st.className = 'badge ok'; }
        toast('Lesson completed ✓'); revealNext(); onCourseProgress(r.course_progress);
      }
    } catch (e) { pending += body.watched_delta; }
  };
  const timer = setInterval(() => { if (!v.paused) beat(); }, 10000);
  const onPause = () => beat();
  v.addEventListener('pause', onPause);
  v.addEventListener('ended', onPause);
  const leave = () => beat(true);
  window.addEventListener('pagehide', leave);
  // BUG-8: on leaving, send the last beat as a beacon, then stop the old video's listeners from starting more requests or DOM updates.
  state.cleanup.push(() => {
    clearInterval(timer); window.removeEventListener('pagehide', leave);
    if (!v.paused || pending) beat(true);
    v.removeEventListener('pause', onPause); v.removeEventListener('ended', onPause);
    v.pause();
  });
});

// ---------------------------------------------------------------- quiz / assessment
on('/quiz/:id', async (view, id) => {
  const q = await api(`/api/quizzes/${id}`);
  const left = q.max_attempts ? q.max_attempts - q.attempts_used : '∞';
  // LMS-6: each attempt may draw k of the n pool questions; an open (unsubmitted) attempt is resumed, never discarded.
  const n = num(q.question_count), k = q.questions_per_attempt == null ? n : num(q.questions_per_attempt), drawn = k > 0 && k < n;
  const open = q.open_attempt;
  const canStart = !q.passed && (left === '∞' || left > 0) && n;
  const timeLeft = open?.deadline ? Math.max(0, (Date.parse(open.deadline) - Date.now()) / 1000) : null;
  view.innerHTML = `
    <p class="small"><a href="#/course/${q.course.id}">← ${esc(q.course.title)}</a></p>
    <h1>${esc(q.title)}</h1>
    ${q.description ? `<p class="muted">${esc(q.description)}</p>` : ''}
    <div class="stats" style="margin:1rem 0">
      <div class="card stat"><div class="value">${drawn ? k : n}</div><div class="label">${drawn ? 'Questions per attempt' : 'Questions'}</div></div>
      <div class="card stat"><div class="value">${num(q.pass_mark)}%</div><div class="label">Pass mark</div></div>
      <div class="card stat"><div class="value">${num(q.time_limit_min) ? num(q.time_limit_min) + 'm' : '—'}</div><div class="label">Time limit</div></div>
      <div class="card stat"><div class="value">${left}</div><div class="label">Attempts left</div></div>
      <div class="card stat"><div class="value">${q.best_score != null ? num(q.best_score) : '—'}${q.best_score != null ? '%' : ''}</div><div class="label">Best score</div></div>
    </div>
    ${q.passed ? '<div class="alert ok">✓ You passed this assessment.</div>' : ''}
    ${!n ? '<p class="muted">This assessment has no questions yet.</p>' : ''}
    ${drawn && (canStart || open) ? `<p class="muted">You'll answer ${k} questions picked at random from ${n}. Each attempt picks a new set.</p>` : ''}
    ${open && n ? `<p class="small muted" id="resumeInfo">You started this attempt on ${esc(fmtDateTime(open.started_at))}. Resume to carry on with the same questions.${timeLeft != null ? ` Time left: ${fmtTime(timeLeft)}.` : ''}</p>
      <button class="btn primary" id="startBtn">Resume assessment</button>`
      : canStart ? '<button class="btn primary" id="startBtn">Start assessment</button>' : ''}
    ${!q.passed && left !== '∞' && left <= 0 ? '<div class="alert bad">No attempts left. Contact your instructor to reset attempts.</div>' : ''}
    ${q.attempts.length ? `<h2>Your attempts</h2><div class="card table-wrap"><table><thead><tr><th>#</th><th>Date</th><th>Score</th><th>Result</th></tr></thead>
      <tbody>${q.attempts.filter(a => a.submitted_at).map((a, i, arr) => `<tr><td>${arr.length - i}</td><td>${fmtDate(a.submitted_at)}</td><td>${num(a.score)}%</td>
      <td>${a.passed ? '<span class="badge ok">Passed</span>' : '<span class="badge bad">Failed</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${isStaff() ? `<p><a class="btn sm" href="#/admin/quiz/${q.id}">Edit questions</a></p>` : ''}`;
  const sb = $('#startBtn'); if (sb) sb.onclick = () => takeQuiz(view, q).catch(err => toast(err.message));
});

async function takeQuiz(view, quiz) {
  const alive = viewToken();   // BUG-8: the start/submit responses can arrive after the learner has left the quiz
  const a = await api(`/api/quizzes/${quiz.id}/start`, { method: 'POST' });
  if (!alive()) return;
  // LMS-6: numbering uses the drawn set (question_count = questions returned), never the pool position.
  const k = a.question_count ?? a.questions.length;
  view.innerHTML = `
    <div class="row"><h1 style="flex:1" tabindex="-1">${esc(quiz.title)}</h1>${a.deadline ? '<span class="badge warn timer" id="timer"></span>' : ''}</div>
    <form id="quizForm">
      <p class="muted small" id="quizProgress">0 of ${k} answered</p>
      ${a.questions.map((qq, i) => `<div class="card question"><fieldset class="qset" aria-labelledby="qL${i} qT${i}">
        <legend class="muted small" id="qL${i}">Question ${i + 1} of ${k}</legend>
        <h3 id="qT${i}">${esc(qq.text)} <span class="muted small">(${num(qq.points)} pt${num(qq.points) > 1 ? 's' : ''}${qq.type === 'multiple' ? ', select all that apply' : ''})</span></h3>
        ${qq.options.map((o, oi) => `<label class="option"><input type="${qq.type === 'multiple' ? 'checkbox' : 'radio'}" name="q${qq.id}" value="${oi}"> ${esc(o)}</label>`).join('')}
      </fieldset></div>`).join('')}
      <button class="btn primary">Submit answers</button>
    </form>`;
  $('h1', view).focus();
  const answeredCount = () => a.questions.filter(qq => $$(`[name=q${qq.id}]:checked`, view).length).length;
  $('#quizForm', view).addEventListener('change', () => { $('#quizProgress', view).textContent = `${answeredCount()} of ${k} answered`; });
  let submitted = false;
  const submit = async () => {
    if (submitted) return; submitted = true;
    const answers = {};
    for (const qq of a.questions) answers[qq.id] = $$(`[name=q${qq.id}]:checked`, view).map(i => Number(i.value));
    const r = await api(`/api/attempts/${a.attempt_id}/submit`, { method: 'POST', body: { answers } });
    if (alive()) showResult(view, quiz, r);
  };
  $('#quizForm', view).onsubmit = (e) => {
    e.preventDefault();
    const unanswered = k - answeredCount();
    if (unanswered && !confirm(`${unanswered} of ${k} questions are unanswered. Submit anyway?`)) return;
    submit().catch(err => { submitted = false; toast(err.message); });
  };
  if (a.deadline) {
    const end = new Date(a.deadline).getTime();
    const tick = () => {
      const s = Math.max(0, (end - Date.now()) / 1000);
      const el = $('#timer', view); if (el) el.textContent = `⏱ ${fmtTime(s)}`;
      if (s <= 0) { clearInterval(t); toast('Time is up — submitting'); submit().catch(e => toast(e.message)); }
    };
    const t = setInterval(tick, 1000); tick(); state.cleanup.push(() => clearInterval(t));
  }
}

function showResult(view, quiz, r) {
  view.innerHTML = `
    <h1>${esc(quiz.title)} — result</h1>
    <div class="alert ${r.passed ? 'ok' : 'bad'}" style="font-size:1.1rem">
      ${r.passed ? '🎉 Passed!' : 'Not passed this time.'} You scored <strong>${num(r.score)}%</strong> (${num(r.points)}/${num(r.max_points)} points). Pass mark: ${num(r.pass_mark)}%.
      ${r.late ? '<br>Submitted after the time limit — answers were not counted.' : ''}
      ${!r.passed && r.attempts_left != null ? `<br>${r.attempts_left} attempt(s) left.` : ''}
    </div>
    ${r.course_progress ? `<div class="card" style="margin-bottom:1rem"><strong>Course progress: ${r.course_progress.progress}%</strong><div style="margin-top:.4rem">${progressBar(r.course_progress.progress)}</div></div>` : ''}
    <h2>Review: the ${r.review.length} ${r.review.length === 1 ? 'question' : 'questions'} in this attempt</h2>
    ${r.review.map((q, i) => `<div class="card question"><h3><span aria-hidden="true">${q.ok ? '✅' : '❌'}</span><span class="sr-only">${q.ok ? 'Correct.' : 'Incorrect.'}</span> ${i + 1}. ${esc(q.text)}</h3>
      ${q.options.map((o, oi) => {
        const isC = q.correct.includes(oi), isG = q.given.includes(oi);
        // UX S3 T15 M3: say in words which option is correct (only after a pass, as before) and which one the learner chose.
        return `<div class="option ${r.passed && isC ? 'correct' : ''} ${isG && !isC ? 'wrong' : ''} ${isG && isC ? 'correct' : ''}"><span aria-hidden="true">${isG ? '●' : '○'}</span> <span class="opt-text">${esc(o)}</span>`
          + `${isG ? ' <span class="badge">Your answer</span>' : ''}${r.passed && isC ? ' <span class="badge ok">Correct answer</span>' : ''}</div>`;
      }).join('')}
      ${r.passed && q.explanation ? `<p class="small muted">${esc(q.explanation)}</p>` : ''}</div>`).join('')}
    ${!r.passed ? '<p class="small muted">Correct answers are revealed once you pass.</p>' : ''}
    <div class="row"><a class="btn" href="#/quiz/${quiz.id}">Back to assessment</a><a class="btn primary" href="#/course/${quiz.course.id}">Back to course</a></div>`;
}

// ---------------------------------------------------------------- learning paths (LMS-5a; ADR-0007; UX docs/design/LMS-5-learning-paths.md)
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Published courses of a path detail, with the counts used on cards and the progress card. */
const pathLive = (p) => { const live = (p.courses || []).filter(c => c.published); return { live, n: live.length, done: live.filter(c => c.completed_at).length }; };
const pathCourseBadge = (c) => c.completed_at ? '<span class="badge ok">Completed</span>'
  : c.due_date && c.due_date < today() ? '<span class="badge bad">Overdue</span>'
  : (c.progress || 0) > 0 ? '<span class="badge info">In progress</span>' : '<span class="badge">Not started</span>';

on('/paths', async (view) => {
  const all = await api('/api/paths');
  const mgr = state.user.role === 'manager';
  const tab = mgr && state.query.get('tab') === 'team' ? 'team' : 'mine';
  const tabs = mgr ? `<div class="row" style="gap:.4rem;margin-bottom:1rem">
      <a class="btn sm${tab === 'mine' ? ' primary' : ''}" href="#/paths"${tab === 'mine' ? ' aria-current="page"' : ''}>My paths</a>
      <a class="btn sm${tab === 'team' ? ' primary' : ''}" href="#/paths?tab=team"${tab === 'team' ? ' aria-current="page"' : ''}>Team paths</a></div>` : '';
  if (tab === 'team') {
    const team = all.filter(p => p.team?.assigned > 0);
    view.innerHTML = `<h1>${mgr ? 'Team paths' : 'My paths'}</h1>${tabs}
      ${team.length ? `<div class="grid">${team.map(p => `<a class="card" href="#/path/${p.id}" style="color:inherit"><h3>${esc(p.title)}</h3>
        <div class="small muted">${p.team.completed} of ${plural(p.team.assigned, 'team member', 'team members')} complete</div></a>`).join('')}</div>`
      : '<p class="muted">No learning paths are assigned to your team yet.</p>'}`;
    return;
  }
  const mine = all.filter(p => p.assigned);
  const details = await Promise.all(mine.map(p => api(`/api/paths/${p.id}`)));   // for "{done} of {n} courses complete"
  view.innerHTML = `<h1>My paths</h1>${tabs}
    ${mine.length ? `<div class="grid">${details.map(p => { const s = pathLive(p); return `<a class="card" href="#/path/${p.id}" style="color:inherit">
      <h3>${esc(p.title)}</h3>${progressBar(p.progress || 0)}
      <div class="small muted" style="margin-top:.4rem">${p.progress || 0}% · ${s.done} of ${plural(s.n, 'course', 'courses')} complete</div>
      ${p.completed ? `<div style="margin-top:.4rem"><span class="badge ok">Completed</span>${p.certificate_code ? ' <span class="small">Certificate ready</span>' : ''}</div>` : ''}</a>`; }).join('')}</div>`
    : '<p class="muted">No learning paths assigned to you yet. Your manager or L&amp;D team assigns paths.</p>'}`;
});

on('/path/:id', async (view, id) => {
  const staff = isStaff();
  const back = staff ? '<a href="#/admin/paths">← Learning paths</a>' : '<a href="#/paths">← My paths</a>';
  let p;
  try { p = await api(`/api/paths/${encodeURIComponent(id)}`); }
  catch (e) {
    if (e.status !== 404) throw e;
    // PO decision (ADR-0007): an unassigned path is a 404 for learners, the same as a deleted one, so one message covers both.
    view.innerHTML = `<h1>This path doesn't exist or isn't assigned to you.</h1><p><a href="#/paths">← My paths</a></p>`;
    return;
  }
  const s = pathLive(p);
  const dues = [...new Set(s.live.map(c => c.due_date).filter(Boolean))];
  const team = canReport();
  const [assignments, users] = team ? await Promise.all([api(`/api/paths/${p.id}/assignments`), api('/api/users')]) : [[], []];
  const assignedIds = new Set(assignments.map(a => a.user_id));
  const assignable = users.filter(u => u.active && !assignedIds.has(u.id));
  view.innerHTML = `<p class="small">${back}${staff ? ` · <a href="#/admin/path/${p.id}">Edit path</a>` : ''}</p>
    <h1>${esc(p.title)}</h1>
    ${p.description ? `<p class="muted">${esc(p.description)}</p>` : ''}
    ${p.certificate_code ? `<div class="alert ok">You completed this path. <a href="#/certificate/${encodeURIComponent(p.certificate_code)}">View your certificate</a></div>` : ''}
    ${!s.n ? '<p class="muted">This path has no published courses right now.</p>' : `
      ${p.assigned ? `<div class="card" style="margin-bottom:1rem"><strong>Path progress: ${p.progress || 0}%</strong>
        <div style="margin-top:.4rem">${progressBar(p.progress || 0)}</div>
        <div class="small muted" style="margin-top:.3rem">${s.done} of ${plural(s.n, 'course', 'courses')} complete${dues.length === 1 ? ` · Due ${esc(fmtDueDate(dues[0]))}` : ''}</div></div>` : ''}
      <div class="module"><div class="module-head">Courses in this path</div>
        <p class="small muted" style="margin:.6rem 1rem">Take the courses in any order. The list shows the suggested order.</p>
        ${(staff ? p.courses : s.live).map((c, i) => `<a class="item" href="#/course/${c.id}">
          <span class="icon ${c.completed_at ? 'done' : ''}" aria-hidden="true">${c.completed_at ? '✓' : i + 1}</span>
          <div class="item-text"><div>${esc(c.title)}</div><div class="small muted">${c.published ? `${c.progress || 0}% complete` : 'Not counted in progress'}</div></div>
          ${c.published ? `<div class="path-bar">${progressBar(c.progress || 0)}</div>${pathCourseBadge(c)}` : '<span class="badge warn">Draft: hidden from learners</span>'}</a>`).join('')}
      </div>`}
    ${team ? `
      <details class="card" style="margin:1rem 0"><summary><strong>Assign learners</strong></summary>
        <form id="paForm" style="margin-top:.8rem" novalidate><div class="form-grid">
          <div class="field">${assignable.length
            ? `<label for="paUsers">Learners</label><select id="paUsers" name="users" multiple size="5" aria-describedby="paUsersHint">${assignable.map(u => `<option value="${u.id}">${esc(u.name)} (${esc(u.role)})</option>`).join('')}</select>
              <div class="field-error" id="paUsersErr"></div>
              <div class="field-hint" id="paUsersHint">Hold Ctrl (Cmd on Mac) to select more than one.</div>`
            : '<span style="display:block;font-size:.85rem;font-weight:600;margin-bottom:.25rem">Learners</span><p class="muted small" id="paEmpty" style="margin:.25rem 0 0">Everyone you can assign already has this path.</p>'}</div>
          <div class="field"><label for="paDue">Due date (optional)</label><input id="paDue" type="date" name="due_date" aria-describedby="paDueHint">
            <div class="field-error" id="paDueErr"></div>
            <div class="field-hint" id="paDueHint">This due date is set on every course in the path.</div></div>
        </div><button class="btn primary" id="paBtn"${assignable.length ? '' : ' disabled aria-describedby="paEmpty"'}>Assign path</button></form></details>
      <h2>Learners</h2>
      <div class="card table-wrap"><table>
        <thead><tr><th>Learner</th><th style="min-width:140px">Path progress</th>${s.live.map((c, i) => `<th title="${esc(c.title)}">C${i + 1}</th>`).join('')}<th>Due</th></tr></thead>
        <tbody>${assignments.map(a => `<tr><td><a href="#/people/${a.user_id}">${esc(a.name)}</a></td>
          <td><div class="row"><div style="flex:1">${progressBar(a.progress)}</div><span class="small">${a.progress}%</span></div></td>
          ${s.live.map(c => { const ac = a.courses.find(x => x.course_id === c.id) || { progress: 0 }; const pc = ac.progress || 0;
            return `<td><span class="cell ${ac.completed_at ? 'done' : pc ? 'part' : ''}" title="${esc(c.title)}: ${pc}%"><span aria-hidden="true">${ac.completed_at ? '✓' : pc ? '•' : ''}</span><span class="sr-only">${esc(c.title)}: ${pc}%</span></span></td>`; }).join('')}
          <td class="small">${a.due_date ? esc(fmtDueDate(a.due_date)) : '—'}</td></tr>`).join('')
          || `<tr><td colspan="${s.n + 3}" class="muted">No one has this path yet. Use Assign learners above.</td></tr>`}</tbody></table></div>
      ${s.n ? `<p class="small muted" id="paKey">${s.live.map((c, i) => `C${i + 1} = ${esc(c.title)}`).join(' · ')} · ✓ complete, • started</p>` : ''}` : ''}`;
  if (!team) return;
  // Assign (Sprint 2 pattern, with the inline "no learner" error from the UX spec instead of a toast).
  const sel = $('#paUsers'), due = $('#paDue'), hint = $('#paDueHint'), btn = $('#paBtn');
  sel?.addEventListener('change', () => setFieldError(sel, 'paUsersErr', ''));
  const onDue = () => {
    setFieldError(due, 'paDueErr', '');
    const past = /^\d{4}-\d{2}-\d{2}$/.test(due.value) && due.value < today();
    hint.textContent = 'This due date is set on every course in the path.' + (past ? ' This date is in the past, so the courses will show as overdue straight away.' : '');
  };
  due.addEventListener('input', onDue); due.addEventListener('change', onDue);
  $('#paForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!sel || btn.disabled) return;
    const user_ids = [...sel.selectedOptions].map(o => Number(o.value));
    if (!user_ids.length) { setFieldError(sel, 'paUsersErr', 'Select at least one learner.'); return sel.focus(); }
    setFieldError(sel, 'paUsersErr', ''); setFieldError(due, 'paDueErr', '');
    btn.disabled = true; btn.textContent = 'Assigning…';
    try { await api(`/api/paths/${p.id}/assign`, { method: 'POST', body: { user_ids, due_date: due.value || null } }); }
    catch (err) {
      btn.disabled = false; btn.textContent = 'Assign path';
      if (err.status === 400 && /due date/i.test(err.message)) { setFieldError(due, 'paDueErr', err.message); return due.focus(); }
      return toast(err.message);
    }
    toast(`Assigned to ${plural(user_ids.length, 'learner', 'learners')}. They're enrolled in every course in this path.`);
    router();
  };
});

on('/admin/paths', async (view) => {
  const list = await api('/api/paths');
  view.innerHTML = `<div class="row"><h1 style="flex:1">Learning paths</h1><a class="btn primary" id="newPath" href="#/admin/path/new">New path</a></div>
    ${list.length ? `<div class="grid">${list.map(p => `<a class="card" href="#/admin/path/${p.id}" style="color:inherit"><h3>${esc(p.title)}</h3>
      <div class="muted small">${plural(p.course_count, 'course', 'courses')} · ${plural(p.team?.assigned || 0, 'learner', 'learners')} assigned</div></a>`).join('')}</div>`
    : '<p class="muted">No learning paths yet. Group courses into a path, such as "New hire onboarding", and assign it in one step.</p>'}`;
});

on('/admin/path/:id', async (view, id) => {
  const isNew = id === 'new';
  const [p, courses] = await Promise.all([isNew ? null : api(`/api/paths/${encodeURIComponent(id)}`), api('/api/courses')]);
  // Local, unsaved list (UX §2.2: order and removal changes are local until Save).
  let items = isNew ? [] : p.courses.map(c => ({ id: c.id, title: c.title, published: c.published }));
  view.innerHTML = `<p class="small"><a href="#/admin/paths">← Learning paths</a>${isNew ? '' : ` · <a href="#/path/${p.id}">Path page (assign, learners)</a>`}</p>
    <h1>${isNew ? 'New path' : `Edit path: ${esc(p.title)}`}</h1>
    <form class="card" id="pf" novalidate>
      <div class="field"><label for="pfTitle">Title</label><input id="pfTitle" name="title" required maxlength="120" value="${esc(p?.title || '')}">
        <div class="field-error" id="pfTitleErr"></div></div>
      <div class="field"><label for="pfDesc">Description (optional)</label><textarea id="pfDesc" name="description" maxlength="2000">${esc(p?.description || '')}</textarea>
        <div class="field-error" id="pfDescErr"></div></div>
      <fieldset class="pf-courses" aria-describedby="pfCoursesErr"><legend>Courses in this path</legend>
        <div id="pfList"></div>
        <div class="field-error" id="pfCoursesErr"></div>
        <div class="field" id="pfAddRow" style="margin-top:.6rem"></div>
      </fieldset>
      <div id="pfLive" class="sr-only" role="status"></div>
      <div class="row" style="margin-top:1rem"><button class="btn primary" id="pfSave">${isNew ? 'Create path' : 'Save path'}</button>
        <a class="btn" href="${isNew ? '#/admin/paths' : `#/path/${p.id}`}" id="pfCancel">Cancel</a>
        ${isNew ? '' : '<span class="spacer"></span><button type="button" class="btn danger" id="pfDelete">Delete path</button>'}</div>
    </form>`;
  const title = $('#pfTitle'), desc = $('#pfDesc'), live = $('#pfLive'), saveBtn = $('#pfSave');
  const saveLabel = saveBtn.textContent;
  const say = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 50); };   // re-announce identical text
  title.addEventListener('input', () => setFieldError(title, 'pfTitleErr', ''));
  desc.addEventListener('input', () => setFieldError(desc, 'pfDescErr', ''));
  const addSel = () => $('#pfAdd');
  const coursesErr = (msg) => {
    const errEl = $('#pfCoursesErr'); if (!errEl) return;   // BUG-8: a save error can arrive after the form is gone
    errEl.textContent = msg || '';
    const a = addSel();
    if (a) { if (msg) a.setAttribute('aria-invalid', 'true'); else a.removeAttribute('aria-invalid'); describedBy(a, 'pfCoursesErr', !!msg); }
  };
  const renderList = () => {
    const n = items.length;
    $('#pfList').innerHTML = n ? `<ol class="path-courses">${items.map((c, i) => `<li class="item">
        <div class="item-text">${i + 1}. ${esc(c.title)}${c.published ? '' : ' <span class="badge warn">Draft: hidden from learners</span>'}</div>
        <div class="pf-btns">
          <button type="button" class="btn sm" data-mv="up" data-cid="${c.id}" aria-label="Move ${esc(c.title)} up"${i === 0 ? ' disabled' : ''}>↑</button>
          <button type="button" class="btn sm" data-mv="down" data-cid="${c.id}" aria-label="Move ${esc(c.title)} down"${i === n - 1 ? ' disabled' : ''}>↓</button>
          <button type="button" class="btn sm danger" data-rm="${c.id}" aria-label="Remove ${esc(c.title)} from this path">Remove</button></div></li>`).join('')}</ol>`
      : '<p class="muted small">No courses yet. Add one below.</p>';
    const inPath = new Set(items.map(c => c.id));
    const options = courses.filter(c => c.published && !inPath.has(c.id)).sort((a, b) => a.title.localeCompare(b.title));
    const hadErr = !!$('#pfCoursesErr').textContent;
    $('#pfAddRow').innerHTML = options.length
      ? `<label for="pfAdd">Add a course</label><div class="row" style="flex-wrap:nowrap"><select id="pfAdd" style="flex:1;min-width:0">${options.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select>
         <button type="button" class="btn" id="pfAddBtn">Add</button></div>`
      : '<p class="muted small">Every published course is already in this path.</p>';
    if (hadErr) coursesErr($('#pfCoursesErr').textContent);
    $$('[data-mv]', $('#pfList')).forEach(b => b.onclick = () => move(Number(b.dataset.cid), b.dataset.mv));
    $$('[data-rm]', $('#pfList')).forEach(b => b.onclick = () => remove(Number(b.dataset.rm)));
    const ab = $('#pfAddBtn'); if (ab) ab.onclick = add;
  };
  const focusMove = (cid, dir) => {
    const btn = $(`[data-mv="${dir}"][data-cid="${cid}"]`);
    (btn && !btn.disabled ? btn : $(`[data-mv="${dir === 'up' ? 'down' : 'up'}"][data-cid="${cid}"]`))?.focus();
  };
  function move(cid, dir) {
    const i = items.findIndex(c => c.id === cid), j = dir === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    renderList(); focusMove(cid, dir);
    say(`${items[j].title} moved to position ${j + 1} of ${items.length}.`);
  }
  function remove(cid) {
    const i = items.findIndex(c => c.id === cid); if (i < 0) return;
    const [gone] = items.splice(i, 1);
    renderList();
    const next = items[i] || items[i - 1];
    (next ? $(`[data-rm="${next.id}"]`) : addSel())?.focus();
    say(`${gone.title} removed from the path.`);
  }
  function add() {
    const a = addSel(); if (!a) return;
    const c = courses.find(x => x.id === Number(a.value)); if (!c) return;
    items.push({ id: c.id, title: c.title, published: !!c.published });
    coursesErr('');
    renderList();
    (addSel() || $(`[data-rm="${c.id}"]`))?.focus();
    say(`${c.title} added at position ${items.length} of ${items.length}.`);
  }
  renderList();
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    if (saveBtn.disabled) return;
    setFieldError(title, 'pfTitleErr', ''); setFieldError(desc, 'pfDescErr', ''); coursesErr('');
    if (!title.value.trim()) { setFieldError(title, 'pfTitleErr', 'Enter a title for the path.'); return title.focus(); }
    if (!items.length) { coursesErr('Add at least one course.'); return addSel()?.focus(); }
    const body = { title: title.value, description: desc.value, course_ids: items.map(c => c.id) };
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    let saved;
    try { saved = await api(isNew ? '/api/paths' : `/api/paths/${p.id}`, { method: isNew ? 'POST' : 'PUT', body }); }
    catch (err) {
      saveBtn.disabled = false; saveBtn.textContent = saveLabel;
      if (err.status === 400 && /title/i.test(err.message)) { setFieldError(title, 'pfTitleErr', err.message); return title.focus(); }
      if (err.status === 400 && /^Description/.test(err.message)) { setFieldError(desc, 'pfDescErr', err.message); return desc.focus(); }
      if (err.status === 400 && /course/i.test(err.message)) { coursesErr(err.message); return (addSel() || $('[data-rm]'))?.focus(); }
      return toast(err.message);
    }
    toast(isNew ? 'Path created' : 'Path saved');
    if (isNew) return go(`/admin/path/${saved.id}`);
    router();
  };
  const del = $('#pfDelete');
  if (del) del.onclick = async () => {
    if (!confirm(`Delete "${p.title}"? Learners keep their course enrolments and progress. The path and its assignments are removed.`)) return;
    try { await api(`/api/paths/${p.id}`, { method: 'DELETE' }); } catch (err) { return toast(err.message); }
    toast('Path deleted'); go('/admin/paths');
  };
});

// ---------------------------------------------------------------- certificates
on('/certificates', async (view) => {
  const list = await api('/api/certificates');
  // LMS-5b: path and course certificates in one list (the server puts path certificates first). Path rows use their
  // stored title (snapshot), never the live path, so a renamed or deleted path still reads the same.
  const isPath = (c) => c.kind === 'path';
  view.innerHTML = `<h1>Certificates</h1>
    ${list.length ? `<div class="grid">${list.map(c => `<a class="card" href="#/certificate/${encodeURIComponent(c.code)}" style="color:inherit">
      <div style="font-size:2rem" aria-hidden="true">🏅</div>
      ${isPath(c) ? '<span class="badge info">Learning path</span>' : '<span class="badge">Course</span>'}
      <h3>${esc(isPath(c) ? c.path_title : c.course_title)}</h3><div class="muted small">Issued ${fmtDate(c.issued_at)} · ${esc(c.code)}</div></a>`).join('')}</div>`
    : '<p class="muted">Complete a course or a learning path to earn a certificate.</p>'}`;
});
on('/certificate/:code', async (view, code) => {
  let c;
  try { c = await api(`/api/certificates/verify/${encodeURIComponent(code)}`); }
  catch (e) {
    if (e.status !== 404) throw e;
    view.innerHTML = `<h1>Certificate not found</h1><p class="muted">Check the code and try again.</p>`;
    return;
  }
  const path = c.kind === 'path';
  const courses = path && Array.isArray(c.courses) ? c.courses : [];
  // UX S3 T25 m2: "← Certificates" only for a signed-in viewer. Public routes skip loading the user, so a stored token is
  // checked here with a plain fetch (no logout/login screen on an expired token: this page must stay public).
  let signedIn = !!state.user;
  if (!signedIn && state.token) {
    signedIn = await fetch('/api/me', { headers: { Authorization: `Bearer ${state.token}` } }).then(r => r.ok).catch(() => false);
  }
  view.innerHTML = `<div class="row no-print" style="margin-bottom:1rem">${signedIn ? '<a href="#/certificates">← Certificates</a>' : ''}<span class="spacer"></span><button class="btn" onclick="print()">Print / Save PDF</button></div>
    <div class="certificate">
      <div style="letter-spacing:.3em;font-size:.8rem">LEARNING HUB</div>
      <h1>Certificate of Completion</h1>
      <p>This certifies that</p><div class="name">${esc(c.name)}</div>
      ${path
        ? `<p>has successfully completed the learning path</p><h2 style="font-size:1.5rem">${esc(c.path_title)}</h2>
           ${courses.length ? `<p>which covers:</p><ul class="cert-courses">${courses.map(x => `<li>${esc(x.title)}</li>`).join('')}</ul>` : ''}`
        : `<p>has successfully completed the course</p><h2 style="font-size:1.5rem">${esc(c.course_title)}</h2>`}
      <p>on ${fmtDate(c.issued_at)}</p>
      <p style="font-size:.8rem;margin-top:2rem">Verification code: <strong>${esc(c.code)}</strong> · verify at ${esc(location.origin)}/#/certificate/${esc(c.code)}</p>
    </div>`;
}, { public: true });

// ---------------------------------------------------------------- appraisals
const STATUS_LABEL = { self_review: ['Self review', 'warn'], manager_review: ['Manager review', 'info'], completed: ['Completed', 'ok'], acknowledged: ['Acknowledged', 'ok'] };
const statusPill = (s) => `<span class="badge ${STATUS_LABEL[s][1]}">${STATUS_LABEL[s][0]}</span>`;

on('/appraisals', async (view) => {
  const list = await api('/api/appraisals');
  const canCreate = ['admin', 'manager'].includes(state.user.role);
  view.innerHTML = `<div class="row"><h1 style="flex:1">Performance appraisals</h1>${canCreate ? '<button class="btn primary" id="newBtn">New appraisal</button>' : ''}</div>
    <p class="muted">Competency-based reviews: self-assessment → manager review → acknowledgement. Each review includes the employee's learning record.</p>
    <div id="newForm"></div>
    <div class="card table-wrap"><table><thead><tr><th>Employee</th><th>Period</th><th>Reviewer</th><th>Status</th><th>Overall</th><th>Updated</th></tr></thead>
    <tbody>${list.map(a => `<tr><td><a href="#/appraisal/${a.id}">${esc(a.employee_name)}</a>${a.employee_id === state.user.id ? ' <span class="badge">You</span>' : ''}</td>
      <td>${esc(a.period)}</td><td>${esc(a.reviewer_name || '—')}</td><td>${statusPill(a.status)}</td>
      <td>${a.overall_rating != null && (a.reviewer_id === state.user.id || state.user.role === 'admin' || ['completed', 'acknowledged'].includes(a.status)) ? a.overall_rating + ' / 5' : '—'}</td><td>${fmtDate(a.updated_at)}</td></tr>`).join('')
      || '<tr><td colspan="6" class="muted">No appraisals yet.</td></tr>'}</tbody></table></div>`;
  const nb = $('#newBtn');
  if (nb) nb.onclick = async () => {
    const users = (await api('/api/users')).filter(u => u.id !== state.user.id && u.active);
    $('#newForm').innerHTML = `<form class="card" id="apForm" style="margin-bottom:1rem"><div class="form-grid">
      <div class="field"><label>Employee</label><select name="employee_id" required>${users.map(u => `<option value="${u.id}">${esc(u.name)} — ${esc(u.job_title || u.role)}</option>`).join('')}</select></div>
      <div class="field"><label>Review period</label><input name="period" required value="${new Date().getFullYear()} ${new Date().getMonth() < 6 ? 'H1' : 'H2'}"></div>
    </div><button class="btn primary">Create</button></form>`;
    $('#apForm').onsubmit = async (e) => {
      e.preventDefault();
      const a = await api('/api/appraisals', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      go(`/appraisal/${a.id}`);
    };
  };
});

on('/appraisal/:id', async (view, id) => {
  const [a, comps] = await Promise.all([api(`/api/appraisals/${id}`), api('/api/competencies')]);
  const me = state.user, isEmp = a.employee_id === me.id, isRev = a.reviewer_id === me.id || me.role === 'admin';
  const selfEdit = isEmp && a.status === 'self_review';
  const mgrEdit = isRev && !isEmp && ['self_review', 'manager_review'].includes(a.status);
  const self = { ...(a.self_ratings || {}) }, mgr = { ...(a.manager_ratings || {}) };
  const L = a.learning_snapshot || a.live_learning;
  const ratingRow = (obj, key, editable, c) => `<div class="rating" data-key="${key}" data-c="${c.id}">${[1, 2, 3, 4, 5].map(n =>
    `<button type="button" class="${obj[c.id] == n ? 'on' : ''}" ${editable ? '' : 'disabled'} data-n="${n}">${n}</button>`).join('')}</div>`;
  view.innerHTML = `
    <p class="small"><a href="#/appraisals">← Appraisals</a></p>
    <div class="row"><h1 style="flex:1">${esc(a.employee_name)} · ${esc(a.period)}</h1>${statusPill(a.status)}</div>
    <p class="muted">${esc(a.job_title || '')} · Reviewer: ${esc(a.reviewer_name || '—')}</p>
    <div class="card"><h3>Learning record ${a.learning_snapshot ? '<span class="badge">snapshot at completion</span>' : '<span class="badge info">live</span>'}</h3>
      <div class="stats">
        <div class="stat"><div class="value">${L.completed}/${L.enrolled}</div><div class="label">Courses completed</div></div>
        <div class="stat"><div class="value">${L.avg_quiz_score ?? '—'}${L.avg_quiz_score != null ? '%' : ''}</div><div class="label">Avg. assessment score</div></div>
        <div class="stat"><div class="value">${L.watch_minutes}</div><div class="label">Minutes of video</div></div>
        <div class="stat"><div class="value" style="${L.overdue ? 'color:var(--bad)' : ''}">${L.overdue}</div><div class="label">Overdue courses</div></div>
      </div>
      <div class="small muted" style="margin-top:.5rem">${L.courses.map(c => `${esc(c.title)}: ${c.progress}%`).join(' · ')}</div>
    </div>
    <h2>Competency ratings <span class="muted small">(1 = needs improvement · 5 = outstanding)</span></h2>
    <div class="card table-wrap"><table><thead><tr><th>Competency</th><th>Self</th>${a.manager_ratings !== null || mgrEdit ? '<th>Manager</th>' : ''}</tr></thead><tbody>
      ${comps.map(c => `<tr><td><strong>${esc(c.name)}</strong><div class="muted small">${esc(c.description || '')}</div></td>
        <td>${ratingRow(self, 'self', selfEdit, c)}</td>${a.manager_ratings !== null || mgrEdit ? `<td>${ratingRow(mgr, 'mgr', mgrEdit, c)}</td>` : ''}</tr>`).join('')}
    </tbody></table></div>
    <div class="form-grid" style="margin-top:1rem">
      <div class="field"><label>Employee self-assessment</label><textarea id="selfC" ${selfEdit ? '' : 'disabled'} placeholder="Achievements, challenges, development needs…">${esc(a.self_comments || '')}</textarea></div>
      ${a.manager_comments !== null || mgrEdit ? `<div class="field"><label>Manager feedback</label><textarea id="mgrC" ${mgrEdit ? '' : 'disabled'}>${esc(a.manager_comments || '')}</textarea></div>` : ''}
    </div>
    ${a.goals || mgrEdit ? `<div class="field"><label>Goals & development plan for next period</label><textarea id="goals" ${mgrEdit ? '' : 'disabled'} placeholder="e.g. Complete 'Effective Communication' by Q1">${esc(a.goals || '')}</textarea></div>` : ''}
    ${a.overall_rating != null ? `<div class="alert"><strong>Overall rating: ${esc(a.overall_rating)} / 5</strong></div>` : ''}
    <div class="row">
      ${selfEdit ? '<button class="btn" id="saveSelf">Save draft</button><button class="btn primary" id="submitSelf">Submit to manager</button>' : ''}
      ${mgrEdit ? '<button class="btn" id="saveMgr">Save draft</button><button class="btn primary" id="completeMgr">Complete review</button>' : ''}
      ${isEmp && a.status === 'completed' ? '<button class="btn primary" id="ack">Acknowledge review</button>' : ''}
    </div>`;
  $$('.rating').forEach(r => r.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    (r.dataset.key === 'self' ? self : mgr)[r.dataset.c] = Number(b.dataset.n);
    $$('button', r).forEach(x => x.classList.toggle('on', x === b));
  }));
  const save = async (body, msg) => { await api(`/api/appraisals/${id}`, { method: 'PUT', body }); toast(msg); router(); };
  const s = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
  s('#saveSelf', () => save({ self_ratings: self, self_comments: $('#selfC').value }, 'Draft saved'));
  s('#submitSelf', () => {
    if (Object.keys(self).length < comps.length) return toast('Rate every competency first');
    save({ self_ratings: self, self_comments: $('#selfC').value, submit: true }, 'Submitted to your manager');
  });
  const mgrBody = () => ({ manager_ratings: mgr, manager_comments: $('#mgrC').value, goals: $('#goals').value });
  s('#saveMgr', () => save(mgrBody(), 'Draft saved'));
  s('#completeMgr', () => {
    if (Object.keys(mgr).length < comps.length) return toast('Rate every competency first');
    if (confirm('Complete this review? The employee will be able to see your ratings.')) save({ ...mgrBody(), complete: true }, 'Review completed');
  });
  s('#ack', () => save({ acknowledge: true }, 'Acknowledged'));
});

// ---------------------------------------------------------------- reports
on('/reports', async (view) => {
  const courses = await api('/api/courses');
  view.innerHTML = `<h1>Progress reports</h1><p class="muted">Pick a course to see every learner's progress.</p>
    <div class="card table-wrap"><table><thead><tr><th>Course</th><th>Status</th><th>Learners</th><th>Lessons</th></tr></thead><tbody>
    ${courses.map(c => `<tr><td><a href="#/reports/${c.id}">${esc(c.title)}</a></td><td>${c.published ? '<span class="badge ok">Published</span>' : '<span class="badge warn">Draft</span>'}</td>
      <td>${c.learner_count}</td><td>${c.lesson_count}</td></tr>`).join('')}</tbody></table></div>`;
}, {});

on('/reports/:id', async (view, id) => {
  const r = await api(`/api/reports/courses/${id}`);
  const avg = r.learners.length ? Math.round(r.learners.reduce((s, l) => s + l.progress, 0) / r.learners.length) : 0;
  const users = canReport() ? await api('/api/users') : [];
  const enrolledIds = new Set(r.learners.map(l => l.id));
  const assignable = users.filter(u => !enrolledIds.has(u.id) && u.active);
  const csv = () => {
    const rows = [['Name', 'Email', 'Progress %', 'Enrolled', 'Due', 'Completed', ...r.items.map(i => i.title)],
      ...r.learners.map(l => [l.name, l.email, l.progress, l.enrolled_at, l.due_date || '', l.completed_at || '',
        ...l.items.map((it, i) => r.items[i].kind === 'quiz' ? (it.score ?? '') : (it.completed ? 'done' : (it.watched_pct ? it.watched_pct + '%' : '')))])];
    const blob = new Blob([rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `progress-${r.course.id}.csv`; a.click();
  };
  view.innerHTML = `<p class="small"><a href="#/reports">← Reports</a></p>
    <div class="row"><h1 style="flex:1">${esc(r.course.title)}</h1><button class="btn" id="csvBtn">Export CSV</button></div>
    <div class="stats" style="margin:1rem 0">
      <div class="card stat"><div class="value">${r.learners.length}</div><div class="label">Learners</div></div>
      <div class="card stat"><div class="value">${r.learners.filter(l => l.completed_at).length}</div><div class="label">Completed</div></div>
      <div class="card stat"><div class="value">${avg}%</div><div class="label">Average progress</div></div>
      <div class="card stat"><div class="value">${r.learners.filter(l => !l.completed_at && l.due_date && l.due_date < today()).length}</div><div class="label">Overdue</div></div>
    </div>
    <details class="card" style="margin-bottom:1rem"><summary><strong>Assign learners</strong></summary>
      <form id="assignForm" style="margin-top:.8rem"><div class="form-grid">
        <div class="field">${assignable.length
          ? `<label for="assignUsers">Learners</label><select id="assignUsers" name="users" multiple size="5" aria-describedby="assignUsersHint">${assignable.map(u => `<option value="${u.id}">${esc(u.name)} (${esc(u.role)})</option>`).join('')}</select>
          <div class="field-hint" id="assignUsersHint">Hold Ctrl (Cmd on Mac) to select more than one.</div>`
          : '<span style="display:block;font-size:.85rem;font-weight:600;margin-bottom:.25rem">Learners</span><p class="muted small" id="assignEmpty" style="margin:.25rem 0 0">Everyone is already enrolled in this course.</p>'}</div>
        <div class="field"><label for="assignDue">Due date (optional)</label><input id="assignDue" type="date" name="due_date">
          <div class="field-error" id="assignDueErr"></div>
          <div class="field-hint" id="assignDueHint"></div></div>
      </div><button class="btn primary" id="assignBtn"${assignable.length ? '' : ' disabled aria-describedby="assignEmpty"'}>Assign course</button></form></details>
    <div class="card table-wrap"><table>
      <thead><tr><th>Learner</th><th style="min-width:140px">Progress</th>${r.items.map((it, i) => `<th title="${esc(it.title)}">${it.kind === 'quiz' ? 'Q' : 'L'}${i + 1}</th>`).join('')}<th>Due</th><th>Last active</th></tr></thead>
      <tbody>${r.learners.map(l => `<tr><td><a href="#/people/${l.id}">${esc(l.name)}</a></td>
        <td><div class="row"><div style="flex:1">${progressBar(l.progress)}</div><span class="small">${l.progress}%</span></div></td>
        ${l.items.map((it, i) => {
          const meta = r.items[i];
          if (meta.kind === 'quiz') return `<td><span class="cell ${it.completed ? 'done' : it.score != null ? 'part' : ''}" title="${esc(meta.title)}: ${it.score ?? 'not attempted'}">${it.score ?? '–'}</span></td>`;
          return `<td><span class="cell ${it.completed ? 'done' : it.watched_pct ? 'part' : ''}" title="${esc(meta.title)}${it.watched_pct ? ': ' + it.watched_pct + '% watched' : ''}">${it.completed ? '✓' : it.watched_pct ? '•' : ''}</span></td>`;
        }).join('')}
        <td class="small">${l.due_date ? fmtDueDate(l.due_date) : '—'}${!l.completed_at && l.due_date && l.due_date < today() ? ' <span class="badge bad">late</span>' : ''}</td>
        <td class="small">${fmtDate(l.last_activity_at)}</td></tr>`).join('') || `<tr><td colspan="${r.items.length + 4}" class="muted">No learners enrolled.</td></tr>`}
      </tbody></table></div>
    <p class="small muted">L = lesson (✓ complete, • partially watched) · Q = assessment best score. Hover a cell for details.</p>`;
  $('#csvBtn').onclick = csv;
  // LMS-11: non-blocking past-date hint (UTC today(), same as the overdue badges) and inline 400 error.
  const due = $('#assignDue'), dueHint = $('#assignDueHint'), assignBtn = $('#assignBtn');
  const onDue = () => {
    setFieldError(due, 'assignDueErr', '');
    const past = /^\d{4}-\d{2}-\d{2}$/.test(due.value) && due.value < today();
    dueHint.textContent = past ? 'This date is in the past, so the course will show as overdue straight away.' : '';
    describedBy(due, 'assignDueHint', past);
  };
  due.addEventListener('input', onDue); due.addEventListener('change', onDue);
  $('#assignForm').onsubmit = async (e) => {
    e.preventDefault();
    const user_ids = [...(e.target.users?.selectedOptions || [])].map(o => Number(o.value));
    if (!user_ids.length) return toast('Select at least one learner');
    setFieldError(due, 'assignDueErr', '');
    assignBtn.disabled = true; assignBtn.textContent = 'Assigning…';
    try {
      await api('/api/enrollments', { method: 'POST', body: { user_ids, course_id: Number(id), due_date: due.value || null } });
    } catch (err) {
      assignBtn.disabled = false; assignBtn.textContent = 'Assign course';
      if (err.status === 400 && /due date/i.test(err.message)) { setFieldError(due, 'assignDueErr', err.message); return due.focus(); }
      return toast(err.message);
    }
    toast(`Assigned to ${user_ids.length} ${user_ids.length === 1 ? 'learner' : 'learners'}`); router();
  };
});

// ---------------------------------------------------------------- people
on('/people', async (view) => {
  const users = await api('/api/users');
  const admin = state.user.role === 'admin';
  const managers = users.filter(u => ['manager', 'admin'].includes(u.role));
  view.innerHTML = `<div class="row"><h1 style="flex:1" tabindex="-1">${state.user.role === 'manager' ? 'My team' : 'People'}</h1>${admin ? '<button class="btn primary" id="addBtn">Add user</button>' : ''}</div>
    <div id="userForm"></div>
    <div class="card table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Manager</th><th>Status</th>${admin ? '<th>Actions</th>' : ''}</tr></thead><tbody>
    ${users.map(u => `<tr><td><a href="#/people/${u.id}">${esc(u.name)}</a><div class="muted small">${esc(u.email)}</div></td><td>${esc(roleLabel(u.role))}</td>
      <td>${esc(u.department || '—')}<div class="muted small">${esc(u.job_title || '')}</div></td><td>${esc(u.manager_name || '—')}</td>
      <td><div class="row" style="gap:.3rem">${u.active ? '<span class="badge ok">Active</span>' : '<span class="badge">Inactive</span>'}${u.locked ? `<span class="badge bad" style="position:relative"${lockTitle(u.locked_until)}>Locked${lockUntil(u.locked_until) ? `<span class="sr-only"> until ${esc(lockUntil(u.locked_until))}</span>` : ''}</span>` : ''}</div></td>
      ${admin ? `<td><div class="row actions" style="gap:.4rem;flex-wrap:nowrap"><button class="btn sm" data-edit="${u.id}">Edit</button>
        <button class="btn sm" data-reset="${u.id}" aria-label="Create reset link for ${esc(u.name)}">Create reset link</button>
        ${u.locked ? `<button class="btn sm" data-unlock="${u.id}" aria-label="Unlock ${esc(u.name)}${lockUntil(u.locked_until) ? ` (locked until ${esc(lockUntil(u.locked_until))})` : ''}">Unlock</button>` : ''}</div></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  const form = (u = {}, opener = null) => {
    // LMS-17/18/25 (UX spec docs/design/LMS-17-18-25-user-forms.md): password hint/error, admin password-change warning, role error.
    const self = !!u.id && u.id === state.user.id;
    const first = String(u.name || '').trim().split(/\s+/)[0] || 'this user';
    $('#userForm').innerHTML = `<form class="card" id="uf" style="margin-bottom:1rem"${u.id ? '' : ' novalidate'}><h3>${u.id ? 'Edit user' : 'New user'}</h3><div class="form-grid">
      <div class="field"><label for="ufName">Name</label><input id="ufName" name="name" required value="${esc(u.name || '')}"></div>
      <div class="field"><label for="ufEmail">Email</label><input id="ufEmail" name="email" type="email" required autocapitalize="none" spellcheck="false" value="${esc(u.email || '')}" ${u.id ? 'disabled' : ''}>${u.id ? '' : '<div class="field-error" id="ufEmailErr"></div>'}</div>
      <div class="field"><label for="ufPw">${u.id ? 'New password (optional)' : 'Password'}</label><input id="ufPw" name="password" autocomplete="new-password" type="password" aria-describedby="ufPwHint" ${u.id ? '' : 'required'}>
        <div class="field-error" id="ufPwErr"></div>
        <div class="field-hint" id="ufPwHint">${u.id ? 'At least 6 characters. Leave empty to keep the current password.' : 'At least 6 characters.'}</div>
        ${u.id ? `<div class="alert warn small" id="ufPwWarn" hidden>${self
          ? 'Saving signs you out on your other devices. You stay signed in here.'
          : `Saving signs ${esc(first)} out on every device and cancels any reset link you sent them. They'll need this new password to sign in.`}</div>` : ''}</div>
      <div class="field"><label for="ufRole">Role</label><select id="ufRole" name="role">${ROLE_LABELS.map(([r, t]) => `<option value="${r}" ${(u.role || 'learner') === r ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <div class="field-error" id="ufRoleErr"></div></div>
      <div class="field"><label for="ufMgr">Manager</label><select id="ufMgr" name="manager_id"><option value="">—</option>${managers.filter(m => m.id !== u.id).map(m => `<option value="${m.id}" ${u.manager_id === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="ufDept">Department</label><input id="ufDept" name="department" value="${esc(u.department || '')}"></div>
      <div class="field"><label for="ufJob">Job title</label><input id="ufJob" name="job_title" value="${esc(u.job_title || '')}"></div>
      ${u.id ? `<div class="field"><span aria-hidden="true" style="display:block;font-size:.85rem;margin-bottom:.25rem">&nbsp;</span><label class="check"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Active</label></div>` : ''}
    </div><div class="row"><button class="btn primary" id="ufSave">Save</button><button type="button" class="btn" id="cancelU">Cancel</button></div></form>`;
    $('#cancelU').onclick = () => { $('#userForm').innerHTML = ''; (opener || $('#view h1'))?.focus(); };   // UX S3 m2
    const emailIn = $('#ufEmail');
    const emailErr = (msg) => { setFieldError(emailIn, 'ufEmailErr', msg); emailIn.focus(); };
    if (!u.id) emailIn.addEventListener('input', () => setFieldError(emailIn, 'ufEmailErr', ''));
    const pwIn = $('#ufPw'), roleIn = $('#ufRole'), pwWarn = $('#ufPwWarn'), save = $('#ufSave');
    const pwErr = (msg) => { setFieldError(pwIn, 'ufPwErr', msg); pwIn.focus(); };
    const roleErr = (msg) => { setFieldError(roleIn, 'ufRoleErr', msg); roleIn.focus(); };
    // Save label: "Save and sign out {first}" while an admin is setting someone else's password (UX §4).
    const saveLabel = () => (pwWarn && !pwWarn.hidden && !self ? `Save and sign out ${first}` : 'Save');
    pwIn.addEventListener('input', () => {
      setFieldError(pwIn, 'ufPwErr', '');
      if (pwWarn) { pwWarn.hidden = !pwIn.value; describedBy(pwIn, 'ufPwWarn', !!pwIn.value); }
      if (!save.disabled) save.textContent = saveLabel();
    });
    roleIn.addEventListener('change', () => setFieldError(roleIn, 'ufRoleErr', ''));
    $('#uf').onsubmit = async (e) => {
      e.preventDefault();
      if (save.disabled) return;
      const b = Object.fromEntries(new FormData(e.target));
      b.manager_id = b.manager_id ? Number(b.manager_id) : null;
      if (u.id) { b.active = !!e.target.active.checked; if (!b.password) delete b.password; }
      else {
        // LMS-10: client check first (no API call). Empty falls through to the server's "required" message.
        const v = String(b.email || '').trim();
        if (v && !validEmail(v)) return emailErr('Enter a valid email address');
        setFieldError(emailIn, 'ufEmailErr', '');
      }
      // LMS-17/19: client check after email (LMS-25 order). Empty Add password goes to the server's "required" message.
      // UX S3 m1: on Add, "required" comes first (LMS-25 order), so the password check waits until Name and Email are filled.
      const requiredOk = !!u.id || (String(b.name || '').trim() && String(b.email || '').trim());
      if (requiredOk && b.password && pwProblem(String(b.password))) return pwErr('Use at least 6 characters.');
      setFieldError(pwIn, 'ufPwErr', ''); setFieldError(roleIn, 'ufRoleErr', '');
      const pwChanged = !!(u.id && b.password);
      // UX m4: busy state so a double click cannot send a second POST (which would get a false 409).
      save.disabled = true; save.textContent = 'Saving…';
      let saved;
      try { saved = await api(u.id ? `/api/users/${u.id}` : '/api/users', { method: u.id ? 'PUT' : 'POST', body: b }); }
      catch (err) {
        save.disabled = false; save.textContent = saveLabel();
        if (!u.id && (err.status === 409 || (err.status === 400 && /valid email/i.test(err.message)))) return emailErr(err.message);
        if (err.status === 400 && /^Password must/.test(err.message)) return pwErr(err.message);
        if (err.status === 400 && /^Role must/.test(err.message)) return roleErr(err.message);
        return toast(err.message);
      }
      toast(!pwChanged ? 'Saved' : self ? 'Password changed. Your other sessions are signed out.'
        : `Password changed. ${u.name} is ${u.locked ? 'unlocked and ' : ''}signed out everywhere, and any reset link you sent them no longer works.`);
      // UX S3 m2: after the re-render, put focus back on that row's Edit button (Add: the new row's, else the h1).
      const newId = u.id || saved?.id || saved?.user?.id;
      await router();
      ($(`[data-edit="${newId}"]`) || $('#view h1'))?.focus();
    };
  };
  const ab = $('#addBtn'); if (ab) ab.onclick = () => form({}, ab);
  $$('[data-edit]').forEach(b => b.onclick = () => form(users.find(u => u.id === Number(b.dataset.edit)), b));
  $$('[data-unlock]').forEach(b => b.onclick = async () => {
    const u = users.find(x => x.id === Number(b.dataset.unlock));
    b.disabled = true; b.textContent = 'Unlocking…';
    try { await api(`/api/users/${u.id}/unlock`, { method: 'POST' }); toast(`${u.name} is unlocked and can sign in now.`); router(); }
    catch (err) { toast(err.message); b.disabled = false; b.textContent = 'Unlock'; }
  });
  $$('[data-reset]').forEach(b => b.onclick = async () => {
    const u = users.find(x => x.id === Number(b.dataset.reset));
    b.disabled = true; b.textContent = 'Creating…';
    try {
      const r = await api(`/api/users/${u.id}/reset-link`, { method: 'POST' });
      b.disabled = false; b.textContent = 'Create reset link';
      resetLinkDialog(u, r, b);
    } catch (err) { toast(err.message); b.disabled = false; b.textContent = 'Create reset link'; }
  });
});

const fmtDateTime = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
/** Local "HH:MM" a lock ends, or '' if unknown. */
function lockUntil(until) {
  const t = Date.parse(until ?? '');
  return Number.isFinite(t) ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
}
function lockTitle(until) {
  const s = lockUntil(until);
  return s ? ` title="Locked until ${esc(s)}"` : '';
}

/** Admin dialog showing a freshly issued one-time reset link (LMS-7, UX spec 2.4). */
function resetLinkDialog(u, { url, expires_at }, opener) {
  $('#resetDialog')?.remove();
  const first = String(u.name || '').split(' ')[0] || 'They';
  const hours = Math.round((Date.parse(expires_at) - Date.now()) / 3600000);
  const d = document.createElement('dialog');
  d.id = 'resetDialog'; d.className = 'dialog';
  d.setAttribute('aria-labelledby', 'resetTitle'); d.setAttribute('aria-describedby', 'resetIntro');
  d.innerHTML = `<h2 id="resetTitle" style="margin-top:0">Reset link for ${esc(u.name)}</h2>
    <p id="resetIntro">Send this link to ${esc(first)}. They can use it once to set a new password.</p>
    <div class="field"><label for="resetUrl">Reset link</label><textarea id="resetUrl" class="link-box" readonly rows="3"></textarea>
      <div class="small muted" id="copyHint" hidden>Press Ctrl+C (⌘C on Mac) to copy.</div></div>
    <p class="small">Expires ${esc(fmtDateTime(expires_at))}${Number.isFinite(hours) && hours > 0 ? ` (in ${hours} ${hours === 1 ? 'hour' : 'hours'})` : ''}.</p>
    <div class="alert small"><span aria-hidden="true">ⓘ</span> Copy it now — it won't be shown again. Any earlier link for this user no longer works.</div>
    ${u.active ? '' : `<div class="alert warn small">${esc(first)}'s account is inactive. They can set a password but can't sign in until you reactivate them.</div>`}
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn primary" id="copyLink">Copy link</button><button type="button" class="btn" id="resetDone">Done</button></div>
    <span class="sr-only" aria-live="polite" id="copyLive"></span>`;
  document.body.appendChild(d);
  const ta = $('#resetUrl', d), copy = $('#copyLink', d);
  ta.value = url;
  ta.addEventListener('focus', () => ta.select());
  let timer;
  copy.onclick = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(url);
      copy.textContent = 'Copied ✓'; $('#copyLive', d).textContent = 'Link copied';
      clearTimeout(timer); timer = setTimeout(() => { copy.textContent = 'Copy link'; $('#copyLive', d).textContent = ''; }, 2000);
    } catch {
      $('#copyHint', d).hidden = false; ta.focus(); ta.select();
    }
  };
  $('#resetDone', d).onclick = () => d.close();
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // backdrop click
  d.addEventListener('close', () => { clearTimeout(timer); d.remove(); if (opener?.isConnected) opener.focus(); });
  state.cleanup.push(() => { if (d.open) d.close(); d.remove(); });
  d.showModal();
  copy.focus();
}

on('/people/:id', async (view, id) => {
  const r = await api(`/api/reports/users/${id}`);
  const s = r.summary;
  view.innerHTML = `<p class="small"><a href="#/people">← People</a></p>
    <h1>${esc(r.user.name)}</h1><p class="muted">${esc(r.user.job_title || roleLabel(r.user.role))} · ${esc(r.user.department || '')} · ${esc(r.user.email)}</p>
    <div class="stats" style="margin:1rem 0">
      <div class="card stat"><div class="value">${s.completed}/${s.enrolled}</div><div class="label">Courses completed</div></div>
      <div class="card stat"><div class="value">${s.avg_quiz_score ?? '—'}${s.avg_quiz_score != null ? '%' : ''}</div><div class="label">Avg. assessment</div></div>
      <div class="card stat"><div class="value">${s.watch_minutes}</div><div class="label">Minutes watched</div></div>
      <div class="card stat"><div class="value">${s.overdue}</div><div class="label">Overdue</div></div>
    </div>
    <h2>Courses</h2>
    <div class="card table-wrap"><table><thead><tr><th>Course</th><th style="width:35%">Progress</th><th>Status</th><th>Due</th><th>Last active</th>${isStaff() ? '<th></th>' : ''}</tr></thead><tbody>
      ${r.courses.map(c => `<tr><td>${canReport() ? `<a href="#/reports/${c.id}">${esc(c.title)}</a>` : esc(c.title)}</td>
        <td><div class="row"><div style="flex:1">${progressBar(c.progress)}</div><span class="small">${c.progress}%</span></div></td>
        <td>${statusBadge(c)}</td><td>${c.due_date ? fmtDueDate(c.due_date) : '—'}</td><td>${fmtDate(c.last_activity_at)}</td>
        ${isStaff() ? `<td><button class="btn sm danger" data-unenroll="${c.enrollment_id}">Unenroll</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="6" class="muted">Not enrolled in any course.</td></tr>'}
    </tbody></table></div>
    <h2>Assessment history</h2>
    <div class="card table-wrap"><table><thead><tr><th>Date</th><th>Course</th><th>Assessment</th><th>Score</th><th>Result</th></tr></thead><tbody>
      ${r.attempts.map(a => `<tr><td>${fmtDate(a.submitted_at)}</td><td>${esc(a.course)}</td><td>${esc(a.quiz)}</td><td>${num(a.score)}%</td>
        <td>${a.passed ? '<span class="badge ok">Passed</span>' : '<span class="badge bad">Failed</span>'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No attempts yet.</td></tr>'}
    </tbody></table></div>`;
  $$('[data-unenroll]').forEach(b => b.onclick = async () => {
    if (!confirm('Remove this enrollment? Progress records for the course are kept but the course will no longer be assigned.')) return;
    await api(`/api/enrollments/${b.dataset.unenroll}`, { method: 'DELETE' }); router();
  });
});

// ---------------------------------------------------------------- course builder (admin / instructor)
on('/admin/courses', async (view) => {
  const courses = await api('/api/courses');
  view.innerHTML = `<div class="row"><h1 style="flex:1">Course builder</h1><button class="btn primary" id="newC">New course</button></div>
    <div id="cform"></div><div class="grid" style="margin-top:1rem">${courses.map(c => `<a class="card" href="#/admin/course/${c.id}" style="color:inherit">
      ${thumb(c)}<div class="row">${c.published ? '<span class="badge ok">Published</span>' : '<span class="badge warn">Draft</span>'}<span class="badge">${c.module_count} modules</span><span class="badge">${c.learner_count} learners</span></div>
      <h3 style="margin-top:.5rem">${esc(c.title)}</h3></a>`).join('')}</div>`;
  $('#newC').onclick = () => {
    $('#cform').innerHTML = courseForm({});
    bindCourseForm(async (b) => { const c = await api('/api/courses', { method: 'POST', body: b }); go(`/admin/course/${c.id}`); });
  };
});

function courseForm(c) {
  return `<form class="card" id="courseForm"><div class="form-grid">
    <div class="field"><label>Title</label><input name="title" required value="${esc(c.title || '')}"></div>
    <div class="field"><label>Category</label><input name="category" value="${esc(c.category || '')}" placeholder="Compliance, Soft skills…"></div>
    <div class="field"><label>Level</label><select name="level">${['Beginner', 'Intermediate', 'Advanced'].map(l => `<option ${c.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field"><label>Thumbnail URL (optional)</label><input name="thumbnail_url" value="${esc(c.thumbnail_url || '')}"></div>
    </div>
    <div class="field"><label>Description</label><textarea name="description">${esc(c.description || '')}</textarea></div>
    <div class="row" style="margin-bottom:.8rem">
      <label class="check"><input type="checkbox" name="sequential" ${c.sequential ?? 1 ? 'checked' : ''}> Sequential (lock items until previous are complete)</label>
      <label class="check"><input type="checkbox" name="published" ${c.published ? 'checked' : ''}> Published</label>
    </div>
    <button class="btn primary">Save course</button></form>`;
}
function bindCourseForm(onSave) {
  $('#courseForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, b = Object.fromEntries(new FormData(f));
    b.sequential = f.sequential.checked; b.published = f.published.checked;
    try { await onSave(b); } catch (err) { toast(err.message); }
  };
}

async function uploadFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads');
    xhr.setRequestHeader('Authorization', `Bearer ${state.token}`);
    xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round(e.loaded / e.total * 100));
    xhr.onload = () => { const d = JSON.parse(xhr.responseText || '{}'); xhr.status < 300 ? resolve(d) : reject(new Error(d.error || 'Upload failed')); };
    xhr.onerror = () => reject(new Error('Upload failed'));
    xhr.send(file);
  });
}

on('/admin/course/:id', async (view, id) => {
  const c = await api(`/api/courses/${id}`);
  // LMS-22: video lessons with no staff-set length can't be completed (LMS-16 fails closed); show them to staff.
  const noLength = (l) => l.type === 'video' && !(Number(l.duration_sec) > 0);
  const noLen = c.modules.flatMap(m => m.lessons).filter(noLength).length;
  view.innerHTML = `<p class="small"><a href="#/admin/courses">← Course builder</a> · <a href="#/course/${c.id}">Preview as learner</a> · <a href="#/reports/${c.id}">Progress report</a></p>
    <h1>${esc(c.title)}</h1>
    <details class="card" style="margin:1rem 0"><summary><strong>Course settings</strong></summary><div style="margin-top:1rem">${courseForm(c)}</div>
      <button class="btn danger" id="delCourse" style="margin-top:.8rem">Delete course</button></details>
    <div class="row"><h2 style="flex:1">Curriculum</h2><button class="btn primary" id="addModule">+ Add module</button></div>
    ${noLen ? `<div class="alert warn" id="noLengthSummary"><strong>${noLen === 1 ? '1 video lesson has no length.' : `${noLen} video lessons have no length.`}</strong> Learners can't complete ${noLen === 1 ? 'it' : 'them'} until you set one.</div>` : ''}
    <div id="mods">${c.modules.map((m, i) => `
      <div class="module"><div class="module-head"><span>Module ${i + 1}:</span><input value="${esc(m.title)}" data-mtitle="${m.id}" aria-label="Module ${i + 1} title" style="flex:1;font-weight:600">
        <button class="btn sm danger" data-delm="${m.id}">Delete</button></div>
        ${m.lessons.map(l => `<div class="item">${itemIcon({ ...l, completed: false, locked: false })}<div class="item-text"><div>${esc(l.title)}</div><div class="small muted">${itemMeta({ ...l, watched_duration: 0 })}${noLength(l) ? ' <span class="badge warn">No length set</span>' : ''}</div></div>
          ${noLength(l)
            ? `<button class="btn sm" data-editl="${l.id}" data-m="${m.id}" data-setlen aria-label="Set length for ${esc(l.title)}">Set length</button>`
            : `<button class="btn sm" data-editl="${l.id}" data-m="${m.id}" aria-label="Edit ${esc(l.title)}">Edit</button>`}<button class="btn sm danger" data-dell="${l.id}" aria-label="Delete ${esc(l.title)}">✕</button></div>`).join('')}
        ${m.quizzes.map(q => `<div class="item"><span class="icon">?</span><div style="flex:1"><div>${esc(q.title)}</div><div class="small muted">${num(q.question_count)} questions${num(q.draw_count) > 0 && num(q.question_count) ? ` · ${Math.min(num(q.draw_count), num(q.question_count))} per attempt` : ''} · pass ${num(q.pass_mark)}% · ${num(q.max_attempts) || '∞'} attempts</div></div>
          <a class="btn sm" href="#/admin/quiz/${q.id}">Questions</a><button class="btn sm danger" data-delq="${q.id}" aria-label="Delete ${esc(q.title)}">✕</button></div>`).join('')}
        <div class="item"><button class="btn sm" data-addl="${m.id}">+ Lesson</button><button class="btn sm" data-addq="${m.id}">+ Assessment</button></div>
        <div data-lform="${m.id}"></div>
      </div>`).join('') || '<p class="muted">Add your first module.</p>'}</div>`;

  bindCourseForm(async (b) => { await api(`/api/courses/${id}`, { method: 'PUT', body: b }); toast('Course saved'); router(); });
  $('#delCourse').onclick = async () => { if (confirm('Delete this course and all learner progress?')) { await api(`/api/courses/${id}`, { method: 'DELETE' }); go('/admin/courses'); } };
  $('#addModule').onclick = async () => { await api(`/api/courses/${id}/modules`, { method: 'POST', body: { title: 'New module' } }); router(); };
  $$('[data-mtitle]').forEach(i => i.onchange = async () => { await api(`/api/modules/${i.dataset.mtitle}`, { method: 'PUT', body: { title: i.value } }); toast('Module renamed'); });
  $$('[data-delm]').forEach(b => b.onclick = async () => { if (confirm('Delete module and its content?')) { await api(`/api/modules/${b.dataset.delm}`, { method: 'DELETE' }); router(); } });
  $$('[data-dell]').forEach(b => b.onclick = async () => { if (confirm('Delete lesson?')) { await api(`/api/lessons/${b.dataset.dell}`, { method: 'DELETE' }); router(); } });
  $$('[data-delq]').forEach(b => b.onclick = async () => { if (confirm('Delete assessment and attempts?')) { await api(`/api/quizzes/${b.dataset.delq}`, { method: 'DELETE' }); router(); } });
  $$('[data-addq]').forEach(b => b.onclick = async () => {
    const q = await api(`/api/modules/${b.dataset.addq}/quizzes`, { method: 'POST', body: { title: 'Module assessment' } });
    go(`/admin/quiz/${q.id}`);
  });
  const allLessons = c.modules.flatMap(m => m.lessons);
  const lessonForm = (moduleId, l = { type: 'video' }, opener = null) => {
    const box = $(`[data-lform="${moduleId}"]`);
    box.innerHTML = `<form class="stack" style="padding:1rem;border-top:1px solid var(--border)" id="lf">
      <div class="form-grid">
        <div class="field"><label for="lfTitle">Lesson title</label><input id="lfTitle" name="title" required value="${esc(l.title || '')}"></div>
        <div class="field"><label for="lfType">Type</label><select id="lfType" name="type">${['video', 'text', 'pdf'].map(t => `<option ${l.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      </div>
      <div class="field" data-for="video"><label for="lfVideoUrl">Video — paste a URL (.mp4/.webm) or upload a file</label>
        <div class="row"><input id="lfVideoUrl" name="video_url" value="${esc(l.video_url || '')}" placeholder="https://…/video.mp4" style="flex:1"><input type="file" aria-label="Upload a video file" accept="video/*" data-up="video_url" style="width:auto"></div>
        <div class="small muted" data-status="video_url"></div></div>
      <div class="field" data-for="video"><label for="lfDuration">Duration</label>
        <input id="lfDuration" name="duration" aria-required="true" autocomplete="off" spellcheck="false"
          placeholder="e.g. 4:30" value="${l.duration_sec > 0 ? esc(fmtDuration(l.duration_sec)) : ''}" style="max-width:12rem" aria-describedby="lfDurHint">
        <div class="field-error" id="lfDurErr"></div>
        <div class="field-hint" id="lfDurHint"></div>
        <div class="field-hint" id="lfDurStatus" role="status"></div></div>
      <div class="field" data-for="pdf"><label for="lfAttachUrl">Document (PDF) or attachment</label>
        <div class="row"><input id="lfAttachUrl" name="attachment_url" value="${esc(l.attachment_url || '')}" style="flex:1"><input type="file" aria-label="Upload a document" data-up="attachment_url" style="width:auto"></div>
        <div class="small muted" data-status="attachment_url"></div></div>
      <div class="field"><label for="lfContent">Content / notes (supports # headings, **bold**, - lists)</label><textarea id="lfContent" name="content">${esc(l.content || '')}</textarea></div>
      <div class="row"><button class="btn primary" id="lsave">${l.id ? 'Save lesson' : 'Add lesson'}</button><button type="button" class="btn" id="lcancel">Cancel</button></div></form>`;
    const f = $('#lf', box);
    // LMS-16: staff-set Duration (seconds, m:ss or h:mm:ss), pre-filled from the video probe. Spec: docs/design/LMS-16-duration-field.md
    const dur = $('#lfDuration', f), durHint = $('#lfDurHint', f), durStatus = $('#lfDurStatus', f), saveBtn = $('#lsave', f);
    const saveLabel = saveBtn.textContent;
    let autoFilled = false, probeSeq = 0;
    const showParsed = () => {
      const v = dur.value.trim(), n = parseDuration(v);
      durHint.textContent = !v ? 'Seconds (270) or minutes:seconds (4:30).'
        : n === null ? 'Use seconds (270), m:ss (4:30) or h:mm:ss (1:04:30).'
        : n < 1 || n > MAX_DURATION ? 'Between 1 second and 24 hours.'
        : `Will be saved as ${n.toLocaleString()} seconds (${fmtDuration(n)}).`;
    };
    let probing = false, typedDuringProbe = false;
    dur.addEventListener('input', () => {
      autoFilled = false; setFieldError(dur, 'lfDurErr', ''); showParsed();
      if (probing) typedDuringProbe = true; else durStatus.textContent = '';   // keep "Reading…" visible while a probe runs
    });
    const prefill = async (url) => {
      const seq = ++probeSeq;
      probing = false;
      if (!url) return;
      // BUG-7: never load a javascript:/data:/other non-http(s) URL (legacy rows, typed URLs). The field keeps the text so staff can fix it.
      if (!safeUrl(url)) {
        if (autoFilled) { dur.value = ''; autoFilled = false; }
        durStatus.textContent = dur.value.trim() ? '' : "Couldn't read the length from this video. Enter it yourself.";
        showParsed();
        return;
      }
      probing = true; typedDuringProbe = false;
      durStatus.textContent = 'Reading the length from the video…';
      const secs = await probeDuration(url).catch(() => 0);
      if (seq !== probeSeq || !f.isConnected) return;   // a newer URL won, or the form was closed
      probing = false;
      // BUG-4: a value the instructor typed while the probe ran always wins over the late probe result.
      if (typedDuringProbe && dur.value.trim()) {
        durStatus.textContent = secs > 0 ? `Kept the length you typed. The video reports ${fmtDuration(secs)}.` : '';
      } else if (secs > 0) {
        dur.value = fmtDuration(secs); autoFilled = true; setFieldError(dur, 'lfDurErr', '');
        durStatus.textContent = 'Filled in from the video. Check it before saving.';
      } else {
        if (autoFilled) { dur.value = ''; autoFilled = false; }
        durStatus.textContent = dur.value.trim() ? '' : "Couldn't read the length from this video. Enter it yourself.";
      }
      showParsed();
    };
    const sync = () => {
      const video = f.type.value === 'video';
      $$('[data-for=video]', f).forEach(el => { el.style.display = video ? '' : 'none'; });
      dur.disabled = !video;   // hidden, so it is left out of the form data and the check
    };
    f.type.onchange = sync; sync(); showParsed();
    f.video_url.addEventListener('change', () => prefill(f.video_url.value.trim()));
    // Editing a legacy lesson saved without a duration: probe once so staff only have to confirm it.
    if (l.type === 'video' && l.video_url && !(l.duration_sec > 0)) prefill(l.video_url);
    $$('[data-up]', f).forEach(inp => inp.onchange = async () => {
      const file = inp.files[0]; if (!file) return;
      const st = $(`[data-status="${inp.dataset.up}"]`, f);
      try {
        const r = await uploadFile(file, p => { st.textContent = `Uploading… ${p}%`; }); f[inp.dataset.up].value = r.url; st.textContent = `Uploaded ${r.name}`;
        if (inp.dataset.up === 'video_url') prefill(r.url);
      } catch (e) { st.textContent = e.message; }
    });
    $('#lcancel', f).onclick = () => { probeSeq++; box.innerHTML = ''; opener?.focus(); };   // LMS-22: focus back to the row button
    const durErr = (msg) => { setFieldError(dur, 'lfDurErr', msg); dur.focus(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (saveBtn.disabled) return;
      const b = Object.fromEntries(new FormData(f));
      delete b.duration;
      if (b.type === 'video') {
        const v = dur.value.trim(), n = parseDuration(v);
        if (!v) return durErr('Enter the video length, for example 4:30.');
        if (n === null) return durErr('Enter the length as seconds (270), m:ss (4:30) or h:mm:ss (1:04:30).');
        if (n < 1) return durErr('The video length must be at least 1 second.');
        if (n > MAX_DURATION) return durErr('The video length must be 24 hours (86400 seconds) or less.');
        b.duration_sec = n;
        setFieldError(dur, 'lfDurErr', '');
      }
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      let savedLesson;
      try {
        savedLesson = await api(l.id ? `/api/lessons/${l.id}` : `/api/modules/${moduleId}/lessons`, { method: l.id ? 'PUT' : 'POST', body: b });
      } catch (err) {
        saveBtn.disabled = false; saveBtn.textContent = saveLabel;
        if (err.status === 400 && /duration/i.test(err.message) && b.type === 'video') return durErr(err.message);
        return toast(err.message);
      }
      toast('Lesson saved');
      // UX S3 T9 m1: after the re-render, focus the saved lesson's row button (Edit, or Set length if still no length).
      await router();
      $(`[data-editl="${savedLesson?.id ?? l.id}"]`)?.focus();
    };
  };
  $$('[data-addl]').forEach(b => b.onclick = () => lessonForm(b.dataset.addl));
  $$('[data-editl]').forEach(b => b.onclick = () => {
    lessonForm(b.dataset.m, allLessons.find(l => l.id === Number(b.dataset.editl)), b);
    if ('setlen' in b.dataset) $('#lfDuration').focus();   // LMS-22: straight to Duration; the probe has already started
  });
});

/** LMS-16: parse "270", "4:30" or "1:04:30" into whole seconds. Returns null when the text is not a valid length. */
const MAX_DURATION = 86400;
function parseDuration(text) {
  const v = String(text || '').trim();
  let m;
  if (/^\d+$/.test(v)) return Number(v);
  if ((m = /^(\d+):([0-5]\d)$/.exec(v))) return Number(m[1]) * 60 + Number(m[2]);
  if ((m = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(v))) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return null;
}
/** 270 -> "4:30", 3870 -> "1:04:30". */
function fmtDuration(sec) {
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

function probeDuration(url) {
  return new Promise((resolve, reject) => {
    if (!safeUrl(url)) return reject(new Error('unsafe url'));   // BUG-7: defence in depth for any caller
    const v = document.createElement('video'); v.preload = 'metadata'; v.src = safeUrl(url);
    v.onloadedmetadata = () => Number.isFinite(v.duration) && v.duration > 0 ? resolve(Math.round(v.duration)) : reject(new Error('no duration')); v.onerror = reject;
    setTimeout(() => reject(new Error('timeout')), 8000);
  });
}

on('/admin/quiz/:id', async (view, id) => {
  const q = await api(`/api/quizzes/${id}`);
  view.innerHTML = `<p class="small"><a href="#/admin/course/${q.course.id}">← ${esc(q.course.title)}</a></p>
    <h1>Assessment: ${esc(q.title)}</h1>
    <form class="card" id="qs"><div class="form-grid">
      <div class="field"><label for="qsTitle">Title</label><input id="qsTitle" name="title" value="${esc(q.title)}"></div>
      <div class="field"><label for="qsPass">Pass mark (%)</label><input id="qsPass" name="pass_mark" type="number" min="0" max="100" value="${num(q.pass_mark)}"></div>
      <div class="field"><label for="qsAttempts">Max attempts (0 = unlimited)</label><input id="qsAttempts" name="max_attempts" type="number" min="0" value="${num(q.max_attempts)}"></div>
      <div class="field"><label for="qsTime">Time limit (minutes, 0 = none)</label><input id="qsTime" name="time_limit_min" type="number" min="0" value="${num(q.time_limit_min)}"></div>
      <div class="field"><label for="qsDraw">Questions per attempt</label>
        <input id="qsDraw" name="draw_count" type="number" inputmode="numeric" step="any" value="${Number(q.draw_count) || 0}" aria-describedby="qsDrawHint" style="max-width:8rem">
        <div class="field-error" id="qsDrawErr"></div>
        <div class="field-hint" id="qsDrawHint"></div></div>
    </div><div class="field"><label for="qsDesc">Description</label><input id="qsDesc" name="description" value="${esc(q.description || '')}"></div>
    <label class="check" style="margin-bottom:.8rem"><input type="checkbox" name="shuffle" ${q.shuffle ? 'checked' : ''}> Shuffle question order</label>
    <button class="btn primary" id="qsSave">Save settings</button></form>
    <h2 id="qsPoolHead">${Number(q.draw_count) > 0 ? 'Questions in the pool' : 'Questions'} (${q.questions.length})</h2>
    ${q.questions.map((qq, i) => `<div class="card question"><div class="row"><h3 style="flex:1">${i + 1}. ${esc(qq.text)}</h3><span class="badge">${esc(qq.type)}</span><span class="badge">${num(qq.points)} pt</span>
      <button class="btn sm danger" data-delqq="${qq.id}">Delete</button></div>
      ${qq.options.map((o, oi) => `<div class="option ${qq.correct.includes(oi) ? 'correct' : ''}">${qq.correct.includes(oi) ? '✓' : '○'} ${esc(o)}</div>`).join('')}
      ${qq.explanation ? `<p class="small muted">Explanation: ${esc(qq.explanation)}</p>` : ''}</div>`).join('')}
    <h2>Add question</h2>
    <form class="card" id="nq">
      <div class="form-grid"><div class="field" style="grid-column:1/-1"><label for="nqText">Question</label><input id="nqText" name="text" required></div>
        <div class="field"><label for="nqType">Type</label><select id="nqType" name="type"><option value="single">Single choice</option><option value="multiple">Multiple choice</option><option value="truefalse">True / False</option></select></div>
        <div class="field"><label for="nqPoints">Points</label><input id="nqPoints" name="points" type="number" min="1" value="1"></div></div>
      <div id="opts"></div>
      <div class="field"><label for="nqExpl">Explanation (shown after passing)</label><input id="nqExpl" name="explanation"></div>
      <button class="btn primary">Add question</button></form>`;
  // LMS-6: Questions per attempt (0 = all), live pool-size hint, inline errors (UX spec docs/design/LMS-6-question-bank.md §2).
  const pool = q.questions.length, drawIn = $('#qsDraw'), drawHint = $('#qsDrawHint'), qsSave = $('#qsSave');
  const AC8 = `Each attempt draws this many questions at random. Leave 0 to ask all ${pool}.`;
  const drawHintText = () => {
    const raw = drawIn.value.trim(), k = raw === '' ? 0 : Number(raw);
    if (!pool) return { lead: 'Add questions first.', rest: 'Each attempt draws this many questions at random.' };
    if (!Number.isInteger(k) || k < 0) return { lead: '', rest: AC8 };
    if (k === 0) return { lead: `All ${pool} questions, every attempt.`, rest: AC8 };
    if (k > pool) return { lead: `Set to ${k}, but the pool has only ${pool}. Each attempt asks all ${pool}.`, rest: '' };
    if (k === pool) return { lead: `All ${pool} questions, in a new order each attempt if Shuffle is on.`, rest: `Leave 0 to ask all ${pool}.` };
    return { lead: `${k} of ${pool} questions per attempt, drawn at random.`, rest: `${AC8}${k < 3 ? ' With so few questions, scores vary a lot between attempts.' : ''}` };
  };
  const showDrawHint = () => {
    const { lead, rest } = drawHintText();
    drawHint.innerHTML = `${lead ? `<strong>${esc(lead)}</strong> ` : ''}${esc(rest)}`;
  };
  const drawErr = (msg) => { setFieldError(drawIn, 'qsDrawErr', msg); drawIn.focus(); };
  drawIn.addEventListener('input', () => { setFieldError(drawIn, 'qsDrawErr', ''); showDrawHint(); });
  showDrawHint();
  $('#qs').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target; const b = Object.fromEntries(new FormData(f));
    ['pass_mark', 'max_attempts', 'time_limit_min'].forEach(k => b[k] = Number(b[k])); b.shuffle = f.shuffle.checked ? 1 : 0;
    const raw = drawIn.value.trim(), k = raw === '' ? 0 : Number(raw);
    // A bad entry in a number input reads as '' with badInput set, so treat that as "not a whole number" too.
    if (drawIn.validity.badInput || !Number.isInteger(k) || k < 0) return drawErr('Enter a whole number, or 0 for all questions.');
    // Pool shrank below the saved value (AC2): leave draw_count unchanged so other settings can still be saved.
    if (k > pool && k === Number(q.draw_count)) delete b.draw_count;
    else if (k > pool) return drawErr(`This quiz has only ${pool} questions. Enter ${pool} or fewer, or 0 for all.`);
    else b.draw_count = k;
    setFieldError(drawIn, 'qsDrawErr', '');
    if (qsSave.disabled) return;
    qsSave.disabled = true; qsSave.textContent = 'Saving…';
    try { await api(`/api/quizzes/${id}`, { method: 'PUT', body: b }); }
    catch (err) {
      if (err.status === 400 && /^Questions per attempt/.test(err.message)) return drawErr(err.message);
      return toast(err.message);
    } finally { qsSave.disabled = false; qsSave.textContent = 'Save settings'; }
    q.draw_count = k;
    const head = $('#qsPoolHead'); if (head) head.textContent = `${k > 0 ? 'Questions in the pool' : 'Questions'} (${pool})`;
    toast('Saved');
  };
  $$('[data-delqq]').forEach(b => b.onclick = async () => { await api(`/api/questions/${b.dataset.delqq}`, { method: 'DELETE' }); router(); });
  const nq = $('#nq');
  const drawOpts = () => {
    const t = nq.type.value;
    // UX S3 T15 M2: each option and each correct-answer marker has a name; the group is a fieldset with a legend.
    if (t === 'truefalse') { $('#opts').innerHTML = `<fieldset class="nq-opts"><legend>Correct answer</legend><label class="check"><input type="radio" name="c" value="0" checked> True</label><label class="check"><input type="radio" name="c" value="1"> False</label></fieldset>`; return; }
    $('#opts').innerHTML = `<fieldset class="nq-opts"><legend>Options (tick the correct ${t === 'multiple' ? 'ones' : 'one'})</legend>${[0, 1, 2, 3].map(i => `<div class="row field">
      <input type="${t === 'multiple' ? 'checkbox' : 'radio'}" name="c" value="${i}" style="width:auto" aria-label="Option ${i + 1} is correct" ${i === 0 ? 'checked' : ''}><input name="opt${i}" aria-label="Option ${i + 1}${i > 1 ? ' (optional)' : ''}" placeholder="Option ${i + 1}${i > 1 ? ' (optional)' : ''}" style="flex:1"></div>`).join('')}</fieldset>`;
  };
  nq.type.onchange = drawOpts; drawOpts();
  nq.onsubmit = async (e) => {
    e.preventDefault();
    const t = nq.type.value;
    let options = t === 'truefalse' ? ['True', 'False'] : [0, 1, 2, 3].map(i => nq[`opt${i}`].value.trim());
    const checked = $$('[name=c]:checked', nq).map(i => Number(i.value));
    // drop empty options and remap correct indexes
    const keep = options.map((o, i) => o ? i : -1).filter(i => i >= 0);
    const correct = checked.filter(i => keep.includes(i)).map(i => keep.indexOf(i));
    options = keep.map(i => options[i]);
    try {
      await api(`/api/quizzes/${id}/questions`, { method: 'POST', body: { text: nq.text.value, type: t, options, correct, points: Number(nq.points.value), explanation: nq.explanation.value } });
      toast('Question added'); router();
    } catch (err) { toast(err.message); }
  };
});

// ---------------------------------------------------------------- password reset (public, no app shell)
on('/reset/:token', async (view, token) => {
  const prevTitle = document.title;
  document.title = 'Reset password · Learning Hub';
  state.cleanup.push(() => { document.title = prevTitle; });
  const card = (inner) => {
    view.innerHTML = `<div class="auth"><div class="card"><div class="brand"><span class="logo">LH</span> Learning Hub</div>${inner}</div></div>`;
  };
  const focusH1 = () => $('h1', view)?.focus();
  // Drop the token from the address bar and history once it is spent or rejected. replaceState fires no
  // hashchange, so links to #/dashboard must re-run the router themselves (the hash no longer changes).
  const forgetToken = () => { try { history.replaceState(null, '', '#/dashboard'); } catch {} };
  const toDashboard = (sel, before) => {
    $(sel, view).onclick = (e) => { e.preventDefault(); before?.(); router(); };
  };
  const invalid = () => {
    forgetToken();
    card(`<h1 tabindex="-1">Link not valid</h1>
      <div class="alert bad">This reset link is invalid or has expired. Ask your administrator for a new one.</div>
      <a class="btn" id="toSignIn" href="#/dashboard">Go to sign in</a>`);
    toDashboard('#toSignIn');
    focusH1();
  };
  if (!/^[0-9a-f]{64}$/.test(token)) return invalid();

  const check = async () => {
    card('<h1 tabindex="-1">Reset password</h1><p class="muted">Checking your link…</p>');
    let info;
    try { info = await api('/api/auth/reset/check', { method: 'POST', body: { token } }); }
    catch (err) {
      if (err.status === 400) return invalid();
      card(`<h1 tabindex="-1">Reset password</h1>
        <div class="alert bad">Couldn't check your link. Check your connection and try again.</div>
        <button class="btn" id="retryCheck">Try again</button>`);
      $('#retryCheck', view).onclick = check;
      return focusH1();
    }
    if (!view.isConnected) return;
    showForm(info);
  };

  const showForm = (info) => {
    card(`<h1 tabindex="-1">Set a new password</h1>
      <p class="muted">For ${esc(info.email_hint)}. Use at least 6 characters.${info.expires_at ? ` Link expires ${esc(fmtDateTime(info.expires_at))}.` : ''}</p>
      <div id="resetErr" role="alert"></div>
      <form id="resetForm" novalidate>
        <div class="field"><label for="pw">New password</label>
          <input id="pw" name="password" type="password" autocomplete="new-password" minlength="6" required>
          <div class="field-error" id="pwErr"></div></div>
        <div class="field"><label for="pw2">Confirm new password</label>
          <input id="pw2" name="password2" type="password" autocomplete="new-password" minlength="6" required>
          <div class="field-error" id="pw2Err"></div></div>
        <button class="btn primary" id="setPw" style="width:100%;justify-content:center">Set password</button>
      </form>
      <p class="small"><a href="#/dashboard">Back to sign in</a></p>`);
    const f = $('#resetForm', view), pw = f.password, pw2 = f.password2, btn = $('#setPw', view);
    const setErr = setFieldError;
    pw.addEventListener('input', () => setErr(pw, 'pwErr', ''));
    pw2.addEventListener('input', () => setErr(pw2, 'pw2Err', ''));
    pw.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      $('#resetErr', view).innerHTML = '';
      const short = pwProblem(pw.value), mismatch = pw2.value !== pw.value;
      setErr(pw, 'pwErr', short ? 'Use at least 6 characters.' : '');
      setErr(pw2, 'pw2Err', mismatch ? "Passwords don't match." : '');
      if (short) return pw.focus();
      if (mismatch) return pw2.focus();
      btn.disabled = true; btn.textContent = 'Saving…'; pw.readOnly = pw2.readOnly = true;
      try {
        await api('/api/auth/reset', { method: 'POST', body: { token, password: pw.value } });
      } catch (err) {
        btn.disabled = false; btn.textContent = 'Set password'; pw.readOnly = pw2.readOnly = false;
        if (err.status === 400 && /least 6/i.test(err.message)) { setErr(pw, 'pwErr', err.message); return pw.focus(); }
        if (err.status === 400) return invalid();
        $('#resetErr', view).innerHTML = '<div class="alert bad">Couldn\'t update your password. Check your connection and try again.</div>';
        return;
      }
      card(`<h1 tabindex="-1">Password updated</h1>
        <div class="alert ok">Your password has been changed. Sign in with your new password.</div>
        <a class="btn primary" id="toSignIn" href="#/dashboard" style="width:100%;justify-content:center">Sign in</a>`);
      forgetToken();
      toDashboard('#toSignIn', () => { state.token = null; state.user = null; localStorage.removeItem('lms_token'); });
      focusH1();
    };
  };
  await check();
}, { public: true, bare: true });

// ---------------------------------------------------------------- boot
router();
