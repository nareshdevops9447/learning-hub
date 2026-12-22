// LMS-15 AC2: guard the GitHub Actions pins in .github/workflows/ci.yml.
// LMS-12 AC5: guard dependabot.yml, package.json, package-lock.json, ci.yml and Dockerfile.
// Run: npm test
// Plain-text parsing only (no YAML library: zero dependencies).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const ciYml = read('.github/workflows/ci.yml');

// Minimum major whose action.yml declares `runs.using: node24`
// (source: raw.githubusercontent.com/actions/<name>/<tag>/action.yml, checked 2026-12-01).
const MIN_MAJOR = {
  'actions/checkout': 5,
  'actions/setup-node': 5,
  'actions/upload-artifact': 6,
  'actions/cache': 5,
};

// Every `uses:` line, ignoring comment lines.
const usesLines = ciYml.split('\n')
  .map((line, i) => ({ line, n: i + 1 }))
  .filter(({ line }) => /^\s*(-\s*)?uses:/.test(line));

test('LMS-15 AC2: ci.yml has uses: lines to check', () => {
  assert.ok(usesLines.length >= 3, `expected at least 3 uses: lines, found ${usesLines.length}`);
});

test('LMS-15 AC2: every action is on the allow-list and at or above its node24 minimum major', () => {
  const problems = [];
  for (const { line, n } of usesLines) {
    const m = line.match(/uses:\s*([\w.-]+\/[\w.-]+)@v(\d+)\s*(#.*)?$/);
    if (!m) { problems.push(`line ${n}: not in the form owner/name@vN: ${line.trim()}`); continue; }
    const [, action, major] = m;
    if (!(action in MIN_MAJOR)) { problems.push(`line ${n}: ${action} is not on the allow-list`); continue; }
    if (Number(major) < MIN_MAJOR[action]) {
      problems.push(`line ${n}: ${action}@v${major} is below the node24 minimum v${MIN_MAJOR[action]}`);
    }
  }
  assert.deepEqual(problems, []);
});

// ---------------------------------------------------------------- LMS-12 (AC5)
const code = text => text.split('\n').filter(l => !/^\s*#/.test(l)).join('\n'); // drop comment lines
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const dependabot = code(read('.github/dependabot.yml'));
const dockerfile = code(read('Dockerfile'));

// Split ci.yml into job blocks: two-space-indented keys under `jobs:`.
function jobBlocks(yml) {
  const lines = code(yml).split('\n');
  const start = lines.findIndex(l => /^jobs:\s*$/.test(l));
  const jobs = {};
  let cur = null;
  for (const l of lines.slice(start + 1)) {
    if (/^\S/.test(l)) break; // next top-level key
    const m = l.match(/^  ([\w-]+):\s*$/);
    if (m) { cur = m[1]; jobs[cur] = []; continue; }
    if (cur) jobs[cur].push(l);
  }
  return Object.fromEntries(Object.entries(jobs).map(([k, v]) => [k, v.join('\n')]));
}

test('LMS-12 AC1: dependabot.yml v2 has docker, npm and github-actions, each at "/" and weekly', () => {
  assert.match(dependabot, /^version:\s*2\s*$/m);
  const entries = dependabot.split(/^\s*-\s*package-ecosystem:/m).slice(1);
  const ecosystems = entries.map(e => e.match(/^\s*"?([\w-]+)"?/)[1]).sort();
  assert.deepEqual(ecosystems, ['docker', 'github-actions', 'npm']);
  for (const e of entries) {
    assert.match(e, /^\s*directory:\s*"?\/"?\s*$/m, `directory "/" missing in: ${e.trim().split('\n')[0]}`);
    assert.match(e, /^\s*interval:\s*"?weekly"?\s*$/m, `weekly interval missing in: ${e.trim().split('\n')[0]}`);
  }
});

test('LMS-12 AC2: the docker entry ignores semver-major updates of the node image', () => {
  const docker = dependabot.split(/^\s*-\s*package-ecosystem:/m).find(e => /^\s*"?docker"?\s*$/m.test(e.split('\n')[0]));
  assert.ok(docker, 'docker entry missing');
  assert.match(docker, /^\s*ignore:\s*$/m);
  assert.match(docker, /-\s*dependency-name:\s*"?node"?\s*$/m);
  assert.match(docker, /update-types:\s*\[\s*"version-update:semver-major"\s*\]/);
  assert.match(read('Dockerfile'), /^FROM node:22\.[\w.-]+$/m, 'Dockerfile base image is expected on the node 22 line');
});

test('LMS-12 AC3: no runtime dependencies; playwright is the only, exact-pinned devDependency; lockfile root matches', () => {
  assert.ok(pkg.dependencies === undefined || Object.keys(pkg.dependencies).length === 0, 'package.json has dependencies');
  assert.deepEqual(Object.keys(pkg.devDependencies), ['playwright']);
  const pin = pkg.devDependencies.playwright;
  assert.match(pin, /^\d+\.\d+\.\d+$/, `playwright must be pinned exactly, got ${pin}`);
  assert.equal(lock.lockfileVersion, 3);
  const rootPkg = lock.packages[''];
  assert.ok(rootPkg.dependencies === undefined || Object.keys(rootPkg.dependencies).length === 0, 'lockfile root has dependencies');
  assert.deepEqual(rootPkg.devDependencies, { playwright: pin });
  assert.equal(lock.packages['node_modules/playwright']?.version, pin, 'locked playwright differs from the pin');
  for (const [k, v] of Object.entries(lock.packages)) if (k) assert.equal(v.dev, true, `${k} is not dev-only`);
});

test('LMS-12 AC4: only the e2e job installs, with npm ci; Dockerfile installs nothing and never copies the lockfile', () => {
  const jobs = jobBlocks(ciYml);
  assert.deepEqual(Object.keys(jobs).sort(), ['docker', 'e2e', 'test']);
  assert.match(jobs.e2e, /^\s*-?\s*run:\s*npm ci\b/m, 'e2e job must run npm ci');
  assert.doesNotMatch(code(ciYml), /\bnpm\s+(install|i)\b/, 'ci.yml must not run npm install');
  for (const name of ['test', 'docker']) {
    assert.doesNotMatch(jobs[name], /\bnpm (ci|install|i)\b/, `${name} job must install nothing`);
  }
  assert.doesNotMatch(dockerfile, /\bnpm\s+(install|ci|i)\b/, 'Dockerfile must not run npm install/ci');
  assert.doesNotMatch(dockerfile, /package-lock\.json/, 'Dockerfile must not copy package-lock.json');
});

test('LMS-12 AC7: the pull_request trigger has no filters (Dependabot PRs run CI)', () => {
  const m = code(ciYml).match(/^on:\s*\n((?:[ \t]+.*\n)+)/m);
  assert.ok(m, 'on: block missing');
  const on = m[1];
  assert.match(on, /^  pull_request:\s*$/m, 'pull_request must be a bare trigger');
  const after = on.split(/^  pull_request:\s*$/m)[1];
  assert.doesNotMatch(after, /^    \S/m, 'pull_request has sub-keys (filters)');
});

// ---------------------------------------------------------------- LMS-14 (review m3/m4)
// Split a job block into steps: each step starts at `      - ` (six spaces, dash).
const steps = job => job.split(/^(?=      - )/m).filter(s => /^      - /.test(s));
const RETRY_SCRIPT = '.github/scripts/ci-retry.sh';

test('LMS-14 AC1/AC4: both Playwright install steps run through the shared retry script', () => {
  const e2e = steps(jobBlocks(ciYml).e2e);
  const installs = e2e.filter(s => /name:\s*Install Playwright browsers/.test(s));
  assert.equal(installs.length, 2, 'expected the cache-miss and cache-hit install steps');
  const wrapped = /^\s*run:\s*bash \.github\/scripts\/ci-retry\.sh npx playwright (install --with-deps chromium|install-deps chromium)\s*$/m;
  for (const s of installs) assert.match(s, wrapped, `install step not wrapped in ${RETRY_SCRIPT}:\n${s}`);
  // Any `playwright install` anywhere in ci.yml must be preceded by the retry script.
  for (const l of code(ciYml).split('\n').filter(l => /playwright install/.test(l))) {
    assert.match(l, /ci-retry\.sh npx playwright install/, `unwrapped Playwright install: ${l.trim()}`);
  }
  // m4: one copy only, no inline retry() function left in the workflow.
  assert.doesNotMatch(code(ciYml), /\bretry\s*\(\)/, 'inline retry() in ci.yml: use the shared script');
});

test('LMS-14 AC1/AC4: the retry script makes 3 attempts, >= 10 s apart, and fails after the last', () => {
  const sh = code(read(RETRY_SCRIPT));
  assert.match(sh, /^set -euo pipefail$/m);
  assert.match(sh, /^for i in 1 2 3; do$/m, 'must make exactly 3 attempts');
  assert.match(sh, /if "\$@"; then exit 0; fi/, 'a successful attempt must exit 0');
  const sleeps = [...sh.matchAll(/\bsleep\s+(\d+)/g)].map(m => Number(m[1]));
  assert.equal(sleeps.length, 1, 'expected one sleep between attempts');
  assert.ok(sleeps[0] >= 10, `attempts must be >= 10 s apart, got ${sleeps[0]} s`);
  assert.match(sh, /if \[ "\$i" -lt 3 \]; then sleep \d+; fi/, 'no sleep after the final attempt');
  assert.match(sh, /done\n.*::error::failed after 3 attempts.*\nexit 1\s*$/, 'must exit 1 after the third failure');
});

test('LMS-14 AC2/AC3: the browser cache key includes runner.os and the pinned Playwright version', () => {
  const e2e = steps(jobBlocks(ciYml).e2e);
  const pw = e2e.find(s => /^\s*id:\s*pw\s*$/m.test(s));
  assert.ok(pw, 'step with id pw (reads the Playwright version) missing');
  assert.match(pw, /devDependencies\.playwright/, 'pw step must read the pinned devDependency');
  const cache = e2e.filter(s => /uses:\s*actions\/cache@/.test(s));
  assert.equal(cache.length, 1, 'expected one actions/cache step');
  const key = cache[0].match(/^\s*key:\s*(.+)$/m)?.[1] ?? '';
  assert.match(key, /\$\{\{\s*runner\.os\s*\}\}/, `cache key lacks runner.os: ${key}`);
  assert.match(key, /\$\{\{\s*steps\.pw\.outputs\.version\s*\}\}/, `cache key lacks the Playwright version: ${key}`);
  assert.match(cache[0], /^\s*path:\s*~\/\.cache\/ms-playwright\s*$/m, 'cache must hold the browsers only');
});

// CI-1: on failure the e2e job turns the TAP log into annotations. It must never hide the failure.
test('CI-1: the e2e job has an if: failure() summary step after the e2e step that cannot make the job pass', () => {
  const e2e = steps(jobBlocks(ciYml).e2e);
  const run = e2e.findIndex(s => /^\s*(-\s*)?(name:\s*npm run e2e|run:\s*npm run e2e)/m.test(s) && /npm run e2e 2>&1 \| tee e2e-output\.log/.test(s));
  assert.ok(run >= 0, 'the e2e step must still tee its output to e2e-output.log');
  const sum = e2e.findIndex(s => /e2e-failure-summary\.mjs/.test(s));
  assert.ok(sum > run, 'the summary step must come after the e2e step');
  assert.match(e2e[sum], /^\s*if:\s*failure\(\)\s*$/m, 'the summary step must run only on failure()');
  assert.doesNotMatch(e2e[sum], /continue-on-error/, 'no continue-on-error on the summary step');
  assert.doesNotMatch(e2e[run], /continue-on-error|\|\|\s*true/, 'the e2e step itself must still fail the job');
  assert.doesNotMatch(jobBlocks(ciYml).e2e, /continue-on-error/, 'no continue-on-error anywhere in the e2e job');
  assert.ok(fs.existsSync(path.join(root, '.github/scripts/e2e-failure-summary.mjs')), 'the summary script exists');
});
