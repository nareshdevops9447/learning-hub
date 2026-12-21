# Sprint 2: tech-lead code review (T11)

- **Reviewer:** tech-lead, 2026-12-01
- **Frozen snapshot (retro item 3):** `50aaef7` (`wip(sprint-2): in-progress backend work`). Base: `ea44d45` (planning commit, before any code work; confirmed with `git log --oneline`).
- **Scope:** `git diff ea44d45..50aaef7 -- server public test .github package-lock.json` = 11 files, +962/-46 (`server/server.js`, `server/db.js`, `public/app.js`, `public/styles.css`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `package-lock.json`, `test/{users,enrollments,sql-scope,ci-config}.test.js`).
- **How:** the snapshot was extracted with `git archive 50aaef7` into the tech-lead scratchpad, so parallel edits in the working tree could not affect the results. Working-tree drift after the snapshot (not reviewed here): `public/styles.css` (+3, UX T10) and `test/e2e/validation.e2e.cjs` (new, QA T9).

## Verdict

| Severity | Count | Items |
|---|---|---|
| Critical | 1 | C1, pre-existing anti-skip bypass (not introduced this sprint; owner backend-developer; new Must bug) |
| Blocker | 0 | |
| Major | 0 | |
| Minor | 4 | m1-m4 |
| Info | 5 | i1-i5 |

**For DoD #3, no Blocker or Major findings are open for LMS-8, 9, 10, 11, 12, 14 or 15.** C1 is pre-existing and is tracked as its own Sprint 2 Must bug. It does not block the stories reviewed here, but **it blocks LMS-4** (ADR-0004 prerequisite).

## Evidence (commands run on the snapshot)

| Command | Output |
|---|---|
| `npm test` (Node v22.23.5) | `# tests 170 # pass 170 # fail 0` (baseline before Sprint 2 code was 45) |
| `npm run e2e` (global Playwright via `NODE_PATH=/usr/local/lib/node_modules_global`) | `# tests 28 # suites 3 # pass 28 # fail 0` (existing auth, journeys and notifications specs; `validation.e2e.cjs` is not in the snapshot) |
| `npm view playwright@1.63.0 dist.integrity` / `playwright-core@1.63.0` | Both equal the lockfile `integrity`; `playwright@1.63.0` has no `optionalDependencies` (so no `fsevents` entry is missing) |
| `npm ci --dry-run --ignore-scripts` on a copy of `package.json` + `package-lock.json` | `add playwright 1.63.0` / `added 2 packages`; afterwards `ls` shows only the two files (no `node_modules`) |
| PyYAML `safe_load` of `ci.yml` and `dependabot.yml` | `on: {'push': None, 'pull_request': None}`; e2e steps in order: checkout@v6, setup-node@v6, `npm ci`, version, cache@v5, install (miss) / install-deps (hit), e2e, upload (`if: failure()`, `if-no-files-found: ignore`); dependabot `[('docker','weekly'),('npm','weekly'),('github-actions','weekly')]` |
| `retry` function under `bash -e`, `sleep` stubbed | always failing: `attempt 1/3` … `attempt 3/3`, `::error::failed after 3 attempts`, `exit=1`, the next line is not reached; fails once then passes: `attempt 2/3`, `continued`, `exit=0` |
| Guard-test mutations (`node --test test/ci-config.test.js` on a scratch copy) | `cache@v4`, a third-party action, a quoted `uses:`, `pull_request` with `branches:` (block or inline), `npm install` back in e2e, a lockfile root `dependencies`: each gives `# fail 1`. Removing `retry` from the install step gives `# fail 0` (see m3) |
| Pre-sprint DB (`git archive ea44d45 server`, seeded, plus `' a@x.test'`, `'b@x.test'`, `'B@x.test '`, `'\tc@x.test\n'`), then snapshot `db.js` started twice | Both runs exit 0 with `LMS-10: 1 user email(s) … left untrimmed`. Result `["a@x.test","b@x.test","B@x.test ","c@x.test"]` on both runs (idempotent; the colliding row is left alone) |
| Burst heartbeat script (in-process, temp DB, 600 s video, `watched_delta: 1e9` in a loop) | `completed=true after 538 heartbeats in 1.30 s` (C1) |
| Interpolated-SQL scan (every `.prepare(`/`.exec(` template literal in `server/*.js`, multi-line) | 12 `${…}` sites, all code constants: `server.js:127` table from a 2-way ternary; `:281`, `:537`, `:627` manager-scope SQL fragments (value bound by `?`); `:300` published filter; `:375`, `:444` fixed field lists; `:680` appraisal `where` constant; `db.js:157` `addColumn` constants; `db.js:180`, `:183` the `WS` constant. `grep -nE "(prepare\|exec)\([^)]*'\s*\+" server/*.js` gives no match. **No user value is interpolated anywhere.** |

## Design deviations by backend (both verified as fixes to my design snippets)

1. **`isIsoDate` NaN guard (`server/server.js:589`).** My design snippet called `new Date(…).toISOString()` without a guard. On `2026-13-01`, `2026-00-10` and `2026-12-00`, the snippet **throws `RangeError`**: a scratch run of the snippet printed `THROWS RangeError` for all three. That would have been a 500, not the 400 that AC1 requires. Backend's `!Number.isNaN(d.getTime()) && …` is correct. Tests cover `2026-13-01` and `2026-00-10` for all three roles.
2. **Trim-migration collision (`server/db.js:179-184`).** My snippet `o.email = trim(users.email)` misses the case where two rows are **both** untrimmed variants of one address. In a scratch run it fails with `UNIQUE constraint failed: users.email`, which would crash startup. Backend compares `trim(o.email, WS) = trim(users.email, WS) COLLATE NOCASE` on both sides and also trims tab/CR/LF/VT/FF (one-argument `trim()` strips spaces only). Covered by `test/users.test.js` "LMS-10 migration…" (8 rows including both-untrimmed and whitespace-collision cases, child-process restart, re-run no-op, no addresses in the log).

## Per story

### LMS-9: admin password change revokes sessions and clears the lock (`server/server.js:552-569`)
- Correct against AC1-AC7 and the design. The password is validated before any write (`:555-556`; non-string, or fewer than 6 characters, returns 400). scrypt runs outside the transaction. `null`, `""` and absent all mean "no change".
- **AC6 (one transaction): confirmed.** One `tx()` (`:558`) wraps the field `UPDATE`, the hash + `failed_logins = 0` + `locked_until = NULL` `UPDATE`, and `DELETE FROM sessions WHERE user_id = ? AND token <> ?`. `tx()` (`db.js:201`) does `ROLLBACK` and rethrows on any error. There is no `await` between the `SELECT` (`:554`) and the commit, so no other request can interleave.
- Authorisation unchanged: `roles('admin')`, 403/401 tested (`users.test.js` "LMS-9 AC7…"). All SQL is bound.

### LMS-8: bound manager scope (`server/server.js:280-285`, `:626-629`)
- Both sites now use `?` with `u.id` / `req.user.id`. Only constant fragments are interpolated. AC2-AC4 are tested with a manager, a report, a non-report and an instructor. The full scan above found no remaining value interpolation. See m1 for the guard's reach.

### LMS-11: due-date validation (`server/server.js:587-612`)
- Validation runs before `getCourse`, the manager team check and `tx()` (AC2; there is a test for the ordering). Past dates are accepted (stakeholder decision). The stored value is exactly what was sent. Every AC1 value plus `false`, a trailing space, `2026-00-10` and `2026-04-31` is tested × 3 roles, each with an existing enrollment that must stay unchanged.
- UI (`public/app.js:783-827`): linked labels `assignUsers`/`assignDue`, an inline 400 through `setFieldError`, the selection kept (no `router()` on error), the button disabled while sending, and a non-blocking past-date hint (`:806-811`, text only). The hint uses UTC `today()`, the same as the server's `date('now')`, so it agrees with what the report will show.

### LMS-10: email validation (`server/server.js:183-233`, `:252-261`, `:542-550`; `server/db.js:175-184`)
- `normEmail` matches the design. `missingEmail` keeps the "required" messages. Login trims and has no format check (AC3; lockout counts against the same row, tested). The `UNIQUE` race maps to 409 through `insertUser`. `errcode 2067` + `users.email` was confirmed in a scratch run: `errcode 2067 msg UNIQUE constraint failed: users.email`. The `emailHint` guard is in.
- Migration safety on an existing DB: verified above (pre-sprint DB, two runs, idempotent, no crash).
- **XSS:** `setFieldError` (`app.js:21-26`) writes with `textContent` only. `emailErr` and the 400/409 paths pass `err.message` to it. The register fallback still uses `esc(err.message)`, and `toast` uses `textContent` (`:43-45`). `#uf` values go through `esc()`. No new `innerHTML` sink takes server or user text.
- Client rule = server rule (same regex, ≤ 254 on the trimmed value). `novalidate` only on the register form and on Add user (not on Edit).

### LMS-15: Node 24 actions (`.github/workflows/ci.yml`)
- checkout@v6, setup-node@v6, upload-artifact@v6, cache@v5, matching the design table. The matrix is unchanged (`22.x`, `lts/*`; e2e `22.x`). The guard test catches a below-minimum major, an unknown action and a non-`@vN` form (mutation evidence above). AC3 (no deprecation annotation) needs the PR run (T14).

### LMS-14: Playwright install reliability (`ci.yml:58-80`)
- The cache key `runner.os-playwright-<package.json pin>` changes when the pin changes (AC3, checked from the expression; `node -p "require('./package.json').devDependencies.playwright"` → `1.63.0` on the snapshot). The cache holds browsers only, never `node_modules`. The two install steps have mutually exclusive `if:` conditions, both retried 3 times with 15 s between attempts. The failure path behaves as AC4 requires (bash simulation above). The upload step keeps `if: failure()` + `if-no-files-found: ignore`. AC5/AC6 need the CI runs (T14).

### LMS-12: Dependabot and lockfile
- The lockfile is minimal and correct (integrity verified against the registry, `dev: true`, root matches the pin, no runtime `dependencies`). The e2e job uses `npm ci`. The `test`/`docker` jobs install nothing. The `Dockerfile` is unchanged and never copies the lockfile. `.dockerignore` keeps `.github` and `test/` out of the image.
- **AC7: confirmed.** `pull_request` is bare (YAML parse shows `'pull_request': None`), and the guard test fails on block and inline filters.
- ADR-0001 is amended (items 5 and 7 superseded, `NODE_PATH` corrected).

## Findings

### Critical
- **C1 (pre-existing, not a regression from this sprint). The heartbeat anti-skip cap can be bypassed.** Owner: **backend-developer** (new Sprint 2 Must bug; the PO is writing its criteria). Found by the T12 peer review (`docs/adr/0004-review-backend.md`) and reproduced here on `50aaef7`: `completed=true after 538 heartbeats in 1.30 s`.
  - `server/server.js:406` `Math.min(…, elapsed * 2.05 + 1)`: the `+ 1` s grace is granted on **every** request, so a tight loop earns about 1 s per beat whatever the wall-clock time. Fix: `Math.min(Number(b.watched_delta) || 0, elapsed * 2.05)`.
  - `:404` `Math.max(Number(b.duration) || 0, …)` trusts the client's duration. `:416` writes it back to `lessons.duration_sec` for **every** learner when the lesson has 0: a small value lets everyone complete at once, a huge one stops anyone completing. Fix: `duration = item.duration_sec`, delete line 416, and make a 0-duration video not completable (`duration_required: true`). Validate `duration_sec` in `1..86400` on video create/update.
  - Tests: the list in `docs/adr/0004-review-backend.md` ("Tests I will add"). Put them in a new test file, not `test/api.test.js` (board rule).
  - Frontend follow-up: a required duration field in the lesson editor (frontend-developer, UX spec from ux-designer). This needs a design note before it is Ready.

### Minor
- **m1. The LMS-8 static guard only catches the two old patterns.** `test/sql-scope.test.js:32-33` would not catch a value interpolated in a template literal (for example `` `… WHERE id = ${u.id}` ``). Today the codebase is clean (scan above). Fix: also scan every `.prepare(`/`.exec(` template literal and allow only a `${…}` whose expression is an identifier on a short allow-list (`table`, `ddl`, `WS`, `where`, `LESSON_FIELDS…`, `QUIZ_FIELDS…`) or a ternary of string literals. Owner: backend-developer.
- **m2. An outstanding password-reset link survives an admin password change.** `PUT /api/users/:id` (`server/server.js:558-567`) revokes sessions but not unused `password_resets` rows, so a reset link issued earlier can still override the new password until it expires. This is outside the LMS-9 AC (the ACs are met), but it serves the same "lock the attacker out" goal. Fix: inside the same `tx`, run `UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL`, plus a test. Owner: backend-developer. The PO decides whether it goes in this sprint or the backlog.
- **m3. The CI guard does not pin the LMS-14 mechanics.** Removing `retry` from an install step, or dropping the version from the cache key, still passes `test/ci-config.test.js` (mutation: `# fail 0`). The ACs are met by review and the CI evidence runs, so this is regression protection only. Fix: assert that both `Install Playwright browsers` steps contain `retry npx playwright`, and that the cache `key:` contains `runner.os` and `steps.pw.outputs.version`. Owner: devops-engineer.
- **m4. The `retry` function is duplicated** in two steps (`ci.yml:74`, `:79`). If one copy is edited and the other is not, the cache-hit and cache-miss paths would retry differently. Accept it, or move it into a small committed `scripts/ci-retry.sh` that both steps call (that file is not copied by the `Dockerfile` unless it sits in `scripts/`; use `.github/scripts/`). Owner: devops-engineer. Optional.

### Info (no action required)
- **i1.** Login trims with JS `String#trim()`, which also strips Unicode spaces such as NBSP, while the migration strips ASCII whitespace only. A legacy row padded with NBSP stays stored as it is and can no longer be found at login. This is very unlikely, and IDN/Unicode is out of scope.
- **i2.** A row the migration leaves untrimmed (because of a collision) can no longer sign in, because login trims and finds the other row. The `console.warn` (count only) repeats on every start until an admin resolves it. This is the intended trade-off. Add an ops note in `docs/ops/` (devops-engineer, T14).
- **i3.** `isIsoDate` accepts `0000-01-01` and `9999-12-31`. There are no year bounds, which is explicitly out of scope.
- **i4.** A Dependabot Playwright bump updates `package.json` and the lockfile together, but the sandbox's global Playwright stays at 1.63.0, so local and CI e2e would differ until the sandbox is bumped (ADR-0001 negative consequence 1).
- **i5.** Pre-existing and out of scope: `POST /api/enrollments` does not check that `user_ids` is an array of integers, and `POST`/`PUT /api/users` do not validate `role`. Backlog candidates.

## ADR changes made in this task
- `docs/adr/0001-dev-dependencies-for-testing.md`: amended. Items 5 and 7 are superseded (lockfile committed, CI uses `npm ci` + cache + retry); the sandbox `NODE_PATH` is corrected to `/usr/local/lib/node_modules_global` (where `playwright` is a symlink to `/opt/node-tools/node_modules/playwright`); a dated Amendments section is added.
- `docs/adr/0004-third-party-video-lessons.md`: the T12 peer-review edits are applied. In (c), the forged-client row now says "Yes, after the prerequisite fix", and the burst-heartbeat and forged-huge-duration rows are added. In (d), only `duration_sec` is used and the client duration is ignored. The prerequisite now lists removing the per-request +1 s grace. The status records that the peer review is done. The ADR stays **Proposed**: the stakeholder questions are still open.

## Finding status
Only the fixer updates a status, with evidence (command + output or a test name).

| ID | Owner | Status |
|---|---|---|
| C1 | backend-developer | Open (new Must bug) |
| m1 | backend-developer | Fixed (backend): `test/sql-scope.test.js` "review m1: SQL template literals interpolate only allow-listed code constants" parses every `db.prepare(`/`db.exec(` (and `database.`) first argument in `server/*.js`: a string/template literal not followed by `+`, or an UPPER_CASE constant whose definition has no `${`. Each `${…}` must be a `flag ? 'lit' : 'lit'`, an `X_FIELDS.map(f => f + '=?').join(',')`, or an allow-listed identifier (`server.js`: `table`, `where`; `db.js`: `table`, `ddl`, `WS`) whose every assignment in the file matches its pinned constant definition; `addColumn` calls must pass literals. Covers all 12 known sites. A second test asserts 11 planted forms are flagged and 4 safe forms pass. Scratch-copy mutation: `${p.id}` planted in `PUT /api/modules/:id` → old guard `# fail 0`, new guard `# fail 1` (`server.js:353: ${p.id} interpolated into SQL`); a user value assigned to the allow-listed `where` → also flagged |
| m2 | backend-developer (PO decides the sprint) | Deferred — tracked as backlog LMS-18 (Sprint 3) |
| m3 | devops-engineer | Fixed (devops): `test/ci-config.test.js` adds 3 LMS-14 tests (both install steps wrapped in `.github/scripts/ci-retry.sh`, no inline `retry()`; script = 3 attempts, `sleep 15` >= 10 s, `exit 1` after the last; cache `key:` has `runner.os` + `steps.pw.outputs.version`). Scratch-copy mutations (drop wrapper from either step, inline retry, 2 attempts, `sleep 5`, `exit 0`, no `if`, key without os/version, hardcoded version) each give `# fail 1`; real file `# fail 0`; `npm test` 186/186 |
| m4 | devops-engineer | Fixed (devops): one copy in `.github/scripts/ci-retry.sh` (not in the image: Dockerfile copies `scripts/` only), both steps `run: bash .github/scripts/ci-retry.sh npx playwright ...`. Under `bash --noprofile --norc -eo pipefail`: pass first try rc=0 0 s; pass on 3rd rc=0 30 s; always fail rc=1 after 3 attempts 30 s with `::error::` |

---

# T19: re-review of 50aaef7..7315954 (LMS-20, LMS-16, BUG-3, m1, m3/m4, T17 UI, README)

Snapshot: `git archive 7315954` extracted to a scratch directory (7315954 = 082eb20 plus the test-only LMS-20 AC4 flake fix; `git diff --stat 082eb20..7315954` → `test/video-integrity.test.js | 15 ++++++++++-----`, so server/ and public/ are as at 082eb20). Reviewed on 2026-12-21.

## Verdict
**0 Blocker, 1 Major, 4 Minor, 6 Info.** The server work for LMS-20, LMS-16 (AC1-7), BUG-3, m1, m3 and m4 is correct. The one Major is the missing e2e coverage for the LMS-16 UI (AC8-11, required by AC12 and DoD 1/2).

## Evidence
| Command (in the snapshot) | Result |
|---|---|
| `npm test` ×3 | `# tests 189 / # pass 189 / # fail 0` each time. The LMS-20 AC4 flake is gone (on 082eb20 it also gave 189/189 ×3, so it was rare) |
| `NODE_PATH=/usr/local/lib/node_modules_global npm run e2e` | `# tests 48 / # pass 48 / # fail 0 / # skipped 0` (includes the Sprint 1 anti-skip journey) |
| Probe script against `LMS_DB=<tmp> PORT=3999 node server/server.js` (fetch, seed accounts) | results below |
| m1 guard functions copied out of `test/sql-scope.test.js` and run on planted sources | results under n2 |
| Seed DB: `SELECT SUM(duration_sec=0), SUM(duration_sec BETWEEN 1 AND 4), SUM(duration_sec>86400), COUNT(*) FROM lessons WHERE type='video'` | `0, 0, 0, 4` (the LMS-16 existing-data check: the demo seed is clean) |

Probe results (status, body):
- Lesson create: `{title}` only, `"60"`, `12.5`, `null`, `0`, `86401`, `1e999` (parses to null) → all `400 Video lessons need a duration (duration_sec > 0)`. `{duration_sec:60}` → 201. `{type:'text'}` → 201 with `duration_sec 0`. `{type:'text',duration_sec:-1}` → 400.
- Lesson update: text→video with no duration → 400. `{duration_sec:null}` → 400. Title-only edit of a valid video → 200. Learner → 403. Legacy `duration_sec=0` video, title only → 400. Legacy 0 video changed to `type:'text'` → 200.
- Heartbeat on a legacy 0 lesson with forged `duration:10` → 200, `duration 0`, `duration_required true`, not completed; afterwards `lessons.duration_sec` is still `0` (no write-back).
- Non-finite and junk heartbeat input (`watched_delta` = `1e999`, `"NaN"`, `-50`, `position:"abc"`) → credited 0 and position 0, never NaN. A JSON body of `null` → 400 `Invalid JSON`.
- BUG-3: `"4"`, `[true]`, `[0]` → 400. **`[99999]` → 500 and `[2**53]` → 500** (`FOREIGN KEY constraint failed` in the server log; see n1). `[4,4]` → 200 `assigned: 2`.
- Lesson create with `{type:'bogus'}` → **500** (`CHECK constraint failed`; see n3).

## Per item
- **LMS-20: OK.** Credit is `clamp(finite(watched_delta), 0, elapsed × 2.05)` with no +1 s grace, and `elapsed` is clamped to 0 or more. Between `accessItem` and `send` the handler is synchronous (no `await` between the `lesson_progress` read and the write). The upsert and `recomputeProgress` run in one `tx()`, so a throw rolls back `last_report_at`. Non-finite input maps to 0. The 7315954 test fix (server clock plus `FLOAT_EPS = 1e-9`) is sound: the epsilon is far below 1 ms of credit and cannot hide a missing cap.
- **LMS-16 server (AC1-7): OK.** The client `duration` is ignored, there is no `UPDATE lessons` in the route, and `duration_required: !duration` is returned. `checkLessonDuration` checks the *resulting* row, so PUT on a legacy 0 row is refused and an explicit `null` is not replaced by the stored value. Values are not coerced. Every AC1-7 has a named test in `test/video-integrity.test.js`.
- **LMS-16 UI / T17: correct, but not tested end to end (M1).** The Duration field has a `<label for>`, `aria-required` and `aria-describedby`. `parseDuration` accepts `270`, `4:30` and `1:04:30`, and rejects `1:60` and empty input. The pre-filled value is `esc()`'d. The probe ignores stale results (`probeSeq`) and rejects a non-finite `video.duration`. The inline 400 goes through `setFieldError` and focuses the field, and no success toast is shown on error. Save shows "Saving…" while disabled and is restored on error. The learner notice is static text in a `role="status"` element. The `#toasts` region is created once (`role="status"`, `aria-live="polite"`), after the `<body>` exists because `app.js` is `type="module"` and therefore deferred. I found no XSS: everything new is `esc()`'d or static.
- **BUG-3: fixed for the reported cases** (shape is validated before any lookup or write). Unknown or unsafe ids still return 500, but the transaction rolls back and nothing is written (n1).
- **m1: fixed.** It catches every planted form in its own test, but three more forms get through (n2).
- **m3/m4: OK.** `.github/scripts/ci-retry.sh` uses `set -euo pipefail`, makes 3 attempts with `sleep 15` between them, `exit 1` with `::error::` at the end, and `exit 2` on usage. Both steps call it. The Dockerfile copies only `scripts/`, so the script is not shipped.
- **README: matches the behaviour I probed**, including the PUT legacy-0 rule, the 2.05 cap, `duration_required` and the BUG-3 400. It does not mention the unknown-id 500 (that goes away with the n1 fix).

## Backend questions
1. **The body is now read before `accessItem`, so a malformed body on a locked or missing lesson gets 400 instead of 423/404. Accepted.** Auth still runs first (malformed body without a token → `401 Not signed in`). A well-formed body still gets the right status (`404 lesson not found`, `403 Enroll in this course first`). The change actually leaks less: a malformed body now gets the same 400 for every id, which is safer than giving a lesson-existence answer. It is also needed so that no `await` sits between the read and the write.
2. **Is the m1 allow-list too brittle, being pinned to exact constant definitions? Accepted as designed.** It fails closed: renaming or reformatting `table`/`where`/`WS` turns the test red with `file:line: ${x} interpolated into SQL`, never silently green. That is the right direction for a security guard, and these constants rarely change. It does have three holes; see n2.

## Findings

### Major
- **M1. LMS-16 AC8-11 (UI) have no e2e coverage, which AC12 and DoD 1/2 require.** Evidence: `grep -rln "lfDuration\|durNotice\|LMS-16\|#toasts" test/` → only `test/video-integrity.test.js` (server). `test/e2e/` contains no lesson-editor or learner-notice test, and no e2e creates a video lesson through the editor. Fix: add `test/e2e/` tests that (a) find the Duration field with `getByLabel('Duration')`, check the probe pre-fill (fixture video) and the manual entry when the probe fails, and check that the saved `duration_sec` equals the value entered (`4:30` → 270); (b) force a 400 with `page.route` and check `aria-invalid="true"`, `aria-describedby`, focus on the field and no "Lesson saved" toast; (c) check the learner notice text on a `duration_sec = 0` lesson (set in the DB), that the video still plays, and that no error toast appears; (d) check 375px in light and dark mode for the editor and the notice. Owner: **qa-engineer** (`test/e2e/`, new file to avoid clashing with `validation.e2e.cjs`).

### Minor
- **n1. `POST /api/enrollments` still returns 500 for an unknown or unsafe user id** (`server/server.js`, enrollments route). `[99999]` and `[9007199254740992]` → 500 FK error. The transaction rolls back, so nothing is written. Fix: use `Number.isSafeInteger(id)` in the shape check, and before `tx` add `for (const uid of user_ids) if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(uid)) fail(400, 'Unknown user id');`, plus a test. Owner: backend-developer.
- **n2. The m1 guard misses compound assignment, destructuring and parameter shadowing of an allow-listed name.** Each of these returns `[]` from `sqlInterpolationProblems('server.js', …)`, that is, it passes. Each source starts with the pinned `where` definition, followed by one of: `where += ' OR 1=' + b.x; db.prepare(\`…${where}\`)`, `({ where } = b); db.prepare(\`…${where}\`)`, or `function f(where) { return db.prepare(\`…${where}\`) }`. Fix in `allowedDefinition`: require every line that contains the identifier (`\b${id}\b`) to be either the pinned definition or an SQL site that uses it as `${id}`. Add the three forms to the planted list. Owner: backend-developer (`test/sql-scope.test.js`).
- **n3. An unknown lesson `type` returns 500** (it already did before this sprint, but now sits next to the new validation). `POST /api/modules/:id/lessons {type:'bogus'}` → 500 `CHECK constraint failed`. The same applies to PUT. Fix: in `checkLessonDuration`, or just before it, add `if (!['video','text','pdf'].includes(type)) fail(400, 'Unknown lesson type');`, plus a test. Owner: backend-developer.
- **n4. The learner sees contradictory progress on a lesson with no duration.** `public/app.js:560` calls `updateUi(r.duration || v.duration)`, so when `duration_required` is true the bar is computed against the browser's duration. It can show "Watched 100%" next to "Watch 90% to complete" and the "can't be marked complete" notice. Fix: when `r.duration_required` is true, keep the bar at 0 (or hide the % label) and rely on the notice. Do the same for the local `updateUi(v.duration)` calls (`:538`, `:544`) when `!(l.duration_sec > 0)`. Owner: frontend-developer, with a UX check.

### Info
- i1. The LMS-20 AC4 flake is fixed in 7315954 (test only). `npm test` gave 189/189 three times.
- i2. Lesson rows poisoned by the old write-back can hold values above 86400. A title-only PUT on such a row returns 400 (probe: `duration_sec = 999999` → 400), so staff must correct the duration on their next edit. That is fail-closed and consistent with AC5. The seed is clean (0/0/0 of 4). The PO owns any clean-up in real deployments (LMS-16 notes).
- i3. The 400 message says "Video lessons need a duration" even for a non-video type sent with `-1`. This follows AC6 ("the same message"), so no action.
- i4. Enrollment with `[4,4]` reports `assigned: 2` (duplicates are counted, and the upsert makes them harmless).
- i5. On the estimates I still owed: LMS-20 at 1 point is confirmed. LMS-16 came out nearer 5 than 3 (server validation, UI, a UX note and e2e). Record it as 3 committed and 5 actual for velocity, with no re-plan.
- i6. The `role="status"` on `#toasts` and on `#lfDurStatus`/`#durNotice` is used correctly. `#durNotice` is filled at render time, so some screen readers will not announce it on load, but it is visible static text next to the player. This is acceptable (the UX review decides).

## T19 finding status
Only the fixer updates a status, with evidence.

| ID | Owner | Status |
|---|---|---|
| M1 | qa-engineer | Open |
| n1 | backend-developer | Fixed (backend): shape check uses `Number.isSafeInteger`; then every id must exist (`SELECT 1 FROM users WHERE id = ?`) before the team check and `tx` → 400 `Unknown user id: <ids>`. Test `test/enrollments.test.js` "T19 n1: …" (`[99999]`, `[valid, 99999]`, `[2**53]`, `[valid, 2**53+2]` × admin/instructor/manager, 0 enrollments written): fails on the pre-fix snapshot, passes after |
| n2 | backend-developer | Fixed (backend): `allowedDefinition` now requires every non-comment line mentioning the name (`\bwhere\b` etc.) to be only its pinned definition and/or `${name}` uses. Planted list +4 (`where +=`, `({ where } = b)`, `function f(where)`, a reassignment on the definition line). Scratch copy: the old guard reports all 4 as MISSED, the new guard flags all 4; real `server/` still passes |
| n3 | backend-developer | Fixed (backend): `checkLesson` rejects a type outside `video`/`text`/`pdf` (the `lessons.type` CHECK) → 400 `Lesson type must be video, text or pdf` on create and update. Test `test/video-integrity.test.js` "T19 n3: …" (`bogus`, `VIDEO`, `42`; nothing saved): fails on the pre-fix snapshot (500), passes after |
| n4 | frontend-developer | Fixed (frontend, T22) |
