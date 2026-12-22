// CI-1: turn a failed `npm run e2e` (node:test TAP output in e2e-output.log) into GitHub annotations,
// because job logs need authentication but annotations and the step summary are readable. Runs only on failure.
// The log is DATA: every value is escaped for workflow commands, nothing is evaluated, and the script never
// exits non-zero (the e2e step itself already failed the job).
// Usage: node .github/scripts/e2e-failure-summary.mjs [log-file]   (env: GITHUB_STEP_SUMMARY)
import fs from 'node:fs';
import os from 'node:os';
import { execSync } from 'node:child_process';

const MAX_ERRORS = 10;
const MAX_LEN = 600;

/** Workflow-command data escaping (%, CR, LF), plus a leading "::" neutralised so log text can never start a command. */
export function esc(text) {
  const s = String(text).replace(/^(\s*):+/gm, '$1').replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  return s;
}
/** Property values (title=...) additionally escape ':' and ','. */
export const escProp = (t) => esc(t).replace(/:/g, '%3A').replace(/,/g, '%2C');
const clip = (s, n = MAX_LEN) => (s.length > n ? s.slice(0, n - 3) + '...' : s);
const oneLine = (s) => s.replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ');

/** Parses node:test TAP: totals and every failing test with its YAML block. */
export function parseTap(text) {
  const lines = text.split(/\r?\n/);
  const totals = {};
  const failures = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].match(/^# (tests|suites|pass|fail|cancelled|skipped|todo) (\d+)\s*$/);
    if (t) { totals[t[1]] = Number(t[2]); continue; }
    const m = lines[i].match(/^(\s*)not ok \d+ - (.*?)(?: # (?:TODO|SKIP).*)?$/);
    if (!m || /# (TODO|SKIP)/.test(lines[i])) continue;
    const indent = m[1].length;
    const block = [];
    let j = i + 1;
    if (lines[j] !== undefined && lines[j].trim() === '---') {
      for (j = j + 1; j < lines.length && lines[j].trim() !== '...'; j++) block.push(lines[j].slice(indent + 2));
    }
    const text = block.join('\n');
    failures.push({ name: m[2], indent, block: text, type: (text.match(/^failureType: '?([^'\n]*)/m) || [])[1] || '' });
  }
  // A suite or file that failed only because its children did adds nothing: keep leaf failures when there are any.
  const leaf = failures.filter(f => f.type !== 'subtestsFailed');
  return { totals, failures: leaf.length ? leaf : failures };
}

function field(block, key) {
  const m = block.match(new RegExp(`^${key}: ([\\s\\S]*?)(?=^\\w[\\w]*:|$(?![\\s\\S]))`, 'm'));
  return m ? m[1].trim().replace(/^\|-?\n?/, '').replace(/^'([\s\S]*)'$/, '$1').trim() : '';
}

export function describeFailure(f) {
  const parts = [];
  const loc = field(f.block, 'location'); if (loc) parts.push('location: ' + loc);
  for (const k of ['error', 'expected', 'actual']) {
    const v = field(f.block, k);
    if (v) parts.push(`${k}: ${v.split('\n').slice(0, 6).join('\n')}`);
  }
  if (!parts.length) parts.push(f.block.split('\n').slice(0, 8).join('\n'));
  return clip(parts.join('\n'));
}

const sh = (cmd) => { try { return execSync(cmd, { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return '(unavailable)'; } };

export function runnerFacts() {
  const pw = sh('npx --no-install playwright --version');
  const chromium = sh("ls \"${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}\" 2>/dev/null | tr '\\n' ' '");
  return [
    ['node', process.version], ['npm', sh('npm -v')], ['uname', sh('uname -a')],
    ['nproc', sh('nproc')], ['memory (free -m)', sh('free -m | sed -n 1,2p')],
    ['fonts (fc-list | wc -l)', sh('fc-list | wc -l')], ['fc-match sans-serif', sh('fc-match sans-serif')],
    ['TZ / date', `${process.env.TZ || '(unset)'} / ${sh('date')}`],
    ['locale', `LANG=${process.env.LANG || ''} LC_ALL=${process.env.LC_ALL || ''}`],
    ['playwright', pw], ['browsers in cache', chromium], ['cpus (os)', `${os.cpus().length} x ${os.cpus()[0]?.model ?? '?'}`],
  ];
}

export function buildReport(logText, facts) {
  const { totals, failures } = parseTap(logText);
  const cmds = [];
  const md = ['## e2e failure summary', ''];
  const tot = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map(k => `${k}=${totals[k] ?? '?'}`).join(' ');
  cmds.push(`::notice title=${escProp('e2e TAP totals')}::${esc(tot)}`);
  md.push(`TAP totals: \`${tot}\``, '');
  if (!failures.length) {
    const tail = logText.split(/\r?\n/).filter(Boolean).slice(-15).map(oneLine).join('\n');
    cmds.push(`::error title=${escProp('e2e failed, no failing test parsed')}::${esc(clip(tail || '(e2e-output.log is empty or missing)'))}`);
    md.push('No failing test could be parsed. Last lines of the log:', '', '```', clip(tail, 2000), '```', '');
  }
  failures.slice(0, MAX_ERRORS).forEach(f => {
    const d = describeFailure(f);
    cmds.push(`::error title=${escProp('e2e failed: ' + clip(oneLine(f.name), 120))}::${esc(d)}`);
    md.push(`### ${oneLine(f.name).replace(/[`|]/g, ' ')}`, '', '```', d.replace(/```/g, "'''"), '```', '');
  });
  if (failures.length > MAX_ERRORS) {
    cmds.push(`::notice title=${escProp('e2e failures not annotated')}::${esc(`${failures.length - MAX_ERRORS} more failing test(s); see the e2e-output artifact`)}`);
  }
  md.push('### Runner', '', '| fact | value |', '|---|---|');
  for (const [k, v] of facts) {
    cmds.push(`::notice title=${escProp('runner: ' + k)}::${esc(clip(v, 300))}`);
    md.push(`| ${k} | ${'`' + v.replace(/[`|\n]/g, ' ') + '`'} |`);
  }
  return { commands: cmds, markdown: md.join('\n') + '\n' };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let log = '';
  try { log = fs.readFileSync(process.argv[2] || 'e2e-output.log', 'utf8'); } catch { /* missing log: reported below */ }
  const { commands, markdown } = buildReport(log, runnerFacts());
  console.log(commands.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown); } catch { /* best effort */ } }
}
