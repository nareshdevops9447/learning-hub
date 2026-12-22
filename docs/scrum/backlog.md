# Product Backlog: Learning Hub LMS
Owner: product-owner · Ordered by priority (top = next). Format and rules: `.claude/agents/product-owner.md`.

**Sprint 1 candidates (capacity 20, planned 18 points, estimates confirmed by tech lead at Sprint 1 planning):** LMS-1 (3), LMS-2 (5), LMS-7 (5), LMS-3 (5).
**Proposed Sprint 1 goal:** Make Learning Hub safe to release: every change is built, containerised and regression-tested automatically, accounts are protected by lockout and admin-issued password resets, and learners and managers are warned in-app before compliance training goes overdue.
If capacity runs short, LMS-3 is the scope to drop (it is last in order).

**Sprint 1 review (PO, 2026-11-30).** Evidence: `npm test` 45/45, `npm run e2e` 28/28 (journeys 11, auth 9, notifications 8), tech-lead review (0 Blocker; M1 and M2 closed), UX review (0 Blocker, all Majors fixed), QA "Ready for PO acceptance" for LMS-2, LMS-7 and LMS-3, BUG-1 fixed.
| Story | Verdict | Points burned |
|---|---|---|
| LMS-2 | Accepted | 5 |
| LMS-7 | Accepted | 5 |
| LMS-3 | Accepted | 5 |
| LMS-1 | Accepted (conditions met 2026-12-01, see LMS-1 condition check) | 3 |
**Sprint 1 velocity: 18/18 points** (all four stories Accepted; LMS-1's conditions were met on CI on 2026-12-01).
Sprint-close condition for all four (DoD #6): devops finalises the `CHANGELOG.md` 1.1.0 entry (drop "release candidate", remove the stale "notifications e2e in progress" known issue) and fixes the README image line (`node:22-alpine` → the pinned `node:22.23.5-alpine3.24`).

## Sprint 2 (hardening) · capacity 20 · committed 19 points · **velocity 14 burned, 19 after the CI conditions in the Sprint 2 review below**
**Sprint 2 goal (approved by the stakeholder, 2026-12-01):** Close the security and data-quality gaps found in Sprint 1 (sessions revoked on every password change, validated emails and due dates, fully parameterised SQL, automated dependency updates), keep the now-proven CI pipeline reliable and supported (Node 24-ready actions, no flaky browser install), and find out whether YouTube/Vimeo lessons can keep the anti-skip rule.

**Committed (in order):** LMS-9 (2), LMS-8 (1), LMS-11 (2), LMS-10 (3), LMS-15 (1), LMS-14 (2), LMS-12 (2), LMS-13 (2, timebox), LMS-20 (1, Critical bug added mid-sprint), LMS-16 (3, bug added mid-sprint) = **19 points**. Estimates were confirmed by the tech lead at planning: LMS-10 was raised from 2 to 3 and LMS-12 from 1 to 2, so the planned total was 15, not 13 (header corrected 2026-12-01, flagged by the scrum master). The LMS-20 and LMS-16 points are PO guesses until the tech lead confirms them.
- **Spare capacity:** 1 point. Sprint 3 features are **not** pulled in (stakeholder decision). Of the 5 spare points after planning, 4 went to two Must bugs in the video anti-skip rule, found by the LMS-13 spike and its backend peer review (added by the orchestrator on 2026-12-01). They are not new feature scope. **If the tech lead's estimates push the total above 20**, LMS-12 (2) moves to Sprint 3 first. It is the existing drop candidate, and nothing in Sprint 2 depends on it.
- **Order note:** LMS-15, LMS-14 and LMS-12 all edit `.github/workflows/ci.yml`, so they must run one after another in that order (rule: no parallel edits of the same file). Doing LMS-15 first keeps the first Dependabot PRs small. LMS-20 and LMS-16 both edit the progress route in `server/server.js`, so they run one after the other (LMS-20 first, because it is Critical and smaller). Neither may run in parallel with another task that edits `server/server.js`, and LMS-16's UI must not run in parallel with other `public/app.js` tasks.
- **Drop candidate** if capacity runs short: LMS-12 (it is last among the build items and nothing depends on it). LMS-20 and LMS-16 are Musts and are **not** drop candidates.
- **PO-side Ready:** every item has a persona, a benefit, Given/When/Then criteria and no open stakeholder questions. Design notes are in place for LMS-8 to LMS-15, and the UX notes for the two items with UI exist (`docs/design/LMS-10-email-validation.md`, `docs/design/LMS-11-due-date-validation.md`). Before their tasks start, the tech lead adds design notes to LMS-20 and LMS-16, and the UX designer adds a short UX note for LMS-16's Duration field and learner notice.

**Stakeholder decisions (2026-12-01):**
1. **Scope:** Sprint 2 is the hardening set above. Sprint 3 is features: LMS-4 (YouTube/Vimeo lessons, only if LMS-13 says go), LMS-6 (question bank), LMS-5 (learning paths). Together they finish the backlog.
2. **LMS-11:** due dates in the past are **allowed** when assigning, and they show as overdue straight away. Only malformed or impossible dates (not a real `YYYY-MM-DD`) are rejected with 400.
3. **Delivery:** one branch and one PR per sprint (Sprint 2: branch `sprint-2`).
4. **LMS-12:** the repo is `nareshdevops9447/learning-hub`, and the Dependabot config is a file in the repo (`.github/dependabot.yml`). A committed `package-lock.json` must not break the zero-runtime-dependency rule: `dependencies` stays empty, and `playwright` is the only devDependency.
5. **LMS-14/15:** CI is green on `main`. LMS-14's root cause (the Playwright install failure in one run) cannot be read from the logs without auth, so a mitigation (retry plus cache) is accepted instead of a root-cause fix.

**Questions for stakeholder (Sprint 3 planning).** These come from ADR-0004 (`docs/adr/0004-third-party-video-lessons.md`, LMS-13 spike). The team has **not** answered them. LMS-4a and LMS-4b stay "Ready pending stakeholder" until they are answered.
1. **Third-party scripts and privacy:** is it acceptable that Google or Vimeo scripts run in the app's origin, where they could read the learner's sign-in token, and that learner viewing data goes to those vendors? Is a consent or privacy notice needed?
2. **Terms of service, and Vimeo first:** who confirms YouTube and Vimeo terms compliance (legal or you)? If nobody can confirm the official YouTube IFrame API reference and Developer Policies before Sprint 3 planning, is it acceptable to ship Vimeo (LMS-4b) first and hold YouTube (LMS-4a)?
3. **Duration source of truth:** do you accept a staff-entered (editor pre-filled) duration as the source of truth for third-party lessons? If staff enter it wrongly, completion becomes too easy (too short) or needs more than one viewing (too long).
4. **Vendor-side failures:** do you accept that vendor-side problems (video removed, made private or region-blocked, or ads shown) can stop a learner completing the lesson until staff fix it?

## Sprint 2 review (PO, 2026-12-21, branch `sprint-2`, commit `f7b04df`)
Evidence (re-run by the orchestrator): `npm test` x3 = 191/191, `npm run e2e` = 62/62 with 0 todo, no stray servers. Tech-lead reviews: snapshot `50aaef7` 0 Blocker / 0 Major; T19 on `7315954` 0 Blocker and 1 Major (LMS-16 e2e missing), now closed by `test/e2e/video-integrity.e2e.cjs`; n1 to n4, m1, m3, m4 all Fixed (`docs/scrum/sprints/sprint-2-review-tech.md`; **m2 is still "Open" there, see LMS-18**). UX review (`docs/design/sprint-2-ux-review.md`): 0 Blocker, M1 and M2 fixed, m5 accepted, m8 and m9 open (now LMS-21, LMS-22). I read the named tests, not only the reports.

| Story | Verdict | Points | Evidence, by AC (named tests) |
|---|---|---|---|
| LMS-9 | Accepted | 2 | AC1 to AC5 and AC7: `test/users.test.js` "LMS-9 AC1" ... "AC7" (sessions, lock, own session kept, no-change values, 400 saves nothing, 404/403/401). AC6 (one transaction): tech lead confirmed `tx()` in review. |
| LMS-8 | Accepted | 1 | AC1 `test/sql-scope.test.js` "LMS-8 AC1" (plus the stricter m1 template-literal guard); AC2 to AC4 "LMS-8 AC2/AC3/AC4". |
| LMS-11 | Accepted | 2 | AC1 to AC5: `test/enrollments.test.js` "LMS-11 AC1/AC2" (each value x 3 roles), "AC2 ordering", "AC3", "AC4", "AC5" (notifications, report, dashboard). AC6 to AC7: `test/e2e/validation.e2e.cjs` "LMS-11 AC6", "AC7", "AC6/AC7 ... 375px light and dark", plus TZ and XSS tests. Bonus: BUG-3 fixed. |
| LMS-10 | Accepted | 3 | AC1 to AC5: `test/users.test.js` "LMS-10 AC1" to "AC5", the UNIQUE race, the `emailHint` guard and the migration test. AC6 and AC7: `test/e2e/validation.e2e.cjs` "LMS-10 AC6" (x5 variants) and "AC7 ... 375px light and dark". |
| LMS-15 | Accepted with conditions | 1 (burns when met) | Proven now: AC1 (versions, tech-lead table), AC2 (`test/ci-config.test.js` "LMS-15 AC2", mutation-tested), AC4 (matrix unchanged). **AC3 not provable until the PR run exists.** |
| LMS-14 | Accepted with conditions | 2 (burns when met) | Proven now: AC1 and AC4 (`ci-config.test.js` "LMS-14 AC1/AC4" x2, plus the bash simulation of the retry script), AC2 and AC3 (cache key test "LMS-14 AC2/AC3"). **AC5 and AC6 need CI runs.** |
| LMS-12 | Accepted with conditions | 2 (burns when met) | Proven now: AC1 to AC5 and AC7 (`ci-config.test.js` "LMS-12 AC1" to "AC4", "AC7"; lockfile integrity checked by the tech lead against the registry). **AC6 needs the PR run.** |
| LMS-13 | Accepted (spike, on its ADR) | 2 | AC1 to AC5: ADR-0004 exists (status Proposed), answers a to f, recommends Go with reduced scope, peer review done (`docs/adr/0004-review-backend.md`), no production code in the spike, LMS-4 split into 4a and 4b on 2026-12-01. ADR stays Proposed until the stakeholder answers the four questions. |
| LMS-20 | Accepted | 1 | `test/video-integrity.test.js` "LMS-20 AC1" to "AC5" (burst, any frequency, honest 1x and 2x, concurrent, failed beat); AC6 e2e: Sprint 1 anti-skip journey green plus `LMS-20: a forged burst of 100 heartbeats from the learner page ...` in `video-integrity.e2e.cjs`. |
| LMS-16 | Accepted | 3 committed (5 actual) | AC1 to AC7: `test/video-integrity.test.js` "LMS-16 AC1" to "AC7". AC8 to AC11: `test/e2e/video-integrity.e2e.cjs` "AC8" (x4), "AC9" (client, server, double-click), "AC10" (x3), "AC11 ... 375px light and dark", plus "BUG-4". AC12 met. Tech-lead Major M1 is closed. Demo seed is clean (0 of 4 video lessons without a duration). |
| BUG-3 | Accepted | n/a (bug found in sprint) | `test/enrollments.test.js` "BUG-3 ..." (`"45"`, `{}`, `null`, `[]`, `["x"]`, numeric string, `0`, `1.5`, `-4` x 3 roles, nothing written) and "T19 n1" (unknown and unsafe ids give 400, nothing written). |

**Velocity.** Committed 19. Accepted outright: 14 (LMS-9 2, LMS-8 1, LMS-11 2, LMS-10 3, LMS-13 2, LMS-20 1, LMS-16 3). Accepted with conditions: 5 (LMS-15 1, LMS-14 2, LMS-12 2). **Sprint 2 velocity: 14 burned now, 19 once the CI conditions are met** (LMS-16's extra effort, about 5 actual, is recorded but not re-planned).

**Conditions (same model as LMS-1).** Not rejected and not split: all code and tests exist, the gap is CI evidence that cannot exist before the sprint PR does.
1. **LMS-15 AC3:** the sprint PR's CI run has all 4 jobs green and its annotations contain no "Node.js 20 actions are deprecated" warning. Run URL in `CHANGELOG.md`.
2. **LMS-12 AC6:** the same run shows the `e2e` job green with `npm ci`. Run URL in `CHANGELOG.md`.
3. **LMS-14 AC6:** two consecutive green PR runs with the same Playwright version, the second showing "Cache restored from key". Both URLs in `CHANGELOG.md`.
4. **LMS-14 AC5:** one run on a throwaway branch with the browser name `chromium-nope` shows `attempt 1/3` to `3/3`, the job failing at the step named "Install Playwright browsers ...", and the upload step passing. Run URL in `CHANGELOG.md`; the stakeholder deletes the branch.
5. If any of these shows a real defect, the story goes back to Ready with a bug. The orchestrator also reads the newest commits' CI runs (not yet read) before the PR.
6. **Sprint-close condition for all stories (DoD #6):** `CHANGELOG.md` has no Sprint 2 entry yet. Devops adds the 1.2.0 entry (stories, the new 400 messages, the CI run URLs above, the `ci-retry.sh` script, the ops note for untrimmed colliding emails from tech review i2), and the README lists the new 400 messages. I accepted the stories on the same basis as Sprint 1 (docs closed at sprint close); if the entry is missing at close, the acceptance stands but the sprint is not closed.

**Stakeholder-approved decisions (2026-12-22).** Taken by the PO or the team during Sprint 2 (recorded 2026-12-21) and approved by the stakeholder on 2026-12-22. All four are retained as they are.
1. **LMS-16 fails closed (approved):** a video lesson with no staff-set length cannot be completed, until staff set a length. Learners can still watch, and resume works. Effect: any legacy video lesson with a 0 length blocks completion and certificates for that course until fixed (LMS-22 makes them visible). The demo seed is unaffected. Rationale: a fixed floor was rejected because it is wrong for short and long videos. Affects LMS-16, LMS-22.
2. **Completions gained through the old exploits are not revoked (approved)** (the heartbeat burst, the forged duration). Rationale: nothing records how they were earned, so they cannot be told apart. Past certificates stay valid. Affects LMS-20, LMS-16.
3. **A manager gets 400 (not 403) for an enrolment request that names a user id that does not exist (approved)** (`Unknown user id`, tech review n1). The 403 for a real user outside their team is unchanged. Rationale: a clear validation error; the small information difference (a manager can learn that an id does not exist) is accepted. Affects BUG-3 and the enrolment endpoints.
4. **Staff must set a duration on the next edit of a legacy video lesson (approved), even a title-only edit** (it returns 400 until they do). Rationale: closes the fail-closed gap in decision 1 at the point staff touch the lesson. Affects LMS-16, LMS-20 (duration is the base of the server cap), LMS-22.

Also unchanged: past due dates are accepted and shown overdue at once (decided 2026-12-01).

**ADR-0004 answers (stakeholder, 2026-12-22).** Question 3 (duration source of truth): **YES**. The staff-entered duration stays authoritative for LMS completion calculations. Questions 1, 2 and 4 are **not answered**; they are deferred to the Sprint 4 compliance review and LMS-4a and LMS-4b stay "Ready pending stakeholder". Delivery: the stakeholder opens and merges the Sprint 2 PR and handles PR #1 and the `ci-failure-check` branch. The CI conditions on LMS-12, LMS-14 and LMS-15 above still depend on the pull-request runs once the PR is open.

**Leftovers logged.** LMS-21 (toast behind dialog, UX m8), LMS-22 (No length set badge, UX m9), LMS-23 (due-date error wording, UX m5), LMS-24 (Add-user single POST assertion, BUG-2 follow-up), LMS-25 (role validation, tech review i5). Already logged: LMS-17, LMS-18 (this is tech review m2, still open: an admin password change does not cancel outstanding reset links), LMS-19. Not logged, no action: UX m7 (optional trim of `aria-describedby`), tech review i1, i3, i4 (accepted risks). The README mention of the new 400 messages is devops's (condition 6).

## Sprint 3 candidates (proposed order, 2026-12-21; not yet planned or approved)
Scope decision of 2026-12-01: Sprint 3 is features (LMS-4, LMS-6, LMS-5). Capacity assumed 20 (Sprint 1 velocity 18, Sprint 2 19).
1. **LMS-18** (1, Should): cancel outstanding reset links on an admin password change. Security, tiny, already Ready. Do first.
2. **LMS-17** (1, Should): password minimum on admin create. Same area (`POST /api/users`), so run it right after LMS-18, with **LMS-25** (1, Should, role validation) in the same file area.
3. **LMS-22** (1, Should): the "No length set" badge, so staff can find lessons blocked by the LMS-16 decision.
4. **LMS-6** (5, Could): question bank, now Ready.
5. **LMS-5a** (5, Could): learning paths, then **LMS-5b** (3, Could) path certificate if capacity allows. Both are now Ready (LMS-5a needs a UX spec and an ADR first).
6. **LMS-4b then LMS-4a** (3 + 5, Should): **blocked on the four ADR-0004 stakeholder questions.** If they are answered, they should go first in value terms and displace LMS-5a/5b. If YouTube terms cannot be confirmed, only LMS-4b ships first (with the shared parts moved into it; the tech lead re-estimates).
7. Small, only if room: LMS-24 (1), LMS-21 (1), LMS-19 (1, Could), LMS-23 (1, Could).
A possible fill without LMS-4: LMS-18 + LMS-17 + LMS-25 + LMS-22 (4) + LMS-6 (5) + LMS-5a (5) + LMS-5b (3) + LMS-24 (1) + LMS-21 (1) = 19.
**Proposed Sprint 3 goal (if LMS-4 is blocked):** Close the remaining account-security gaps, make missing video lengths visible to staff, and give instructors and admins two new ways to build training: randomised quizzes and learning paths with a certificate.
**Proposed Sprint 3 goal (if LMS-4 is unblocked):** Let instructors use Vimeo (and, once its terms are confirmed, YouTube) lessons that still require real watching, while closing the remaining account-security gaps.

### LMS-1: Health endpoint, Docker image and CI pipeline
- **Type:** Tech debt · **Priority:** Must · **Estimate:** 3 · **Status:** Accepted (Done; conditions met 2026-12-01, was "Accepted with conditions" at the Sprint 1 review on 2026-11-30)
- **As an** admin **I want** the LMS to run in a container with automated tests on every change **so that** releases are repeatable and safe.
- **Acceptance criteria**
  1. Given the server is running, When `GET /api/health` is called without auth, Then it returns 200 `{ "status": "ok", "db": "ok" }`.
  2. Given the repo, When `docker compose up` runs, Then the app is reachable on port 3000 and data and uploads persist in volumes across restarts.
  3. Given a push or pull request, When CI runs, Then `npm test` runs on Node 22 and the build fails on any test failure.
- **Notes / out of scope:** Sprint 0 retro action item (devops-engineer). CI should also run `npm run e2e` once LMS-2 lands (can be added in the same sprint). No deployment/release pipeline.
- **PO review (Sprint 1, 2026-11-30):**
  - AC1 **met**: `test/health.test.js` covers 200 without auth, ignored bad token, other methods 404, and 503 without a stack log.
  - AC2 **not verified**: there is no Docker daemon here. The automated check exists (CI `docker` job: build, `up --wait`, health, register a user + upload a file, `down` without `-v`, `up`, verify both persisted) and the tech lead reviewed the image and compose files statically. A test that has never run is not evidence, so AC2 is not accepted yet.
  - AC3 **not verified**: `ci.yml` is correct on review (matrix 22.x and lts/*, `npm test`, pipefail fixed in M1), but it has never run, and the project is not yet a git repository with a GitHub remote.
  - **Decision:** not rejected and not split, because all the work is built and the remaining gap is evidence, not code. Points do not burn until the conditions are met.
  - **Conditions for Done:** (1) the first GitHub Actions run on the default branch is green for all three jobs (`test` x2, `e2e`, `docker`); (2) one deliberate red build (a failing test on a throwaway branch) shows CI fails, per the LMS-1 test plan AC3 (neg); (3) the README image line matches the pinned Dockerfile tag; (4) the CHANGELOG known-issue line is updated with the result. If (1) or (2) fails, the story goes back to Ready for Sprint 2 with a bug for the failing job.
- **PO condition check (2026-12-01): Accepted, Done, 3 points burned.** Evidence was checked by the orchestrator through the GitHub API, and I cross-checked the repo files.
  - (1) **Met.** First run on `main`, [46660659376](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376) (commit `a2812b7`): all 4 jobs succeeded (`npm test` on Node 22.x, `npm test` on Node lts/*, `e2e`, `docker compose` with health and volume persistence; the user and the uploaded file survive `down`/`up`). This proves AC2 and AC3 (green path). A second run on `main`, 46661727634 (commit `9c86bea`), was also 4/4 green.
  - (2) **Met.** On the throwaway branch `ci-failure-check`, run [46660815256](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256): both `npm test` jobs failed, so CI fails the build on a test failure (AC3 negative case).
  - (3) **Met.** README line 110 now names `node:22.23.5-alpine3.24`, which matches line 6 of the `Dockerfile`.
  - (4) **Met.** The CHANGELOG known-issue section lists the run and job URLs, and "release candidate" is gone.
  - Follow-ups: in the red-path run, the `e2e` job also failed at `npx playwright install --with-deps chromium`, before any test ran (cause unconfirmed, probably transient). This is logged as LMS-14. The actions' Node 20 runtime is deprecated, logged as LMS-15. The stakeholder will delete the remote `ci-failure-check` branch, because this environment got HTTP 403. Neither follow-up blocks acceptance: the green runs on `main` pass every job.
- **Design notes (tech-lead):**
  - **Endpoint** `GET /api/health`: no auth. Runs `db.prepare('SELECT 1 AS ok').get()`. Success returns 200 `{ "status": "ok", "db": "ok" }`. If the query throws, return 503 `{ "status": "error", "db": "error" }` and do not log a stack per probe. Register it in `server/server.js` before the auth routes. `Cache-Control: no-store` is already set by `send()`.
  - **Schema:** none.
  - **Container** (new files `Dockerfile`, `.dockerignore`, `docker-compose.yml`):
    - Base `node:22-alpine`. Copy `package.json`, `server/` and `public/` only. **No `npm install`**: there are zero runtime dependencies, so devDependencies (Playwright, ADR-0001) can never reach the image.
    - Run as the non-root `node` user. `ENV LMS_DB=/app/data/data.db PORT=3000`. `mkdir -p /app/data /app/uploads && chown node:node` both **in the image**, so that named volumes inherit the ownership. Without this the server cannot write to them, because `server.js` creates `uploads/` under the app root (`/app/uploads`).
    - `HEALTHCHECK` uses `node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`, which avoids relying on busybox wget.
    - `CMD ["node","--disable-warning=ExperimentalWarning","server/server.js"]`.
    - Compose: service `lms` with `ports: "3000:3000"` and named volumes `lms-data:/app/data` and `lms-uploads:/app/uploads`. An optional Caddy service goes under a `profiles: [https]` key, so the default `up` stays simple.
    - `.dockerignore`: `node_modules`, `data.db*`, `uploads/*` (keep `.gitkeep`), `.git`, `test/`, `docs/`, `.claude/`.
  - **CI** (`.github/workflows/ci.yml`): on `push` and `pull_request`.
    - Job `test`: matrix Node `22.x` and `lts/*`, `actions/setup-node`, `npm test`. No install step is needed.
    - Job `e2e`, added in a later task once `npm run e2e` exists: Node 22, `npm install --no-audit --no-fund`, `npx playwright install --with-deps chromium`, `npm run e2e`, and upload the traces/screenshots directory on failure.
    - Optional job `docker`: `docker build .`, then run the container and curl `/api/health`. This proves AC2 on CI, since it cannot be proven locally.
  - **Where code goes:** `server/server.js` (1 route), `test/health.test.js` (new; do not edit `test/api.test.js`), and the devops files above. `docs/ops/runbook.md` covers deploy, rollback, backup/restore and volumes.
  - **Risks:**
    - The Docker daemon is not running in the dev sandbox. The `docker` and `docker compose` v5 CLIs exist, so devops can run `docker compose config -q` for syntax but cannot build or run the image. AC2 must therefore be verified on CI or by the stakeholder.
    - Exposing `/api/health` without auth is fine because it reveals nothing beyond "up".

### LMS-2: Browser end-to-end regression suite
- **Type:** Tech debt · **Priority:** Must · **Estimate:** 5 (raised from 3 by tech lead: the seed videos are on an external host that is blocked in this environment and in offline CI, so the video anti-skip journey needs a local fixture and request interception) · **Status:** Accepted (Sprint 1 review, 2026-11-30)
- **As a** team **we want** automated browser tests of the key journeys **so that** UI regressions are caught before release.
- **Acceptance criteria**
  1. Given `npm run e2e`, Then Playwright covers login per role, enrol, complete a text lesson, the video anti-skip check, passing a quiz, viewing the certificate, the manager report, and the appraisal flow.
  2. Given any page error during the run, Then the suite fails.
  3. Given the suite runs, Then it starts its own server on a temp DB (`LMS_DB` in a temp dir, non-default `PORT`) and never touches `data.db`.
- **PO review (Sprint 1, 2026-11-30):** Accepted. AC1: all 8 journeys in `test/e2e/journeys.e2e.cjs` (login per role, enrol, text lesson, video anti-skip both halves, quiz, certificate incl. public verify, manager report, appraisal flow). AC2: every test ends with `assertNoPageErrors`, and a meta-test proves the collector catches errors. AC3: first and last tests prove the temp DB, non-default port and untouched `data.db`. 28/28 green in the full run; CI `e2e` job fails on failure (M1 fixed). Bonus value: the suite found BUG-1 (fixed). Note: CI-side green run is covered by LMS-1's condition.
- **Notes / out of scope:** Sprint 0 retro action item (qa-engineer). Assumption: Playwright is a **devDependency** only, so the zero-runtime-dependency rule still holds; tech lead decides whether this needs an ADR. Should land early in the sprint: LMS-7 and LMS-3 have UI and their DoD requires e2e coverage in `test/e2e/`.
- **Design notes (tech-lead):** see **ADR-0001** (Playwright as a devDependency).
  - **package.json:**
    - Add `"devDependencies": { "playwright": "1.63.0" }`. Pin it exactly, matching the version pre-installed globally here.
    - Add script `"e2e": "node --test --test-concurrency=1 test/e2e/*.e2e.cjs"`. `npm test` keeps its glob `test/*.test.js`, so e2e files are never picked up by `npm test`.
    - **Do not run `npm install` or `playwright install` locally.** `require('playwright')` already resolves through the global `NODE_PATH`, and the browsers are in `/opt/pw-browsers` (`PLAYWRIGHT_BROWSERS_PATH`).
  - **Files must be CommonJS `.cjs`:** the package is `"type": "module"`, and ESM `import` ignores `NODE_PATH`, so `require()` from `.cjs` is what makes the global install resolvable.
    - `test/e2e/helpers.cjs`:
      - `startServer()` picks a free port (`net.createServer().listen(0)`), makes a `fs.mkdtempSync` dir, and spawns `node server/server.js` with `{ PORT, LMS_DB: <tmp>/e2e.db }`.
      - It waits until `GET /api/health` returns 200. Until LMS-1's route lands, it falls back to any HTTP response from `/api/me`.
      - It returns `{ base, stop }`, and `stop()` kills the child and removes the tmp dir.
      - `newPage(browser)` attaches `page.on('pageerror')` and `page.on('console', m => m.type()==='error')` collectors. Every test ends by asserting that both are empty (AC2).
      - `login(page, email, pw)` fills `[name=email]` and `[name=password]`. **Select by form field names and roles, not by visible copy**, because LMS-7 changes the login page copy in this sprint.
    - `test/e2e/journeys.e2e.cjs` holds the 8 journeys from AC1. Use `node:test` (`describe`/`test`), with one browser per file (`chromium.launch()`), `trace: 'off'`, and `before`/`after` hooks for the server.
  - **Video anti-skip journey:**
    - Seed videos point to `commondatastorage.googleapis.com`, which **returns 403 through this sandbox's proxy**. Intercept `https://commondatastorage.googleapis.com/**` with `page.route` and fulfil it from a committed fixture `test/e2e/fixtures/sample.mp4`. Generate it once with the system `ffmpeg` (`/usr/bin/ffmpeg`): 16 s, 160x120, 10 fps, H.264 (Chromium here reports `canPlayType('video/mp4')` = probably), size under 100 KB.
    - Seed lesson durations are 15 s, so the fixture must be at least 15 s.
    - The test asserts two things:
      1. Seeking to the end (`video.currentTime = duration`) followed by a heartbeat does **not** complete the lesson.
      2. Real playback does complete it (`playbackRate = 2` is allowed by the server cap of 2.05x, so it takes about 7 s).
    - Also route-abort any other external host, so the suite is offline-safe.
  - **Schema / API:** none. The suite never touches `data.db` or the repo `uploads/` (AC3), so it does not upload files.
  - **Risks:**
    - Flaky video timing. Use `expect`-style polling on the API (`GET /api/courses/:id`) rather than fixed sleeps.
    - The UI changes in G2 and G3 (LMS-7 and LMS-3 edit `public/app.js`). The journeys are the regression net, so rerun them after each UI group.
    - CI runner time is about 1 to 2 minutes.

### LMS-7: Account lockout and admin-issued password reset
- **Type:** Story · **Priority:** Must · **Estimate:** 5 (confirmed by tech lead) · **Status:** Accepted (Sprint 1 review, 2026-11-30)
- **As a** user **I want** my account locked after repeated failed logins, and a way to regain access when I forget my password **so that** my account is protected against password guessing and I am not stuck when I forget it.
- **As an** admin **I want** to issue a one-time reset link and unlock accounts **so that** I can restore access without knowing or choosing the user's password.
- **Acceptance criteria**
  *Lockout*
  1. Given an active user with 0 failed attempts, When `POST /api/auth/login` is called 5 times in a row with the correct email and a wrong password, Then attempts 1–5 each return 401 `Invalid email or password`, and the account is now locked for 15 minutes.
  2. Given a locked account, When `POST /api/auth/login` is called with the **correct** password, Then it returns 423 with message `Account locked. Try again later or ask your administrator to reset your password.` and no session token is created.
  3. Given a user with 1–4 failed attempts, When they log in with the correct password, Then it returns 200 with a token and their failed-attempt count is reset to 0.
  4. Given a locked account whose 15-minute lock has expired (tests may set the lock expiry in the past directly in the DB), When the user logs in with the correct password, Then it returns 200 and the failed-attempt count is 0.
  5. Given a login with an email that does not exist, When it is called any number of times, Then it always returns 401 `Invalid email or password` (never 423) and nothing is stored.
  6. Given an admin, When `POST /api/users/:id/unlock` is called, Then it returns 200, the user's lock and failed-attempt count are cleared, and the user can log in immediately. Given a non-admin, Then the same call returns 403.
  7. Given an admin, When `GET /api/users` is called, Then each user includes `locked: true|false`.
  *Admin-issued reset link*
  8. Given an admin, When `POST /api/users/:id/reset-link` is called, Then it returns 201 `{ "url": "<origin>/#/reset/<token>", "expires_at": "<ISO datetime 24h from now>" }`, where the token is at least 32 random bytes hex-encoded.
  9. Given an instructor, manager or learner, When they call `POST /api/users/:id/reset-link`, Then it returns 403. Given an unknown user id, Then an admin gets 404.
  10. Given a second reset link is issued for the same user, Then the earlier unused link no longer works (only the newest link is valid).
  11. Given a valid unused token, When `POST /api/auth/reset` is called without auth with `{ "token", "password" }` and a password of 6+ characters, Then it returns 200, the new password works for login, the old password returns 401, the user's lock and failed-attempt count are cleared, and **all** of that user's existing sessions are revoked (an old bearer token now gets 401 on `GET /api/me`).
  12. Given a token that is already used, expired (tests may set expiry in the past in the DB), or unknown, When `POST /api/auth/reset` is called, Then it returns 400 `Invalid or expired reset link` and no password changes.
  13. Given a valid token and a password shorter than 6 characters, When `POST /api/auth/reset` is called, Then it returns 400 `Password must be at least 6 characters` and the token stays usable.
  14. Given the database, Then reset tokens are stored only as a hash (SHA-256), never in plain text.
  *UI*
  15. Given an admin on the Users page, When they click "Create reset link" for a user, Then a dialog shows the link with a Copy button and its expiry; locked users show a "Locked" badge and an "Unlock" button.
  16. Given anyone opens `/#/reset/<token>`, When they enter a new password twice (matching, 6+ chars) and submit, Then they see a success message and a link to log in; mismatched passwords show an inline error without calling the API; an invalid/expired link shows `This reset link is invalid or has expired. Ask your administrator for a new one.`
  17. Given the login page, Then it shows the text "Forgot your password? Ask your administrator for a reset link.", and a 423 response is shown as the lock message from criterion 2.
- **Notes / out of scope:**
  - Decision (stakeholder pre-approved): there is **no email server**, so self-service "email me a link" is out of scope. The admin generates the link and hands it to the user out-of-band (chat, in person). Email delivery can be a later story.
  - Assumptions: lockout threshold 5 **consecutive** failures, lock duration 15 minutes, link valid 24 hours, single use. A locked account returns 423 even with the right password; this tells an attacker that the email exists, which we accept for an internal LMS (unknown emails stay 401, crit. 5).
  - Builds on existing code: `POST /api/auth/login` and `PUT /api/users/:id` in `server/server.js` (admins can already overwrite a password; that stays). New columns/table go in idempotent migrations in `server/db.js`.
  - Inactive users (`active = 0`) still cannot log in after a reset; reactivation is unchanged.
  - Out of scope: user-chosen self-service reset, password-strength rules beyond 6 chars, audit log, CAPTCHA, IP-based rate limiting.
  - UX spec: `docs/design/LMS-7-lockout-password-reset.md`. Design: ADR-0003.
- **PO review (Sprint 1, 2026-11-30):** Accepted. AC1–AC14: one named test each in `test/auth.test.js` (plus the double-submit race, the reset pre-check, inactive users and idempotent migrations). AC15–AC17: `test/e2e/auth.e2e.cjs` (9 tests: hint, 423 via the UI, Locked/Unlock, non-admins see no actions, link → copy → reset → sign in, malformed token, signed-in edge case, 375px light/dark, HTML-name escaping). Tech review clean on lockout and tokens; UX Majors M2 (sign-in labels) fixed. Follow-ups outside this story's scope: LMS-9 (admin password overwrite), LMS-10 (email validation).
- **Design notes (tech-lead):** see **ADR-0003** (lockout and reset-token design).
  - **Migrations** (in `server/db.js`, after the main `db.exec` and before `seed()`). SQLite has no `ADD COLUMN IF NOT EXISTS`, so add a helper:
    ```js
    function addColumn(table, column, ddl) {
      if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    }
    addColumn('users', 'failed_logins', 'failed_logins INTEGER NOT NULL DEFAULT 0');
    addColumn('users', 'locked_until', 'locked_until TEXT');          -- SQLite UTC 'YYYY-MM-DD HH:MM:SS', NULL = not locked
    db.exec(`CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,                                 -- sha256(token) hex; plaintext never stored (AC14)
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,                                        -- datetime('now','+24 hours')
      used_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id);`);
    ```
    Store every timestamp in SQLite `datetime('now')` format and compare in SQL, the same way `sessions.expires_at` works. Convert to ISO only in API output, using `sqlTime()`: `new Date(sqlTime(x)).toISOString()`. Constants: `MAX_FAILED_LOGINS = 5`, `LOCK_MINUTES = 15`, `RESET_TTL_HOURS = 24`.
  - **`POST /api/auth/login`** (changed; no auth). Body `{ email, password }`.
    1. `u = SELECT * FROM users WHERE email = ? AND active = 1`. If there is no row, return **401** `Invalid email or password` and write nothing (AC5; inactive users behave the same way).
    2. If `u.locked_until > datetime('now')`, return **423** `{ "error": "Account locked. Try again later or ask your administrator to reset your password.", "locked_until": "<ISO 8601 UTC>" }`. Do not verify the password, do not increment the counter and do not extend the lock (AC2). The 423 is returned whatever password was sent.
       - `locked_until` was agreed with the UX spec so the UI can show the minutes remaining. It discloses nothing beyond what the 423 already does. Build it with `send(res, 423, {...})`, not `fail()`, because `fail` only carries a message.
    3. If `locked_until` is set but in the past, treat the account as fresh: `UPDATE users SET failed_logins = 0, locked_until = NULL` before step 4 (AC4).
    4. If the password is wrong, run this single atomic statement, which is safe under concurrent requests, and then return **401** `Invalid email or password`. The 5th failure also returns 401 (AC1):
       `UPDATE users SET failed_logins = failed_logins + 1, locked_until = CASE WHEN failed_logins + 1 >= 5 THEN datetime('now','+15 minutes') ELSE NULL END WHERE id = ?`
    5. If the password is right, `UPDATE users SET failed_logins = 0, locked_until = NULL` and return **200** `{ token, user }` (AC3).
    - Extend `publicUser()` to also strip `failed_logins` and `locked_until`, and use it in `authenticate()`, so `/api/me` and the login response never leak them.
  - **`GET /api/users`** (changed): add `(u.locked_until IS NOT NULL AND u.locked_until > datetime('now')) AS locked` and `u.locked_until` to the select.
    - Map `locked` to a boolean.
    - Response items gain `"locked": true|false` (AC7) and `"locked_until": "<ISO>"|null`. Return `null` when the user is not currently locked; this is used for the badge tooltip in the UX spec.
    - Do not expose `failed_logins`.
  - **`POST /api/users/:id/unlock`**: `roles('admin')`, empty body.
    - Unknown id returns 404 `User not found`. A non-admin gets 403 (from `roles`).
    - `UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?` returns **200** `{ "ok": true }`. It is idempotent (AC6).
  - **`POST /api/users/:id/reset-link`**: `roles('admin')`, empty body.
    - Unknown id returns 404. Instructor, manager or learner gets 403 (AC9).
    - In `tx()`:
      1. `DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL`, so only the newest link is valid (AC10).
      2. `token = crypto.randomBytes(32).toString('hex')` (64 hex chars).
      3. `INSERT (user_id, token_hash = sha256hex(token), created_by = req.user.id, expires_at = datetime('now','+24 hours'))`.
    - Response **201** `{ "url": "<origin>/#/reset/<token>", "expires_at": "2026-12-01T10:00:00.000Z" }` (AC8).
    - `<origin>` is `process.env.PUBLIC_URL` (trailing `/` stripped) if set, otherwise `` `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}` ``. Document `PUBLIC_URL` in the README.
    - Issuing a link for an inactive user is allowed. A reset does not reactivate the user (see Notes).
  - **`POST /api/auth/reset/check`** (token pre-check; no auth). Body `{ token }`.
    - Returns **200** `{ "valid": true, "email_hint": "l•••@lms.local", "expires_at": "<ISO>" }`, or **400** `{ "error": "Invalid or expired reset link" }` for any unknown, used, expired or malformed token. It is read-only and never consumes the token.
    - The reset page calls it on load and shows the invalid state (UX spec 3.4) straight away.
    - `email_hint` is the first character of the local part, then `•••`, then `@` and the domain. Only someone holding a valid 256-bit token sees it, and that person could reset the password anyway, so it reveals nothing new.
    - *Changed from the orchestrator and UX request (`GET /api/auth/reset/:token`, 410/404):*
      1. **POST with the token in the body, not GET with the token in the path.** The path of a GET is written to reverse-proxy access logs (the Caddy/nginx setup in the runbook), which would leave a live 24-hour credential in plain text in log files. That undoes AC14 (hash-only storage).
      2. **A single 400 rather than 410/404.** This keeps the uniform behaviour of AC12 and UX spec §3.4 / line 206 ("expired, used and unknown share one message on purpose"), and avoids a used-vs-never-existed oracle.
    - Frontend token format check: use exactly `/^[0-9a-f]{64}$/` (lowercase, as issued), not `{64,}`. Anything else goes straight to the invalid state.
  - **`POST /api/auth/reset`**: no auth. Body `{ token, password }`.
    1. If `String(token)` does not match `/^[0-9a-f]{64}$/`, or there is no row `WHERE token_hash = sha256hex(token) AND used_at IS NULL AND expires_at > datetime('now')`, return **400** `Invalid or expired reset link` (AC12).
    2. If `String(password).length < 6`, return **400** `Password must be at least 6 characters`. The token is untouched (AC13).
    3. In `tx()`:
       - `UPDATE password_resets SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL`. If `changes !== 1`, return 400 `Invalid or expired reset link`. This protects against a double-submit race.
       - `UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?`.
       - `DELETE FROM sessions WHERE user_id = ?` (AC11).
    4. Return **200** `{ "ok": true }`. Do not auto-login; the user signs in with the new password.
    - The frontend `api()` helper does not log out on 401 or 400 for `/api/auth/*`, so the reset page error handling works as is.
  - **UI** (in `public/app.js`, plus `public/styles.css` if the UX spec needs a dialog style). Follow `docs/design/` (ux-designer).
    - `renderLogin`: add the static "Forgot your password? Ask your administrator for a reset link." line. 423 errors already render `err.message` in `#err`.
    - New route `on('/reset/:token', fn, { public: true, bare: true })`. It works whether or not a user is logged in. It has two password inputs, does a client-side match and length check before calling the API, and shows success with a `#/login` link. Show the invalid-link copy on 400 `Invalid or expired reset link`.
    - `/people` (admin only):
      - Show a "Locked" badge (`badge bad`) and an "Unlock" button when `u.locked` is true.
      - Add a "Create reset link" button that opens a dialog with a read-only input, a Copy button (`navigator.clipboard.writeText`, falling back to selecting the input text) and the expiry from `fmtDate`/`toLocaleString`.
      - All values go through `esc()`.
  - **Tests:**
    - `test/auth.test.js` (new) covers AC1 to AC14. It may `import { db } from '../server/db.js'` after setting `LMS_DB` (same module instance as the server) to backdate `locked_until` and `expires_at`, and to assert that `token_hash` is 64 hex characters and never equals the plaintext token.
    - Use **fresh users created via `POST /api/users`** for lockout tests, so the seeded accounts are never locked.
    - `test/e2e/auth.e2e.cjs` covers AC15 to AC17.
  - **Risks:**
    1. **Lockout DoS:** anyone who knows an email can lock it for 15 minutes. This is accepted (see Notes); the admin can unlock.
    2. **Host-header injection** into the reset URL. Only the admin sees the URL. Recommend setting `PUBLIC_URL` in production (runbook).
    3. `PUT /api/users/:id` password overwrite does **not** revoke sessions today. This is out of scope; logged as follow-up candidate.
    4. Timing: unknown emails skip scrypt, so response time reveals whether an email exists. This is accepted, consistent with the 423 disclosure.
    5. The existing `test/api.test.js` does 1 bad login for `learner@`, which is well under the threshold.

### LMS-3: Due-date reminders and overdue notifications
- **Type:** Story · **Priority:** Should · **Estimate:** 5 (confirmed by tech lead) · **Status:** Accepted (Sprint 1 review, 2026-11-30)
- **As a** learner **I want** in-app notifications when an assigned course is due within 3 days or is overdue **so that** I finish compliance training on time.
- **As a** manager **I want** to be told when someone in my team has an overdue course **so that** I can follow up before it becomes a compliance issue.
- **Acceptance criteria**
  1. Given a learner with an incomplete enrollment whose `due_date` is today, tomorrow, or up to 3 days from today, When they call `GET /api/notifications`, Then the response contains an item `{ "type": "due_soon", "course_id", "course_title", "due_date" }` for it.
  2. Given a learner with an incomplete enrollment whose `due_date` is before today, Then `GET /api/notifications` contains `{ "type": "overdue", "course_id", "course_title", "due_date" }` for it (a course due today is `due_soon`, not `overdue`, matching the existing overdue rule `due_date < date('now')`).
  3. Given enrollments that are completed, have no due date, or are due in 4+ days, Then they produce no notification.
  4. Given a manager whose direct report (`users.manager_id` = manager) has an incomplete overdue enrollment, When the manager calls `GET /api/notifications`, Then it contains `{ "type": "team_overdue", "user_id", "user_name", "course_id", "course_title", "due_date" }`. Overdue courses of users who are not their direct reports, or of inactive users, never appear.
  5. Given the response, Then it has the shape `{ "count": <number of items>, "items": [...] }`, items sorted by `due_date` ascending, and each user only ever receives their own and (for managers) their direct reports' items. Unauthenticated calls get 401.
  6. Given a learner completes the course (progress reaches 100%), When notifications are fetched again, Then that course's `due_soon`/`overdue` items and the manager's matching `team_overdue` item are gone.
  7. Given a logged-in user with `count > 0`, When any page loads or the route changes, Then the header shows a bell with a badge showing the count (`9+` above 9); with `count = 0` the bell shows no badge.
  8. Given the user clicks the bell, Then a panel lists each item with course title, due date and status text ("Due in N days" / "Due today" / "Overdue" / "<name>: overdue"); clicking a learner item opens the course, clicking a `team_overdue` item opens that learner's transcript. With no items it shows "You're all caught up".
- **Notes / out of scope:**
  - Assumption: notifications are **computed at request time** from `enrollments` (no notifications table, no scheduler, no push). This makes "cleared on completion" automatic. "Today" is the server's UTC date, consistent with the existing overdue calculation.
  - Assumption: only direct reports count for managers (no skip-level). Admins/instructors get only their own learner items.
  - Out of scope: email/push delivery (no email server), mark-as-read / dismiss, per-user notification settings, configurable "3 days" window.
  - Builds on existing due-date/overdue logic in `server/server.js` (dashboard and transcript queries); reuse rather than duplicate.
  - UX spec: `docs/design/LMS-3-due-date-notifications.md`. Design: ADR-0002.
- **PO review (Sprint 1, 2026-11-30):** Accepted. AC1–AC6: `test/notifications.test.js` (unit and HTTP, including non-report, inactive report, unpublished course, 401, and completion clearing both learner and manager items). AC7–AC8: `test/e2e/notifications.e2e.cjs` (8 tests: badge = count, `9+`, no badge at 0, panel text and links, manager items to transcript, empty state, 375px topbar bell, completion clears after route change, failing request leaves the page usable). Tech-review M2 (missing e2e) is closed by that file. UX M5 (due dates a day early west of UTC) fixed, so cards and the bell agree. Follow-up: LMS-11 (due_date validation).
- **Design notes (tech-lead):** see **ADR-0002** (computed, not stored, notifications).
  - **Schema:** none. Optional index `CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id)` is not needed at current scale. `UNIQUE(user_id, course_id)` already indexes `user_id` first.
  - **Code:** new module `server/notifications.js` exporting `getNotifications(user)`. It imports `db` from `./db.js` and returns `{ count, items }`. Only the route wiring goes in `server/server.js`: `route('GET', '/api/notifications', auth, (req, res) => send(res, 200, getNotifications(req.user)))`. Keeping the logic out of `server.js` lets it be built in parallel with LMS-7.
  - **`GET /api/notifications`**: auth is any logged-in user. Unauthenticated calls get 401 from `authenticate` (AC5).
    - Response 200:
      ```json
      { "count": 3, "items": [
        { "type": "overdue",      "course_id": 1, "course_title": "…", "due_date": "2026-11-20" },
        { "type": "team_overdue", "user_id": 5, "user_name": "Lina Lee", "course_id": 1, "course_title": "…", "due_date": "2026-11-25" },
        { "type": "due_soon",     "course_id": 2, "course_title": "…", "due_date": "2026-12-02" } ] }
      ```
    - Own items, for every role:
      ```sql
      SELECT CASE WHEN date(e.due_date) < date('now') THEN 'overdue' ELSE 'due_soon' END AS type,
             c.id AS course_id, c.title AS course_title, e.due_date
      FROM enrollments e JOIN courses c ON c.id = e.course_id
      WHERE e.user_id = ? AND e.completed_at IS NULL AND e.due_date IS NOT NULL AND e.due_date <> ''
        AND c.published = 1 AND date(e.due_date) <= date('now', '+3 days')
      ```
      This matches AC1 to AC3. "Today" is `date('now')` (UTC), consistent with the dashboard rule `due_date < date('now')`.
    - Team items, **only when `user.role === 'manager'`**. Admins and instructors get only their own items:
      ```sql
      SELECT 'team_overdue' AS type, u.id AS user_id, u.name AS user_name, c.id AS course_id, c.title AS course_title, e.due_date
      FROM enrollments e JOIN users u ON u.id = e.user_id JOIN courses c ON c.id = e.course_id
      WHERE u.manager_id = ? AND u.active = 1 AND e.completed_at IS NULL AND e.due_date IS NOT NULL AND e.due_date <> ''
        AND c.published = 1 AND date(e.due_date) < date('now')
      ```
      This matches AC4. Always pass `user.id` as a bound parameter; never concatenate it as the dashboard does.
    - Merge the two lists and sort with a deterministic tiebreak, done in JS: `due_date` ASC, then `type`, then `course_title`, then `user_name`. `count = items.length` (AC5).
    - Completion clears items automatically, because `completed_at` is set by `recomputeProgress` at 100% (AC6).
    - Decision: courses with `published = 0` are excluded, because a learner cannot open them. Unpublishing a course silently hides its reminders, which is acceptable.
  - **UI** (`public/app.js`, `public/styles.css`; follow the UX spec in `docs/design/`):
    - In `shell()`, render a bell button with `aria-label` "Notifications", `aria-expanded`, and a badge (`count > 9 ? '9+' : count`, hidden when 0). Place it in **both** the sidebar and the mobile `.topbar`, which shows at 860px or less, or in one shared header element visible in both layouts.
    - After `shell()` renders on every route, call `api('/api/notifications')` without blocking the view. Ignore errors silently, because the 401 path already logs out (AC7).
    - The panel lists items with these status texts:
      - "Due today", "Due in N days" (N = whole UTC-day difference), "Overdue", "<name>: overdue".
      - Learner items link `#/course/:course_id`, and `team_overdue` items link `#/people/:user_id` (AC8).
      - Empty state: "You're all caught up".
    - Close the panel on Escape, on outside click and on route change. All text goes through `esc()`.
  - **Tests:**
    - `test/notifications.test.js` (new). Insert enrollments with relative due dates via `POST /api/enrollments` as admin, using `new Date(Date.now() + n*864e5).toISOString().slice(0,10)` for n = -1, 0, 1, 3 and 4, plus null and a completed one.
    - Cover a manager's direct report vs a non-report vs an inactive report, a 401, and that completion via the API removes the items.
    - Keep dates in UTC to avoid midnight flakiness: compute the dates from the server's date, not the local date.
    - `test/e2e/notifications.e2e.cjs` covers AC7 and AC8 at 375px.
  - **Risks:**
    1. `due_date` is free text from `POST /api/enrollments` (not validated). `date(x)` returns NULL for garbage, which yields no item. Follow-up: validate `YYYY-MM-DD` on assignment.
    2. The fetch on every route change is cheap: two indexed queries.
    3. UTC "today" vs the user's local date can be off by one near midnight. This is accepted per the Notes.

### LMS-9: Admin password change revokes the user's sessions and clears the lock
- **Type:** Story · **Priority:** Must · **Estimate:** 2 (confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As an** admin **I want** a password I set for a user to sign out every existing session of that user **so that** changing the password of a compromised account actually locks the attacker out.
- **Acceptance criteria**
  1. Given a user with two active sessions (two logins), When an admin calls `PUT /api/users/:id` with `{ "password": "<6+ chars>" }`, Then it returns 200, **both** old bearer tokens get 401 on `GET /api/me`, the new password logs in (200), and the old password gets 401.
  2. Given a user who is locked (5 failed logins) or has 1–4 failed attempts, When an admin sets a new password, Then `GET /api/users` shows `locked: false` for that user, the failed-attempt count in the DB is 0, and the user can log in at once with the new password (200, not 423).
  3. Given an admin with two sessions (A and B), When they change their **own** password with session A, Then session A still gets 200 on `GET /api/me` and session B gets 401.
  4. Given `PUT /api/users/:id` without `password`, or with `password` set to `""` or `null` (e.g. a name or role change), Then no session is revoked (the user's token still gets 200 on `GET /api/me`), the password is unchanged, and the lock and failed-attempt count are unchanged.
  5. Given `PUT /api/users/:id` with a non-empty `password` shorter than 6 characters, Then it returns 400 `Password must be at least 6 characters`, and nothing in the request is saved: other fields in the same body, the password, the sessions and the lock all stay as they were.
  6. Given the password change, the session revocation and the lock clear, Then they happen in one transaction: if any part fails, none of it is applied (the tech lead confirms this in review; no fault-injection test is required).
  7. Given an unknown user id, Then an admin gets 404 `User not found`. Given a non-admin, Then the call returns 403 (unchanged behaviour, covered by a test).
- **Notes / out of scope:** Source: Sprint 1 tech review m4, ADR-0003 risk 3. Same transaction pattern as `POST /api/auth/reset`. AC5 adds the same 6-character rule that register and reset already use; today `PUT` accepts any length. Tests go in `test/auth.test.js` or a new `test/users.test.js` (tech lead decides), using fresh users created with `POST /api/users`, never the seeded accounts. API only: the Edit user form needs no change, but its existing e2e journeys must stay green. Out of scope: revoking sessions on role change or deactivation (deactivation is already enforced on every request), and a self-service "change my password" screen.
- **Design notes (tech-lead):** estimate 2 confirmed. One route in `server/server.js`; no schema change.
  - **`PUT /api/users/:id`** (`roles('admin')`, unchanged 403/401). Rewrite the handler body:
    ```js
    const b = await readJson(req);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(p.id) || fail(404, 'User not found');
    const setPw = !(b.password == null || b.password === '');            // AC4: absent, null, "" = no change
    if (setPw && (typeof b.password !== 'string' || b.password.length < 6)) fail(400, 'Password must be at least 6 characters'); // AC5, before any write
    const hash = setPw ? hashPassword(b.password) : null;                // scrypt outside the transaction
    tx(() => {                                                           // AC6: one transaction
      db.prepare(`UPDATE users SET name=?, role=?, ... WHERE id=?`).run(...);  // unchanged statement
      if (setPw) {
        db.prepare('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').run(hash, u.id); // AC2
        db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(u.id, req.token);                              // AC1, AC3
      }
    });
    send(res, 200, { ok: true });
    ```
    `token <> req.token` keeps only the caller's own session; for another user it matches nothing, so all their sessions go (AC1). Same pattern as `POST /api/auth/reset`.
  - **Error contract:** 400 `Password must be at least 6 characters` (non-empty, non-string or < 6 chars; nothing saved), 404 `User not found`, 403 `Forbidden`, 401 unauthenticated.
  - **Tests:** new `test/users.test.js` (shared with LMS-10 API tests, same owner), fresh users via `POST /api/users`. AC1-AC5 and AC7 as listed; AC2 reads `failed_logins` from the DB; AC5 sends `{ name: 'X', password: '12345' }` and asserts the name, hash, sessions and lock are unchanged. AC6 is checked in review.
  - **Risk:** none new. The Edit user form sends `password` only when filled; existing e2e journeys must stay green.

### LMS-8: Bind the manager scope as a SQL parameter in the dashboard and course report
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 1 (confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As a** team **we want** every SQL statement to use bound parameters **so that** the engineering rule in `CLAUDE.md` holds everywhere and nobody copies an unsafe pattern.
- **Acceptance criteria**
  1. Given `server/*.js`, When an automated test reads the source, Then there is no SQL built by concatenating a value: no match for `/'\s*\+\s*Number\(/` and no `manager_id = ' +`. The two known cases (the dashboard manager scope at `server/server.js:256` and the course-report manager scope at `:580`, tech review m3) use `?` with `req.user.id` bound. Interpolating code constants (such as table and column names in `addColumn`) is allowed.
  2. Given a manager with one direct report and one learner who is not their report, both enrolled in the same course, When the manager calls `GET /api/dashboard`, Then the team figures include the report and not the non-report.
  3. Given the same data, When the manager calls `GET /api/reports/courses/:id`, Then `learners` contains the report and not the non-report.
  4. Given an admin or instructor, When they call the same two routes, Then they still see all learners (unchanged behaviour). Existing tests stay green.
- **Notes / out of scope:** Source: Sprint 1 tech review m3. Same fix pattern as m1 in `GET /api/users`. No behaviour change and no UI change. Out of scope: a general SQL linter.
- **Design notes (tech-lead):** estimate 1 confirmed. `server/server.js` only; no behaviour change.
  - `GET /api/dashboard` (`:256`): `const mgr = u.role === 'manager';` then `FROM users u LEFT JOIN enrollments e ON e.user_id = u.id ${mgr ? 'WHERE u.manager_id = ?' : ''} ${mgr ? 'AND' : 'WHERE'} u.role = 'learner' ...` and `.all(...(mgr ? [u.id] : []))`. Only code constants are interpolated (same pattern as `GET /api/users`).
  - `GET /api/reports/courses/:id` (`:580`): `${mgr ? 'AND u.manager_id = ?' : ''}` and `.all(course.id, ...(mgr ? [req.user.id] : []))`.
  - **Tests:** new `test/sql-scope.test.js`. (1) Static: read every `server/*.js` with `fs` and assert no match for `/'\s*\+\s*Number\(/` and `/manager_id = '\s*\+/` (AC1). (2) Create a manager, one report, one non-report via `POST /api/users`, enrol both in one course as admin; manager's `GET /api/dashboard` `team` and `GET /api/reports/courses/:id` `learners` contain the report only (AC2, AC3); admin sees both (AC4).

### LMS-11: Validate due dates when assigning courses
- **Type:** Story · **Priority:** Should · **Estimate:** 2 (confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21; UX note: `docs/design/LMS-11-due-date-validation.md`)
- **As a** manager **I want** an invalid due date rejected when I assign training **so that** reminders and overdue reports never silently miss an assignment.
- **Acceptance criteria**
  1. Given `POST /api/enrollments` with a `due_date` that is not a real calendar date in exactly `YYYY-MM-DD` format, When it is called by an admin, instructor or manager, Then it returns 400 `Due date must be a valid date (YYYY-MM-DD)`. Each of these must be rejected: `2026-13-01`, `2026-02-30`, `2027-02-29`, `2026-1-5`, `2026/12/01`, `01-12-2026`, `2026-12-01T00:00`, ` 2026-12-01` (leading space), `next friday`, the number `20261201`, `true`, an array and an object.
  2. Given a rejected `due_date`, Then **no** enrollment is created or changed for **any** of the `user_ids` in the request, including existing enrollments whose `due_date` would otherwise have been overwritten.
  3. Given a valid date such as `2028-02-29` (leap day) or `2026-12-31`, Then it returns 200 and the enrollment's `due_date` is stored exactly as sent.
  4. Given `due_date` omitted, `null` or `""`, Then it returns 200 and the enrollment has no due date (unchanged behaviour). Re-assigning an existing enrollment with an empty date clears its due date (unchanged behaviour).
  5. Given a valid date **in the past** (stakeholder decision 2026-12-01), Then it returns 200, the learner's `GET /api/notifications` immediately contains an `overdue` item for that course, and the course report shows the learner as overdue.
  6. Given the "Assign learners" form on the course report page, Then the due-date field is a native date input with a programmatically linked label (`getByLabel('Due date (optional)')` finds it), and the form is still usable at 375px in light and dark mode.
  7. Given the API returns 400 for the due date (an e2e test may force this with request interception, because Chromium's date input cannot produce an invalid value), Then the message `Due date must be a valid date (YYYY-MM-DD)` appears inline under the field, the input gets `aria-invalid="true"` and `aria-describedby` pointing at the message, focus moves to the input, no "Assigned" toast is shown, and the learner selection is kept.
- **Notes / out of scope:** Source: LMS-3 design risk 1 (a free-text `due_date` yields no notification). Existing code: `POST /api/enrollments` in `server/server.js` and `#assignForm` in `public/app.js` (it is already a date input, but its label is not linked; see retro action item 8). Validate before the transaction, and reuse the inline-error pattern from the LMS-7 reset page. Out of scope: cleaning invalid dates already stored (QA checks whether any exist in the demo seed and reports it at review), a minimum or maximum year, and editing a due date from the transcript page.
- **Design notes (tech-lead):** estimate 2 confirmed. No schema change (`enrollments.due_date` stays `TEXT`).
  - **API** (`server/server.js`, `POST /api/enrollments`): validate straight after `readJson`, before `getCourse`, the manager check and `tx()` (AC2: nothing written on 400).
    ```js
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    const isIsoDate = (s) => typeof s === 'string' && DATE_RE.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
    // in the route:
    const due = due_date === undefined || due_date === null || due_date === '' ? null : due_date;
    if (due !== null && !isIsoDate(due)) fail(400, 'Due date must be a valid date (YYYY-MM-DD)');
    ... st.run(uid, course_id, req.user.id, due)   // replaces `due_date || null`
    ```
    The round-trip rejects `2026-02-30`, `2027-02-29`, `2026-13-01`; the strict regex rejects padding, separators, time, spaces; `typeof` rejects numbers, booleans (including `false`), arrays and objects. Past dates are accepted (stakeholder decision 2); the notifications SQL already flags them overdue (AC5).
  - **UI** (`public/app.js`, `#assignForm`, per `docs/design/LMS-11-due-date-validation.md`): `id`/`for` pairs `assignUsers`, `assignDue`; `<div class="field-error" id="assignDueErr">`. Wrap the submit in `try/catch`: on `err.status === 400 && err.message === 'Due date must be a valid date (YYYY-MM-DD)'` set the inline error (`aria-invalid`, `aria-describedby`, focus), no toast, no `router()` (selection kept). Other errors: `toast(err.message)`. Lift the reset page's `setErr` into a shared top-level helper `setFieldError(input, errId, msg)` and reuse it for LMS-10.
  - **Tests:** API: new `test/enrollments.test.js` (every AC1 value, each with an existing enrollment whose due date must stay unchanged; AC3-AC5 incl. `GET /api/notifications` overdue item). E2E: `test/e2e/validation.e2e.cjs` (AC6, AC7 with `page.route` forcing a 400; 375px; `timezoneId: 'America/Los_Angeles'` per retro item 8).
  - **Risk:** existing rows with garbage dates stay (out of scope); QA reports the demo-seed count with `SELECT COUNT(*) FROM enrollments WHERE due_date IS NOT NULL AND due_date <> '' AND date(due_date) IS NOT due_date`.

### LMS-10: Validate email format on registration and user create/edit
- **Type:** Story · **Priority:** Should · **Estimate:** 3 (raised from the PO guess of 2 by tech lead: two forms, a shared client helper, a trim migration and e2e) · **Status:** Accepted (Sprint 2 review, 2026-12-21; UX note: `docs/design/LMS-10-email-validation.md`)
- **As an** admin **I want** invalid email addresses rejected **so that** every account can sign in, and reset hints and future email delivery work.
- **Acceptance criteria**
  *Rule: after trimming, an email is valid if it is at most 254 characters long and matches `^[^\s@]+@[^\s@]+\.[^\s@]+$` (exactly one `@`, a non-empty local part, and a domain with at least one dot and no spaces).*
  1. Given `POST /api/auth/register` or `POST /api/users` (admin) with an invalid email, Then it returns 400 `Enter a valid email address` and no user is created. Each of these must be rejected: `ana`, `@lms.local`, `ana@`, `ana@lms`, `ana @lms.local`, `ana@lms .local`, `a@b@lms.local`, a 255-character address, the number `5`, and an array. A missing or empty email keeps today's "required" message.
  2. Given a valid email with upper-case letters and/or surrounding spaces (e.g. `"  Ana.Silva+x@LMS.Local "`), Then the user is created with the email stored as `ana.silva+x@lms.local`, and the response and `GET /api/users` show that value.
  3. Given an account whose email is stored in lower case, When `POST /api/auth/login` is called with any letter case and surrounding spaces (e.g. ` LEARNER@LMS.LOCAL `), Then login succeeds. Lockout (LMS-7) counts these attempts against the same account.
  4. Given a live database that already holds a mixed-case email (a test may insert one straight into the DB), Then that user can still log in with any letter case, and registering or creating the same address in another case returns 409 (`Email already registered` / `Email already exists`). The tech lead decides the mechanism (a case-insensitive comparison or an idempotent migration in `server/db.js`) and records it in the design note.
  5. Given registering or creating an email that differs from an existing one only in case or spaces, Then it returns 409 and no user is created.
  6. Given the register form or the admin "Add user" form with an invalid email, When the user submits, Then no API call is made, the message `Enter a valid email address` appears inline under the email field, the field gets `aria-invalid="true"` and `aria-describedby` pointing at the message, and focus moves to the field. The form uses `novalidate`, so the browser's own bubble does not replace the inline message. A 400 from the API is shown the same way.
  7. Given both forms with the error showing, Then they work at 375px in light and dark mode, and the email field can be found with `getByLabel('Email')`.
- **Notes / out of scope:** Source: Sprint 1 tech review m8 (`emailHint` assumes `@`). The seeded accounts are already valid and lower case. Existing code: `POST /api/auth/register`, `POST /api/users` and `POST /api/auth/login` in `server/server.js`; `renderLogin` and the People user form in `public/app.js`. The inline-error pattern comes from the LMS-7 reset page. **`PUT /api/users/:id` is out of scope:** it cannot change an email today, and the Edit form shows the email as disabled, so there is nothing to validate. Also out of scope: changing an email after creation, checking that the mailbox exists, and internationalised (IDN) domains.
- **Design notes (tech-lead):** estimate **raised to 3** (two forms, shared client helper, a data migration and an e2e file, on top of the API rule).
  - **Mechanism decision (AC4):** `users.email` is already `TEXT NOT NULL UNIQUE COLLATE NOCASE` (since the first commit), so every `WHERE email = ?` is already case-insensitive (ASCII) and the UNIQUE index already makes case-only duplicates **impossible** in any existing DB. So: **no lower-casing migration** (mixed-case legacy rows keep working through NOCASE, AC4) and normalise only on write. The one gap is surrounding spaces (the API never trimmed), so add one idempotent, collision-safe migration in `server/db.js`:
    ```sql
    UPDATE users SET email = trim(email)
    WHERE email <> trim(email)
      AND NOT EXISTS (SELECT 1 FROM users o WHERE o.id <> users.id AND o.email = trim(users.email));
    ```
    Rows that would collide are left untouched (no UNIQUE error at startup); log their count with `console.warn` (count only, no addresses). Re-running is a no-op.
  - **API** (`server/server.js`): one helper next to the auth routes:
    ```js
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const INVALID_EMAIL = 'Enter a valid email address';
    /** Trimmed, ASCII-lower-cased address, or fail(400). Call after the "required" check. */
    function normEmail(v) {
      if (typeof v !== 'string') fail(400, INVALID_EMAIL);           // 5, [], {}
      const e = v.trim().replace(/[A-Z]+/g, s => s.toLowerCase());  // ASCII only = same folding as NOCASE
      if (e.length > 254 || !EMAIL_RE.test(e)) fail(400, INVALID_EMAIL);
      return e;
    }
    ```
    - `POST /api/auth/register` and `POST /api/users`: keep the existing "required" check but treat a string that trims to `''` as missing (today's messages unchanged), then `const email = normEmail(b.email)`; use `email` in the duplicate check (`SELECT 1 FROM users WHERE email = ?`, 409 unchanged texts) and the `INSERT`. Also catch a UNIQUE constraint error on the insert as 409, so a race returns 409, not 500.
    - `POST /api/auth/login`: look up with `typeof email === 'string' ? email.trim() : ''` (NOCASE handles case). No format check on login (a legacy address must still sign in). Lockout counts against the same row (AC3).
    - `emailHint` (m8): guard `at < 1` (return `'•••'`) for legacy rows without `@`.
  - **Error contract:** 400 `Enter a valid email address`; 400 required messages unchanged; 409 `Email already registered` / `Email already exists`.
  - **UI** (`public/app.js`, per `docs/design/LMS-10-email-validation.md`): `novalidate` on the register form and `#uf`; same regex + 254 limit client-side on the trimmed value; `#authEmailErr` / `#ufEmailErr` through `setFieldError` (see LMS-11); a 400 with `INVALID_EMAIL` is shown the same way. Login form unchanged. All output through `esc()`.
  - **Tests:** API in `test/users.test.js`: every AC1 value, AC2 stored value in response and `GET /api/users`, AC3 login with ` LEARNER@LMS.LOCAL ` plus a lockout count across cases, AC4 by inserting `Mixed@Case.Test` straight into the DB, AC5 duplicates by case and spaces, and the migration (insert `' pad@x.test'`, re-run `db.js` in a child process on the same `LMS_DB`, as the LMS-7 idempotency test in `test/auth.test.js` does, assert trimmed; a colliding pair is left alone and startup does not throw). E2E in `test/e2e/validation.e2e.cjs` (AC6, AC7 at 375px light/dark).
  - **Risk:** non-ASCII local parts fold differently in JS and SQLite, so normalisation is ASCII-only on purpose (IDN is out of scope).

### LMS-15: Move GitHub Actions to Node 24-compatible versions
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 1 (confirmed by tech lead) · **Status:** Accepted with conditions (Sprint 2 review, 2026-12-21): AC1, AC2 and AC4 proven now; AC3 needs the sprint PR's CI run. Points burn when the condition is met.
- **As an** admin **I want** the CI workflow to use action versions that run on a supported runtime **so that** CI does not break when GitHub removes the deprecated Node 20 action runtime.
- **Acceptance criteria**
  1. Given `.github/workflows/ci.yml`, Then every `uses:` action (today `actions/checkout`, `actions/setup-node` and `actions/upload-artifact`, plus `actions/cache` if LMS-14 adds it) is pinned to a major version whose `action.yml` declares `runs.using: node24`. Devops records each action's minimum major, and the source checked, in the design note.
  2. Given that list, When `npm test` runs, Then an automated test reads `ci.yml` and fails if any `uses:` line names a listed action below its minimum major, or names an action that is not on the list.
  3. Given the sprint PR (branch `sprint-2`), When CI runs on it, Then all 4 jobs (`npm test` on 22.x and lts/*, `e2e`, `docker compose`) succeed, and the run's annotations contain no "Node.js 20 actions are deprecated" warning. The run URL is recorded in `CHANGELOG.md`.
  4. Given the `test` matrix, Then it still tests the app on Node `22.x` and `lts/*`, and the `e2e` job still uses Node `22.x`. This story changes the runtime of the actions only, not the Node version the app is tested on.
- **Notes / out of scope:** Source: the deprecation warning on the LMS-1 runs (2026-12-01). AC3 uses the PR run, not a `main` run, because delivery is one PR per sprint; the first run on `main` after the merge is recorded as well when it happens. Overlaps with LMS-12: Dependabot `github-actions` updates keep the actions current after this one-off bump. Edit order on `ci.yml`: LMS-15, then LMS-14, then LMS-12. Out of scope: pinning actions to commit SHAs (possible later hardening).
- **Design notes (tech-lead):** estimate 1 confirmed. `.github/workflows/ci.yml` + a guard test.
  - **Versions (verified 2026-12-01** by fetching `action.yml` at each major tag from `raw.githubusercontent.com/actions/<name>/<tag>/action.yml` and reading `runs.using`; `api.github.com` returned 403 through the sandbox proxy, so release lists were not used):
    | Action | v4 | v5 | v6 | v7 | Minimum (node24) | Pin |
    |---|---|---|---|---|---|---|
    | `actions/checkout` | node20 | node24 | node24 | node24 | v5 | **`@v6`** |
    | `actions/setup-node` | node20 | node24 | node24 | node24 | v5 | **`@v6`** |
    | `actions/upload-artifact` | node20 | node20 | node24 | node24 | **v6** | **`@v6`** |
    | `actions/cache` (LMS-14) | node20 | node24 | node24 | (none) | v5 | **`@v5`** |
    Pin one major behind the newest (v7 of checkout/setup-node/upload-artifact and v6 of cache are fresh ESM rewrites; the v7 checkout adds a fork-PR guard only relevant to `pull_request_target`, which we do not use). Dependabot (LMS-12) proposes the newer majors as normal PRs. setup-node v5+ auto-caches only when `package.json` has `packageManager`/`devEngines.packageManager`, which we do not set, so no behaviour change.
  - Matrix untouched: `test` stays `22.x` + `lts/*`, `e2e` stays `22.x` (AC4).
  - **Test (AC2):** new `test/ci-config.test.js` (devops-owned; LMS-12 extends it). Parse every `uses:` line with a regex `/uses:\s*([\w.-]+\/[\w.-]+)@v(\d+)/`; a table `{ 'actions/checkout': 5, 'actions/setup-node': 5, 'actions/upload-artifact': 6, 'actions/cache': 5 }`; fail on an unknown action or a lower major. Red-path evidence (retro item 2): temporarily set one `@v4`, show the failing test output, revert.
  - **AC3** needs the sprint PR run (no "Node.js 20 actions are deprecated" annotation); URL into `CHANGELOG.md`.

### LMS-14: Make the Playwright browser install step in CI reliable
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 2 (confirmed by tech lead) · **Status:** Accepted with conditions (Sprint 2 review, 2026-12-21): AC1 to AC4 proven now; AC5 (red path) and AC6 (two green PR runs, cache hit) need CI. Points burn when the conditions are met.
- **As a** team **we want** the CI `e2e` job to fail only when a test fails, not when the browser download or apt install fails **so that** a red build always means a real regression, and nobody learns to ignore red builds.
- **Acceptance criteria**
  1. Given the `e2e` job, When the browser install command fails, Then it is attempted **3 times in total** (2 retries), with a wait of at least 10 seconds between attempts, and each attempt is logged as `attempt N/3`. A later attempt that succeeds lets the job carry on.
  2. Given the Chromium binaries for the pinned Playwright version are already cached, When the `e2e` job runs, Then `actions/cache` restores the browser directory (`~/.cache/ms-playwright`). The cache key is built from `runner.os` and the exact Playwright version (from `package.json`, or the lockfile hash once LMS-12 lands). The log shows a cache hit, the browser download is skipped, and only the OS packages are installed (`npx playwright install-deps chromium`, also retried as in AC1).
  3. Given the Playwright version changes, Then the cache key changes and the browsers are downloaded fresh (checked in review from the key expression).
  4. Given the install fails on all 3 attempts, Then the job fails at a step whose name contains "Install Playwright browsers", no e2e tests run, and the "Upload e2e output on failure" step finishes without an error even though the output files are missing.
  5. **Red-path evidence (retro action item 2):** on a throwaway branch where the install command is forced to fail (for example an invalid browser name), one CI run shows the 3 logged attempts, the job failing at the named step from AC4, and the upload step passing. The run URL is recorded in `CHANGELOG.md`, and the stakeholder deletes the branch afterwards.
  6. **Green-path evidence:** two consecutive CI runs on the sprint PR (branch `sprint-2`) with the same Playwright version both have a green `e2e` job, and the second run shows the cache hit from AC2. Both run URLs are recorded in `CHANGELOG.md`.
- **Notes / out of scope:** Source: LMS-1 red-path run [46660815256](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256), where `e2e` failed at the install step before any test ran. **Stakeholder decision (2026-12-01):** the root cause cannot be read from the logs without auth, so this mitigation is accepted without a root-cause analysis. If a later run shows a real, repeatable defect, raise a Bug. Uses no third-party retry action: a shell loop is enough and keeps the action list small (LMS-15 AC2). Edit order on `ci.yml`: after LMS-15, before LMS-12. Out of scope: a prebuilt Playwright container image, and retrying failed **tests** (`retries` hides real flakiness).
- **Design notes (tech-lead):** estimate 2 confirmed. `.github/workflows/ci.yml` `e2e` job only (after LMS-15).
  - Steps after `npm install` (LMS-12 later swaps in `npm ci`):
    1. `id: pw` step: `echo "version=$(node -p "require('./package.json').devDependencies.playwright")" >> "$GITHUB_OUTPUT"`.
    2. `actions/cache@v5`, `id: pw-cache`, `path: ~/.cache/ms-playwright`, `key: ${{ runner.os }}-playwright-${{ steps.pw.outputs.version }}` (version-based, so AC3 holds and unrelated lockfile changes do not bust the cache; keep this key after LMS-12).
    3. `name: Install Playwright browsers (Chromium + OS deps)`, `if: steps.pw-cache.outputs.cache-hit != 'true'` → `retry npx playwright install --with-deps chromium`.
    4. `name: Install Playwright browsers (OS deps only, cache hit)`, `if: steps.pw-cache.outputs.cache-hit == 'true'` → `retry npx playwright install-deps chromium`.
    Shell retry (no third-party action), inline in both steps:
    ```bash
    retry() { for i in 1 2 3; do echo "attempt $i/3: $*"; if "$@"; then return 0; fi; if [ "$i" -lt 3 ]; then sleep 15; fi; done; echo "::error::failed after 3 attempts: $*"; return 1; }
    ```
    `if "$@"` keeps `-e` from aborting on the first failure; the step fails on the final `return 1` (AC4).
  - The upload step keeps `if: failure()` + `if-no-files-found: ignore` (AC4).
  - **Evidence:** red path on a throwaway branch with `chromium-nope` as the browser name (AC5); two green PR runs, the second with "Cache restored from key" (AC6). URLs into `CHANGELOG.md`. Reading the YAML is not evidence (retro item 2).
  - **Risk:** `install-deps` uses `sudo apt-get`; fine on `ubuntu-latest`. The cache holds only browsers, never `node_modules`.

### LMS-12: Automated dependency updates (Dependabot) and a committed lockfile
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 2 (raised from the PO guess of 1 by tech lead: lockfile, Dependabot config, CI switch, a five-file guard test and an ADR-0001 amendment) · **Status:** Accepted with conditions (Sprint 2 review, 2026-12-21): AC1 to AC5 and AC7 proven now; AC6 needs the sprint PR's CI run. Points burn when the condition is met.
- **As an** admin **I want** the base image, the test tooling and the CI actions kept up to date automatically **so that** security fixes reach us without anyone remembering to check.
- **Acceptance criteria**
  1. Given `.github/dependabot.yml` (version 2), Then it has three `updates` entries, each with `directory: "/"` and `schedule.interval: weekly`: `docker` (the `node:22.23.5-alpine3.24` base image in `Dockerfile`), `npm` (the `playwright` devDependency) and `github-actions` (the actions in `ci.yml`).
  2. Given the `docker` entry, Then semver-major updates of the `node` image are ignored, so Dependabot keeps the image on the Node 22 line. Moving the app to a new Node major is a product decision, not an automatic bump.
  3. Given `package-lock.json` is committed, Then `package.json` has no `dependencies` (the key is absent or `{}`), `playwright` is its only devDependency, pinned exactly, and the lockfile's root package (`packages[""]`) matches: no `dependencies`, and `devDependencies` is exactly `{ "playwright": "<same pin>" }`.
  4. Given the CI `e2e` job, Then it installs with `npm ci` instead of `npm install`, and the `test` and `docker` jobs still install nothing. The `Dockerfile` still does not run `npm install` or `npm ci`, and does not copy `package-lock.json` into a step that installs anything.
  5. Given AC1 to AC4, When `npm test` runs, Then an automated test checks them by reading `.github/dependabot.yml`, `package.json`, `package-lock.json`, `.github/workflows/ci.yml` and `Dockerfile` (plain text and JSON parsing, no new dependency).
  6. Given the sprint PR (branch `sprint-2`), When CI runs on it, Then all 4 jobs succeed with `npm ci` in the `e2e` job. The run URL is recorded in `CHANGELOG.md`.
  7. Given `ci.yml`, Then its `pull_request` trigger has no branch, path or actor filter that would skip Dependabot PRs (checked in review), so Dependabot PRs run every CI job like any other PR.
- **Notes / out of scope:** Source: Sprint 1 tech review m9 and ADR-0001 item 7. **Stakeholder constraints (2026-12-01):** the repo is `nareshdevops9447/learning-hub`, the config is a file in the repo, and the lockfile must not break the zero-runtime-dependency rule. Dependabot only reads its config from the default branch, so the first Dependabot PR can appear only after the Sprint 2 PR is merged to `main`. That is **not** an acceptance condition for this sprint: devops records the first Dependabot run or PR in `CHANGELOG.md` when it happens. Edit order on `ci.yml`: last, after LMS-15 and LMS-14. Out of scope: auto-merge, Dependabot security-only mode, grouping rules, and pinning actions to SHAs.
- **Design notes (tech-lead):** estimate **raised to 2** (lockfile + Dependabot config + CI switch + a five-file guard test + ADR-0001 amendment).
  - **Lockfile, verified in the tech-lead scratchpad on 2026-12-01** (Node 22.23.5, npm 10.9.9, registry `registry.npmjs.org` reachable): `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` wrote a `lockfileVersion: 3` file with exactly `""`, `node_modules/playwright` and `node_modules/playwright-core` (both 1.63.0, `resolved` on registry.npmjs.org, sha512 `integrity`), and **created no `node_modules`** and ran no install scripts, so ADR-0001 item 6 (no installs in the sandbox) still holds. `npm ci --dry-run --ignore-scripts` then reported `add playwright 1.63.0` with no sync error. Devops runs the same command in the repo root, checks `packages[""]` has no `dependencies` and `devDependencies == { playwright: "1.63.0" }`, and commits `package-lock.json`. Never run a plain `npm install` here.
  - **CI:** `e2e` job `npm install --no-audit --no-fund` → `npm ci --no-audit --no-fund`; update the stale comment. `test`/`docker` jobs install nothing. The `pull_request:` trigger stays filter-free (AC7). LMS-14 cache key stays version-based.
  - **`.github/dependabot.yml`:** `version: 2`; three entries with `directory: "/"`, `schedule.interval: weekly`: `docker` (with `ignore: [{ dependency-name: "node", update-types: ["version-update:semver-major"] }]`), `npm`, `github-actions`.
  - **Dockerfile:** unchanged (copies only `package.json`; `.dockerignore` unaffected).
  - **Test (AC5):** extend `test/ci-config.test.js`: parse `package.json`/`package-lock.json` with `JSON.parse`; read `dependabot.yml`, `ci.yml` and `Dockerfile` as text (line regexes, no YAML library): three `package-ecosystem` values, three `interval: weekly`, the node semver-major ignore, `npm ci` in `ci.yml` and no `npm install`, no `npm (install|ci)` in `Dockerfile`.
  - **ADR:** tech-lead amends ADR-0001 (items 5 and 7 superseded: lockfile committed, CI uses `npm ci`). No new ADR.

### LMS-13: Spike: can YouTube/Vimeo lessons keep the server-capped anti-skip rule?
- **Type:** Spike · **Priority:** Should · **Estimate:** 2 (timebox, not a size estimate; confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21, on ADR-0004; see the Sprint 2 review)
- **As a** team **we want** to know whether third-party player events can feed the existing server-capped progress heartbeat **so that** LMS-4 can be made Ready, re-scoped, or dropped on evidence rather than guesswork.
- **Acceptance criteria**
  1. Given the timebox (2 points of tech-lead effort; nobody works past it), Then the tech lead commits an ADR at `docs/adr/0004-third-party-video-lessons.md` with status **Proposed**, in the same format as ADR-0001 to ADR-0003.
  2. Given the ADR, Then it answers each of these with a sourced answer (a link to the vendor's docs, or the result of a throwaway prototype), or explicitly says "unknown" and why:
     a. Which events and getters the YouTube IFrame Player API and the Vimeo Player SDK expose for current time, duration, playback rate and play/pause/seek, and how often they can be polled.
     b. Whether the existing heartbeat (`watched_delta` capped at `elapsed * 2.05 + 1`, the 90% completion rule, and resume from `position`) can be fed from those events **without any server change**, and if not, the smallest server change.
     c. Which ways around the anti-skip rule are new compared with uploaded videos (for example the vendor's own speed menu, or seeking in the vendor UI), and whether the server cap still stops them.
     d. What duration the server trusts for a third-party lesson (instructor-entered `duration_sec`, the player's value, or both), and the risk of each.
     e. What must be allowed in the network and any CSP (script and frame origins), privacy-friendly embed options (`youtube-nocookie.com`, Vimeo `dnt`), and which URL forms LMS-4 should accept and reject.
     f. How e2e can test it offline (stubbed player script and iframe through `page.route`, as the Sprint 1 video fixture does), without reaching the vendors from CI.
  3. Given the findings, Then the ADR ends with a **recommendation: Go, Go with reduced scope (saying what is cut), or No-go**, plus a revised LMS-4 estimate in points and the main risks. If the timebox runs out before a question is answered, the recommendation must say so and default to "No-go until a follow-up spike", stating what that spike would answer.
  4. Given the spike, Then no production code changes: `server/`, `public/`, `package.json` and `ci.yml` are untouched by this item. Any prototype stays in the tech lead's scratchpad, or is committed under `docs/adr/` only as a short snippet inside the ADR.
  5. Given the ADR before sprint review, Then the PO updates LMS-4 **in the same sprint**: Go means Given/When/Then criteria and status Ready, ready for Sprint 3 planning; reduced scope means criteria for the kept part, with the cut parts recorded as Won't in LMS-4's notes or as a new item; No-go means LMS-4 is marked Won't, with the reason and the ADR link. Any product trade-off the ADR raises (for example accepting a weaker anti-skip guarantee for YouTube) goes to the stakeholder as an open question, not decided by the team.
- **Notes / out of scope:** Unblocks LMS-4 for Sprint 3. Acceptance for a spike: DoD items 1, 2 and 5 (tests, e2e, UX) do not apply because there is no product code. DoD #3 applies as a peer review of the ADR (the scrum master picks a reviewer other than the author, for example the backend developer). DoD #6 is the ADR itself, plus a one-line `CHANGELOG.md` entry. The PO accepts it when AC1 to AC5 are met, whatever the recommendation is: a well-argued No-go is a successful spike. Out of scope: building LMS-4, other video hosts (Wistia, Loom, and so on), and live streams.
- **Design notes (tech-lead):** timebox 2 confirmed. **Author: tech-lead** (AC1). **Reviewer: backend-developer** (owns the heartbeat cap in `POST /api/lessons/:id/progress` and `recomputeProgress`); frontend-developer is an optional second reader for the player-integration part.
  - Output: `docs/adr/0004-third-party-video-lessons.md` only, status Proposed. Prototype (stubbed `YT.Player` / `Vimeo.Player` fed through `page.route`) stays in the tech-lead scratchpad.
  - **Environment risk:** vendor docs hosts may be blocked by the sandbox proxy, like `api.github.com` today. Any question that cannot be sourced is answered "unknown" with the reason, as AC2 allows, and counts against the recommendation (AC3 default No-go).
  - Can run fully in parallel with all build tasks (touches no shared file).
- **PO update for AC5 (2026-12-01):** ADR-0004 recommends "Go with reduced scope". LMS-4 is now split into LMS-4a (YouTube, 5) and LMS-4b (Vimeo, 3), with criteria for both and the cut parts recorded as Won't in LMS-4's notes. The four product trade-offs are listed under "Questions for stakeholder (Sprint 3 planning)" in the Sprint 2 header and have not been decided by the team. The duration bug the spike found is logged as LMS-16. The heartbeat burst bypass found by the backend peer review (`docs/adr/0004-review-backend.md`) is logged as LMS-20. The ADR's "the server cap holds" claim is true only after LMS-20 is fixed, and the tech lead should correct ADR-0004 (c) and (d) as that review asks. Spike acceptance itself (AC1 to AC5, plus the ADR peer review) is done at the sprint review.

### LMS-20: Rapid heartbeats bypass the anti-skip cap (the 1-second grace is added per request)
- **Type:** Bug · **Priority:** Must · **Severity:** Critical · **Estimate:** 1 (tech lead confirmed, T19) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As an** admin / L&D **I want** video watch credit limited by real elapsed time however often the client reports **so that** a completion and its certificate always mean that the learner really played the video.
- **Bug:** this has existed since Sprint 0 and affects every uploaded video today. `POST /api/lessons/:id/progress` credits `min(watched_delta, elapsed × 2.05 + 1)` **per request**, so the 1 s grace is added again on every beat. Backend reproduction (`docs/adr/0004-review-backend.md`): 538 rapid heartbeats completed a 600 s lesson in **1.27 s** of real time (540.6 s credited, where the cap should allow about 3.6 s). The LMS-13 prototype missed it because it sent only one forged beat.
- **Acceptance criteria**
  1. Given a learner who opened a video lesson with `duration_sec = 600`, When they send 200 heartbeats back to back, each with `watched_delta: 10`, and in total about 2 s after opening, Then the total credited `watched_seconds` is at most `2.05 × (real seconds since opening) + 0.1` (about 4.2 s), and the lesson does not complete.
  2. Given any sequence of heartbeats, Then the total credit since the lesson was opened is never more than 2.05 × the real elapsed time since `GET /api/lessons/:id`, whatever the beat frequency. There is no per-request grace.
  3. Given an honest client sending a heartbeat every 10 s (tests simulate elapsed time by moving `last_report_at` back, as the existing tests do) with `watched_delta` equal to 10 s of playback at 1x, and of 20 s at 2x, Then each beat is credited in full and the lesson completes once 90% of `duration_sec` is credited.
  4. Given two heartbeats for the same learner and lesson sent concurrently (`Promise.all`), Then together they are credited no more than one beat would be for the same elapsed time. There must be no `await` between reading `lesson_progress` and writing it (tech lead confirms in review).
  5. Given a heartbeat that fails (for example 401 or 500), Then `last_report_at` does not move, so the next successful beat can still claim the elapsed time.
  6. Given the existing suites, Then `npm test` and `npm run e2e` stay green, including the Sprint 1 anti-skip journey (seeking to the end does not complete, real playback at `playbackRate = 2` does).
- **Notes / out of scope:** Fix proposed in the backend review: `delta = clamp(watched_delta, 0, elapsed × 2.05)`. At 2x with 10 s beats the honest headroom is about 0.25 s. Rare network jitter can under-credit a beat, which is the safe direction (the client re-adds pending time). Same route as LMS-16, so the two items run one after the other, never in parallel. **Completions already gained through this exploit cannot be identified afterwards:** nothing records the beat rate. Revoking or auditing past completions and certificates is out of scope (recorded 2026-12-01). Out of scope: rate-limiting heartbeats by IP or user, and proving that a human watched (no server can).

### LMS-16: Video completion must use only the staff-set duration (forged `duration` completes or blocks lessons)
- **Type:** Bug · **Priority:** Must · **Severity:** Major · **Estimate:** 3 committed, about 5 actual (tech lead T19 i5: server validation, UI, UX note and e2e; velocity records 3, no re-plan) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As an** admin / L&D **I want** video completion to depend only on a duration that staff control **so that** compliance completions and certificates mean that the learner actually watched the video.
- **As an** instructor **I want** to see and correct a video's duration when I save a lesson **so that** my learners can complete it.
- **Bug:** found by the LMS-13 spike (ADR-0004 c) and widened by the backend review (`docs/adr/0004-review-backend.md`). The progress route uses `max(client duration, lessons.duration_sec, lesson_progress.duration)` and, when `duration_sec = 0`, writes the client value back into `lessons.duration_sec` for everyone. A forged **small** duration (`1`) lets every learner complete the lesson at once. A forged **huge** duration (`1e9`) means nobody can ever complete it. It affects uploaded videos today (the editor saves 0 when `probeDuration` fails) and is a prerequisite for LMS-4a and LMS-4b.
- **Decision for lessons with `duration_sec = 0` (PO, 2026-12-01, agreed with the backend review): fail closed.** Heartbeats are still accepted, so resume and capped watch time are kept, but the lesson cannot complete until staff set a duration. *Rejected:* a fixed floor (any floor is either too short for long videos or impossible for short clips) and a 4xx on every beat (toast spam and lost resume data).
- **Acceptance criteria**
  *Server: trusted duration*
  1. Given a video lesson with `duration_sec = 100`, When a learner sends heartbeats with any client `duration` (`1`, `0.5`, `"5"`, `-1`, `1e9`, or none), Then the `duration` in the response is exactly 100, `lesson_progress.duration` is stored as 100, and the lesson completes when, and only when, credited `watched_seconds` reaches 90.
  2. Given any video lesson, When any heartbeat is sent, Then `lessons.duration_sec` is unchanged. A heartbeat never writes to `lessons`, so a second learner's outcome is never affected (covers both the forged-1 and the forged-1e9 cases).
  3. Given a video lesson with `duration_sec = 0` that a learner has opened, When they send `{ "position": 30, "duration": 1, "watched_delta": 1 }` (the ADR-0004 reproduction), Then the response is 200 with `"completed": false`, `"just_completed": false` and `"duration_required": true`. `last_position` is stored (30), capped watch time is added to `watched_seconds`, and course progress is unchanged. For a lesson with `duration_sec > 0`, `duration_required` is `false` or absent.
  4. Given a learner on a `duration_sec = 0` lesson with at least 54 s credited, When staff set `duration_sec` to 60 and the learner sends one more heartbeat, Then the lesson completes (`"just_completed": true`). With less than 54 s credited, it does not.
  *Server: write validation*
  5. Given staff call `POST /api/modules/:id/lessons` or `PUT /api/lessons/:id`, When the resulting lesson has `type = 'video'` and `duration_sec` is missing, `0`, negative, not an integer (`12.5`, `"60"`, `null`) or above `86400`, Then it returns 400 `Video lessons need a duration (duration_sec > 0)` and nothing is saved. Integers from `1` to `86400` are accepted. This includes a `PUT` that changes only the title of a legacy video lesson with `duration_sec = 0`: staff must set the duration on their next edit.
  6. Given a text lesson (or other non-video type), Then `duration_sec` may be `0` or omitted, and any value sent must be a non-negative integer. Otherwise the request returns 400 with the same message.
  7. Given a learner, Then both lesson routes still return 403 (unchanged).
  *UI*
  8. Given the course editor for a video lesson, Then a visible, required, labelled **Duration** field is shown (`getByLabel` finds it; the UX note sets seconds or mm:ss). When the video URL changes or an upload finishes, it is pre-filled from the video probe. If the probe fails, the field stays empty for the instructor to type a value. The saved `duration_sec` equals the field's value.
  9. Given the API returns 400 `Video lessons need a duration (duration_sec > 0)`, Then the message appears inline under the Duration field (`aria-invalid="true"`, `aria-describedby`, focus on the field), following the LMS-10/LMS-11 pattern, and no success toast is shown.
  10. Given a learner opens a video lesson with `duration_sec = 0`, or a heartbeat returns `duration_required: true`, Then a non-blocking notice reads `This video can't be marked complete until your instructor sets its length.` The video still plays and no error toast is shown.
  11. Given the editor and the learner notice, Then both work at 375px in light and dark mode.
  12. Given the suites, Then `npm test` covers AC1 to AC7, `test/e2e/` covers AC8 to AC11, and the Sprint 1 anti-skip journey stays green. Existing tests and fixtures that create video lessons without a duration are updated to send one.
- **Notes / out of scope:**
  - No schema change and no migration. Seed videos already have non-zero durations. `b.duration` is still accepted in the heartbeat body for compatibility but ignored. Tests use fresh lessons created by staff through the API, and may set `duration_sec` / backdate `last_report_at` in the DB.
  - **Existing data:** values written back by this bug cannot be told apart from staff values. At review QA reports the demo-seed count of video lessons with `duration_sec = 0`, `< 5` or `> 86400`, and the PO decides on any clean-up. **Completions gained through the exploit cannot be identified afterwards** (recorded 2026-12-01). Revoking or recomputing them is out of scope.
  - LMS-4a/4b build on the Duration field from this item (pre-filled from the vendor player instead of the probe).
  - Runs after or before LMS-20, never in parallel (same route). UI work is in `public/app.js`, so it must not run in parallel with LMS-10/LMS-11 UI tasks.
  - Out of scope: a "missing duration" report for staff, back-filling durations, and the transcript `watched_pct` for lessons without a duration.

### LMS-4: YouTube / Vimeo lessons with progress tracking
- **Type:** Story · **Priority:** Should · **Estimate:** 8 in total (revised from 5 by ADR-0004), tracked as LMS-4a (5) + LMS-4b (3) · **Status:** Split on 2026-12-01 into LMS-4a and LMS-4b. No work is tracked on this item; it stays as the parent record.
- **As an** instructor **I want** to use YouTube or Vimeo links as lesson videos **so that** I don't have to upload large files.
- **Original acceptance criteria (superseded by LMS-4a and LMS-4b):**
  1. Given a YouTube URL in a video lesson, When a learner plays it, Then progress, resume and the 90% anti-skip rule work exactly as they do for uploaded videos.
  2. Given an unsupported URL, When the instructor saves, Then they see a clear validation error.
- **Notes / out of scope:**
  - Sprint 3 candidate (stakeholder scope decision, 2026-12-01). The LMS-13 spike (ADR-0004, `docs/adr/0004-third-party-video-lessons.md`) recommends **Go with reduced scope**. Third-party lessons reuse the unchanged, server-capped heartbeat through a client-side player adapter. The server adds URL validation and canonicalisation, and requires a staff-set `duration_sec > 0`. There is no schema change and no new npm dependency.
  - **Prerequisites:** LMS-16 (forged duration bug) and LMS-20 (heartbeat burst bypass), both Sprint 2. Without them, every third-party lesson could be completed almost instantly.
  - **Order condition (ADR-0004):** the YouTube facts come from a secondary source, and the YouTube ToS could not be read. If nobody confirms the official IFrame API reference and Developer Policies on an unblocked network before Sprint 3 planning, LMS-4b (Vimeo) ships first and LMS-4a is held for a follow-up spike (ToS on measuring playback, embed playback rates, referrer requirement, nocookie behaviour). See stakeholder question 2.
  - **Won't (cut from LMS-4 by ADR-0004):** playlists; live streams (YouTube `/live/`, Vimeo `/event/`); YouTube Shorts; start-time (`t=`) parameters, which are dropped; hiding or locking the vendor's controls; client-side playback-speed limits (the server cap is enough); vendor captions and chapters integration; Vimeo showcases, albums, channels and groups; YouTube channels and `@handles`; other hosts (Wistia, Loom and so on); the sandboxed relay iframe for vendor scripts (not prototyped); adding a `Content-Security-Policy` header (none exists today; if one is added later it must allow the vendor origins listed in ADR-0004 e).

### LMS-4a: YouTube video lessons with server-capped progress
- **Type:** Story · **Priority:** Should · **Estimate:** 5 (ADR-0004; the tech lead confirms at Sprint 3 planning) · **Status:** Ready pending stakeholder (Sprint 3 candidate). Blocked on stakeholder questions 1 to 4 and on confirming the official YouTube docs and ToS. Needs a UX spec for the editor duration field and the learner error state before it is fully Ready.
- **As an** instructor **I want** to paste a YouTube link as a video lesson **so that** I don't have to upload large files, while learners still have to really watch it to complete it.
- **Acceptance criteria**
  *Server: URL rule (shared by every video lesson; covers both providers so that LMS-4b only adds the player)*
  1. Given staff create (`POST /api/modules/:id/lessons`) or update (`PUT /api/lessons/:id`) a video lesson with any of these `video_url` values: `https://www.youtube.com/watch?v=dQw4w9WgXcQ`, the same with `m.` or no `www.`, `https://youtu.be/dQw4w9WgXcQ`, `https://www.youtube.com/embed/dQw4w9WgXcQ`, `https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ`, or `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42&si=abc&list=PL1`, Then the request succeeds and the stored `video_url` is exactly `https://www.youtube.com/watch?v=dQw4w9WgXcQ`.
  2. Given the Vimeo forms `https://vimeo.com/76979871`, `https://vimeo.com/76979871/abc123def4` and `https://player.vimeo.com/video/76979871?h=abc123def4`, Then they are accepted and stored as `https://vimeo.com/76979871` or `https://vimeo.com/76979871/abc123def4`.
  3. Given any of these `video_url` values, Then the request returns 400 `Unsupported video URL` and nothing is saved: `http://www.youtube.com/watch?v=dQw4w9WgXcQ`, a playlist (`https://www.youtube.com/playlist?list=PL1`, or a `list=` with no `v=`), a channel or `@handle`, `https://www.youtube.com/live/dQw4w9WgXcQ`, `https://www.youtube.com/shorts/dQw4w9WgXcQ`, a video ID that is not 11 characters of `[A-Za-z0-9_-]`, a URL with a username/password or a port, `https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ`, a Vimeo showcase, album, channel, group or `/event/` URL, and `javascript:alert(1)`.
  4. Given an uploaded file (`/uploads/...`) or an `https:` URL ending in `.mp4` or `.webm`, Then it is accepted unchanged (existing behaviour). Given a `PUT /api/lessons/:id` body that does not include `video_url`, Then a legacy stored URL is not re-validated and the update succeeds.
  5. Given a YouTube or Vimeo `video_url` with `duration_sec` missing, 0, negative or not an integer in 1 to 86400, Then the request returns 400 `Video lessons need a duration (duration_sec > 0)` and nothing is saved (the LMS-16 rule, which applies to every video lesson).
  *Editor*
  6. Given the lesson editor with a YouTube link, When the instructor pastes it, Then the Duration field (built in LMS-16) is pre-filled from the YouTube player's reported duration, the instructor can change it, and the saved `duration_sec` equals the field's value. A 400 `Unsupported video URL` or `Video lessons need a duration (duration_sec > 0)` is shown inline under the matching field (`aria-invalid`, `aria-describedby`, focus on the field), following the LMS-10/LMS-11 inline-error pattern.
  *Learner playback (e2e against a stubbed YouTube player; no request reaches a vendor)*
  7. Given a published YouTube lesson with `duration_sec = 20`, When the learner presses play and the stub plays at 1x past 18 seconds, Then the lesson completes, exactly as for uploaded videos.
  8. Given the same lesson, When the stub seeks to the end and a heartbeat is sent, Then the lesson does not complete. When the stub plays at rate 4, Then server credit stays within the existing cap (about 2.05x wall clock).
  9. Given a learner with a saved `last_position` on a YouTube lesson, When they reopen it, Then the player is asked to seek to that position (`seekTo(last_position, true)`) once it is ready.
  10. Given a YouTube lesson, Then the player iframe is built from the parsed video ID on `https://www.youtube-nocookie.com/embed/<id>` (never from the raw stored URL), playback does not autostart, and the YouTube API script is requested only on a YouTube lesson page. Opening any other page makes no request to a YouTube host.
  11. Given the stub raises a player error (for example the video was removed), Then the learner sees `This video can't be played. Ask your instructor to check the lesson.`, the page has no uncaught errors, and nothing is credited.
  12. Given the lesson page, Then it works at 375px in light and dark mode.
  13. Given `npm test`, Then the server URL parser has unit tests for every value in AC1 to AC4. Given `npm run e2e`, Then AC6 to AC12 run fully offline: the vendor script and iframe hosts are served from stubs in `test/e2e/fixtures/` through `page.route`.
- **Notes / out of scope:** Design: ADR-0004 (to be moved to Accepted by the tech lead). Depends on LMS-16 and LMS-20 (Sprint 2). LMS-16 already delivers the duration rule, the editor Duration field and the learner notice, so the tech lead may lower this estimate at Sprint 3 planning. Includes the shared parts: the provider adapter refactor of the existing `<video>` tracking loop and the server URL parser for both providers. The stubs can drift from the real vendor API, so before release someone runs an optional manual smoke test against real YouTube, outside CI. **If LMS-4b ships first** (order condition in LMS-4), the shared parts move into LMS-4b and the tech lead re-estimates both items. Cut scope: see the Won't list in LMS-4.

### LMS-4b: Vimeo video lessons with server-capped progress
- **Type:** Story · **Priority:** Should · **Estimate:** 3 (ADR-0004; assumes LMS-4a is done first; the tech lead confirms at Sprint 3 planning) · **Status:** Ready pending stakeholder (Sprint 3 candidate). Blocked on stakeholder questions 1 to 4. Needs a UX spec before it is fully Ready (it can reuse the LMS-4a spec).
- **As an** instructor **I want** to paste a Vimeo link, including an unlisted one, as a video lesson **so that** I can use videos the company already hosts on Vimeo.
- **Acceptance criteria**
  1. Given a published Vimeo lesson (`https://vimeo.com/76979871`, `duration_sec = 20`), When the learner presses play and the stubbed Vimeo player plays at 1x past 18 seconds, Then the lesson completes.
  2. Given the same lesson, When the stub fires `seeking`/`seeked` to the end and a heartbeat is sent, Then the lesson does not complete. When the stub reports rate 2 through `playbackratechange`, Then credit stays within the existing server cap.
  3. Given a learner with a saved `last_position`, When they reopen the lesson, Then the player is asked to `setCurrentTime(last_position)` once it is ready.
  4. Given an unlisted lesson stored as `https://vimeo.com/76979871/abc123def4`, Then the player iframe is `https://player.vimeo.com/video/76979871?h=abc123def4&dnt=1`, built from the parsed ID and hash, never from the raw URL, and playback does not autostart.
  5. Given a Vimeo lesson, Then `https://player.vimeo.com/api/player.js` is requested only on a Vimeo lesson page.
  6. Given the stub raises a player error, Then the learner sees `This video can't be played. Ask your instructor to check the lesson.`, with no uncaught page errors and no credit.
  7. Given the lesson editor with a Vimeo link, Then the duration field is pre-filled from the Vimeo player's duration and can be edited, as in LMS-4a AC6.
  8. Given `npm run e2e`, Then AC1 to AC7 run fully offline against a Vimeo stub in `test/e2e/fixtures/`, and the lesson page works at 375px in light and dark mode.
- **Notes / out of scope:** Design: ADR-0004 (finding a, Vimeo facts from the vendor's own SDK README, so no sourcing condition). Depends on LMS-16, and on LMS-4a for the adapter, the URL parser and the editor duration field. If the stakeholder chooses Vimeo first, those shared parts plus the server criteria (LMS-4a AC2 to AC5 for Vimeo) move here and the tech lead re-estimates. Vimeo limits that are accepted: speed changes may be disabled by the video owner or need a PRO account, and `ended` does not fire when loop is on. Cut scope: see the Won't list in LMS-4.

### LMS-17: Enforce the 6-character password minimum when an admin creates a user
- **Type:** Bug · **Priority:** Should · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** New (Sprint 3 candidate, not committed)
- **As an** admin / L&D **I want** the same password minimum on every path that sets a password **so that** no account starts with a password weaker than the one self-registration allows.
- **Acceptance criteria**
  1. Given an admin, When `POST /api/users` is called with a non-empty `password` shorter than 6 characters (e.g. `"12345"`), or with a non-string password (`123456`, `true`, `["abcdef"]`, `{}`), Then it returns 400 `Password must be at least 6 characters` and no user is created.
  2. Given a password of exactly 6 characters, Then the user is created (201) and can log in with it.
  3. Given a missing or empty password, Then today's `Name, email and password are required` message is unchanged.
  4. Given the admin "Add user" form with a password shorter than 6 characters, When the admin submits, Then the message is shown inline under the password field (same pattern as LMS-10), and no user is created.
- **Notes / out of scope:** Source: QA test plans for Sprint 2 (`POST /api/users` accepts passwords shorter than 6 characters). Register, reset and `PUT /api/users/:id` (LMS-9) already enforce the rule. Existing accounts with short passwords are not forced to change (out of scope).

### LMS-18: An admin password change cancels the user's outstanding reset links
- **Type:** Story · **Priority:** Should · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** New (Sprint 3 candidate, not committed)
- **As an** admin **I want** setting a user's password to cancel any reset link I issued earlier **so that** a link sent before an account was compromised (or sent to the wrong person) cannot undo the new password.
- **Acceptance criteria**
  1. Given a user with an unused, unexpired reset link, When an admin sets their password with `PUT /api/users/:id` (`{ "password": "<6+ chars>" }`), Then `POST /api/auth/reset/check` and `POST /api/auth/reset` with that link's token both return 400 `Invalid or expired reset link`, and the admin's new password still works.
  2. Given `PUT /api/users/:id` without a password (or with `""`/`null`), Then an outstanding reset link stays usable.
  3. Given a new reset link issued **after** the admin password change, Then it works normally.
  4. Given the password change, the session revocation, the lock clear (LMS-9) and the link cancellation, Then they all happen in one transaction (checked in tech-lead review).
- **Notes / out of scope:** **PO decision (2026-12-01):** yes, an admin password change cancels outstanding links. It is consistent with LMS-7 AC10 (only the newest credential is valid) and with LMS-9's purpose (lock an attacker out). Source: QA LMS-9 test plan, "ambiguous" note. QA records the current behaviour during Sprint 2 exploratory testing. No UI change.

### LMS-19: Reject passwords that are only spaces
- **Type:** Story · **Priority:** Could · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** New (Sprint 3 candidate, not committed)
- **As an** admin / L&D **I want** whitespace-only passwords rejected **so that** nobody can set a password of six spaces that only looks valid.
- **Acceptance criteria**
  1. Given `POST /api/auth/register`, `POST /api/users`, `PUT /api/users/:id` or `POST /api/auth/reset`, When the password is 6 or more characters but contains only whitespace (e.g. `"      "`, tabs, or a mix), Then it returns 400 with that endpoint's existing short-password message and nothing is saved (for reset, the token stays usable).
  2. Given a password with leading or trailing spaces around other characters (e.g. `" abc def "`), Then it is accepted and stored exactly as sent (passwords are never trimmed), and logging in needs the same spaces.
  3. Given the register form and the reset page, When the password is whitespace only, Then the client shows the same inline error without calling the API.
- **Notes / out of scope:** **PO decision (2026-12-01):** reject whitespace-only passwords, but never trim passwords. Source: QA LMS-9 test plan, "ambiguous" note (register and reset behave the same today, so this is a consistency improvement, not a defect). Out of scope: password strength rules or blocklists (unchanged from LMS-7).

### LMS-21: Toasts stay visible and announced while a modal dialog is open
- **Type:** Bug · **Severity:** Minor · **Priority:** Could · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source UX review m8)
- **As a** learner or staff member who uses a screen reader **I want** a message that appears while a dialog is open to be seen and announced **so that** I never miss a "Copied" or error message.
- **Acceptance criteria**
  1. Given a modal dialog (for example the admin reset-link dialog) is open, When `toast('...')` is called, Then the toast text is visible above the dialog backdrop (`elementFromPoint` at the toast returns the toast, not the dialog) and sits inside the live region.
  2. Given the dialog closes (Escape, Close button or backdrop click), Then the toast region is back under `<body>` and later toasts still show and are announced. Given two dialogs are opened and closed in a row, Then there is still exactly one `#toasts` region.
  3. Given any page with no dialog open, Then toasts look and behave exactly as today. `npm run e2e` covers AC1 and AC2 at 375px in light and dark mode.
- **Notes / out of scope:** Source: `docs/design/sprint-2-ux-review.md` m8; the fix is described there (move `#toasts` into the dialog on `showModal()` and back on `close`). No current flow toasts while the dialog is open, so this is low impact. Out of scope: replacing the dialog.

### LMS-22: Show which video lessons have no length in the course builder
- **Type:** Story · **Priority:** Should · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source UX review m9, and the consequence of the LMS-16 decision below)
- **As an** instructor **I want** to see at a glance which video lessons are missing a length **so that** I can fix them before learners find they cannot complete the course.
- **Acceptance criteria**
  1. Given a course with a video lesson whose `duration_sec` is 0 and one with `duration_sec = 270`, When staff open the course builder, Then the first shows a text badge `No length set` and the second shows `Video · 4:30` with no badge. Text and PDF lessons never show the badge.
  2. Given staff set the length and save, Then the badge is gone without a page reload.
  3. Given the badge, Then it is plain text (not colour alone), has sufficient contrast in light and dark mode, and does not cause sideways scroll at 375px. A learner never sees it in the builder (the builder is staff-only, unchanged).
  4. Given `npm run e2e`, Then AC1 to AC3 are covered with a lesson set to `duration_sec = 0` in the temp DB.
- **Notes / out of scope:** Because LMS-16 fails closed (a lesson with no length cannot be completed), this badge is how staff find the blockers. Out of scope: a report of all courses with missing lengths and back-filling lengths automatically.

### LMS-23: Plainer due-date error message
- **Type:** Story · **Priority:** Could · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source UX review m5)
- **As a** manager **I want** a due-date error that matches the date format I see **so that** I know how to fix it.
- **Acceptance criteria**
  1. Given `POST /api/enrollments` with an invalid `due_date`, Then it returns 400 `Enter a valid due date, or leave it empty.` (all LMS-11 AC1 values still rejected, nothing written).
  2. Given the Assign form, When the API returns that 400, Then the inline error, `aria-invalid`, `aria-describedby`, focus and kept selection behave as in LMS-11 AC7 with the new text.
  3. Given the existing LMS-11 tests and e2e, Then they are updated to the new message and stay green. The README error list names the new text.
- **Notes / out of scope:** Source: UX review m5 (accepted for Sprint 2). Changes a message, so the API contract changes: this is a stakeholder-visible wording change, flagged in the Sprint 3 plan.

### LMS-24: Turn the Add-user double-click check into an assertion
- **Type:** Tech debt · **Priority:** Could · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source BUG-2 follow-up)
- **As a** team **we want** the Add-user double-click e2e test to fail when two requests are sent **so that** the BUG-2 fix cannot regress unnoticed.
- **Acceptance criteria**
  1. Given `test/e2e/validation.e2e.cjs` "LMS-10 robustness: double-clicking Save on Add user ...", Then it asserts `sent.length === 1` (today it only writes a `t.diagnostic` line).
  2. Given a scratch copy where the `#ufSave` busy guard in `public/app.js` is removed, Then the test fails (red-path evidence recorded in the QA log), and with the real code it passes.
- **Notes / out of scope:** Test-only change, no product code. Owner: qa-engineer.

### LMS-25: Validate the role on user create and edit
- **Type:** Bug · **Severity:** Minor · **Priority:** Should · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source tech review i5)
- **As an** admin **I want** an invalid role rejected with a clear message **so that** a typo or a crafted request never ends in a server error or a half-saved user.
- **Acceptance criteria**
  1. Given `POST /api/users` or `PUT /api/users/:id` by an admin with a `role` that is not `learner`, `instructor`, `manager` or `admin` (for example `"root"`, `"Admin"`, `5`, `null`, `[]`), Then it returns 400 `Role must be learner, instructor, manager or admin` and nothing is saved (for `PUT`, no other field in the body is saved either).
  2. Given a valid role, or `PUT` with `role` omitted, Then behaviour is unchanged. Given a non-admin, Then 403 is unchanged.
  3. Given `npm test` covers AC1 and AC2, and no existing test breaks.
- **Notes / out of scope:** Source: tech-lead Sprint 2 review i5. Check the current response first (the DB `CHECK` probably gives a 500 today, as the lesson `type` did, T19 n3). Out of scope: changing roles of the last admin (a lock-out guard is a separate story if wanted).

### LMS-6: Question bank and randomised quizzes
- **Type:** Story · **Priority:** Could · **Estimate:** 5 (PO guess; the tech lead confirms at Sprint 3 planning) · **Status:** Ready (criteria written 2026-12-21; needs a UX note for the quiz editor field and the learner start screen)
- **As an** instructor **I want** each attempt to draw N random questions from a larger pool **so that** retakes test understanding rather than memory.
- **Acceptance criteria**
  1. Given a quiz with 10 questions, When staff set "Questions per attempt" to 5 through `PUT /api/quizzes/:id` (`draw_count`), Then it returns 200 and `GET /api/quizzes/:id` for staff shows `draw_count: 5`. `draw_count` of 0 (the default for every existing quiz) means "use all questions", which is today's behaviour.
  2. Given `draw_count` below 0, not an integer, or above the number of questions the quiz has at that moment, When staff save it, Then it returns 400 `Questions per attempt must be between 1 and <number of questions>` (or 0 for all) and nothing is saved. Given a quiz later loses questions so that `draw_count` is above the pool size, Then an attempt draws all questions, with no error.
  3. Given a quiz with `draw_count = 5` and 10 questions, When a learner calls `POST /api/quizzes/:id/start`, Then the response contains exactly 5 distinct questions from the pool, in a random order when `shuffle = 1`, and the correct answers are never in the response (unchanged rule).
  4. Given an attempt that has started, Then the drawn question ids are stored with that attempt. When the learner submits, only those 5 questions are graded and `max_points` is the sum of the points of those 5. An answer for a question that was not drawn is ignored and never credited. Resubmitting a finished attempt is refused as today.
  5. Given a learner's second attempt on the same quiz, Then the draw is made again independently. A test with 20 attempts on a 10-question pool and `draw_count = 5` sees at least 2 different question sets (the draw is not fixed per learner).
  6. Given `draw_count = 0`, Then `POST /api/quizzes/:id/start` returns every question and grading is unchanged, and the existing quiz tests and the Sprint 1 quiz e2e journey stay green.
  7. Given a learner who has an unfinished attempt and reloads the page, Then the same drawn questions are returned (the attempt keeps its draw), and the attempt count and `max_attempts` rule are unchanged.
  8. Given the quiz editor, Then a labelled number field "Questions per attempt" (`getByLabel`) shows `All (n)` or the number, with a hint "Each attempt draws this many questions at random. Leave 0 to ask all <n>." A 400 is shown inline under the field (`aria-invalid`, `aria-describedby`, focus), following the LMS-10 pattern. It works at 375px in light and dark mode.
  9. Given the learner quiz start and result screens, Then the learner sees "Question 1 of 5" style counts for the drawn set, and the review after submit shows only the drawn questions.
  10. Given a non-staff user, Then `PUT /api/quizzes/:id` with `draw_count` returns 403 (unchanged). `npm test` covers AC1 to AC7 and `test/e2e/` covers AC8 and AC9.
- **Notes / out of scope:** Builds on the existing `quizzes` and `questions` tables: `quizzes.shuffle`, `max_attempts`, `pass_mark` and `quiz_attempts.answers` already exist. The "pool" is simply the quiz's own questions, so there is no separate bank entity. Schema (tech lead decides): idempotent `addColumn('quizzes', 'draw_count', ...)` and a column on `quiz_attempts` for the drawn question ids. Existing finished attempts have no stored draw and are graded as before (all questions). Out of scope: a shared bank across quizzes, tags or difficulty weighting, drawing per topic, and "no repeat of questions from the previous attempt".

### LMS-5: Learning paths
- **Type:** Story · **Priority:** Could · **Estimate:** 8 in total, tracked as LMS-5a (5) + LMS-5b (3) · **Status:** Split on 2026-12-21 into LMS-5a and LMS-5b (it was at the 8-point Definition of Ready limit). No work is tracked on this item; it stays as the parent record.
- **As an** admin **I want** to group courses into an ordered learning path (e.g. "New hire onboarding") and assign it to people **so that** whole programmes are tracked as one.
- **Original acceptance criteria (superseded by LMS-5a and LMS-5b):**
  1. Given a path with 3 courses, When it is assigned, Then the user is enrolled in all 3, and the path progress is the average of the course progress.
  2. Given a path is complete, Then a path certificate is issued.
- **Notes / out of scope:** Sprint 3 candidate (stakeholder scope decision, 2026-12-01).

### LMS-5a: Learning paths: build a path, assign it and track its progress
- **Type:** Story · **Priority:** Could · **Estimate:** 5 (PO guess; the tech lead confirms at Sprint 3 planning, and writes an ADR for the schema) · **Status:** Ready (criteria written 2026-12-21; needs a UX spec for the Paths screens)
- **As an** admin / L&D **I want** to group published courses into an ordered learning path and assign the path to people **so that** a whole programme such as "New hire onboarding" is assigned and tracked as one.
- **As a** learner **I want** to see my path and how far through it I am **so that** I know what to take next.
- **Acceptance criteria**
  1. Given an admin or instructor, When they call `POST /api/paths` with `{ "title": "New hire onboarding", "course_ids": [3, 1, 2] }`, Then it returns 201 with the path and its courses in that order. A missing or blank title, an empty `course_ids`, a duplicate id, an unknown or unpublished course, or a non-integer id returns 400 with a specific message and nothing is saved. A learner or manager gets 403.
  2. Given a path, When staff call `PUT /api/paths/:id` with a new title or `course_ids`, Then the title and the order are updated, and learners already assigned keep their existing enrolments (removing a course from a path never deletes an enrolment). `DELETE /api/paths/:id` removes the path and its assignments but never enrolments. Unknown id returns 404.
  3. Given a path with 3 courses and `user_ids: [4, 5]`, When staff call `POST /api/paths/:id/assign` with an optional `due_date`, Then each user is enrolled in all 3 courses (reusing the `POST /api/enrollments` rules: a manager may only assign to their own team; the due date follows the LMS-11 validation, past dates allowed) in one transaction, and each user's assignment is recorded. A course the user is already enrolled in keeps its progress, and its due date is updated as `POST /api/enrollments` does today. A rejected request writes nothing for any user.
  4. Given an assigned path, When a learner calls `GET /api/paths`, Then they see only their own paths, each with `progress` (the average of the progress of its courses, rounded to a whole percent, 0 to 100) and its courses in order with their own progress. Given a manager, Then they see their direct reports' paths in the report; staff see all paths.
  5. Given a path whose courses are 100%, 50% and 0%, Then `progress` is 50. Given one course in the path is later unpublished, Then it is left out of the average and the list, and the path stays assignable.
  6. Given the same user is assigned the same path twice, Then it is idempotent: no duplicate assignment, and no error.
  7. Given the Paths page (admin and instructor), Then staff can create, reorder (up and down buttons, not drag only), edit, delete and assign a path, with labelled fields, inline errors (`aria-invalid`, `aria-describedby`, focus) and no sideways scroll at 375px in light and dark mode. Given a learner, Then "My paths" lists each path with a progress bar and links to its courses.
  8. Given `npm test` covers AC1 to AC6 (including 403 for each non-staff role and the manager team rule) and `npm run e2e` covers AC7, and the existing suites stay green.
- **Notes / out of scope:** Builds on `enrollments` (`UNIQUE (user_id, course_id)`), `POST /api/enrollments` (the due-date and team rules must be reused, not copied) and the existing course progress. Schema (tech lead decides): tables `paths`, `path_courses` (position) and `path_assignments`, in idempotent migrations. Out of scope: prerequisites or locking order (courses can be taken in any order), self-enrolment in a path, a path due date that differs per course, notifications for paths (the course-level LMS-3 reminders already fire for each enrolment), and a path certificate (LMS-5b).

### LMS-5b: Learning paths: path certificate
- **Type:** Story · **Priority:** Could · **Estimate:** 3 (PO guess; the tech lead confirms) · **Status:** Ready after LMS-5a (criteria written 2026-12-21)
- **As a** learner **I want** a certificate when I complete a whole learning path **so that** I can show that I finished the programme.
- **Acceptance criteria**
  1. Given a learner assigned a path of 3 courses who has completed 2, When they complete the third (progress reaches 100%), Then exactly one path certificate is issued for that user and path, with a unique code and an issue date, in the same transaction as the course completion.
  2. Given a path certificate already exists, When any course is re-completed or the path is assigned again, Then no second certificate is created.
  3. Given a learner, When they call `GET /api/certificates`, Then their course certificates and path certificates are both listed, with a `kind` of `course` or `path` (existing fields unchanged), and they see only their own.
  4. Given `GET /api/certificates/verify/:code` (no auth), When the code belongs to a path certificate, Then it returns the learner name, the path title, the courses it covered and the issue date. An unknown code returns 404 as today. Course certificate verification is unchanged.
  5. Given a path with a course that is later unpublished or removed from the path after the learner finished the others, Then the certificate is issued when all courses that are still in the path and published are complete. A path with no remaining published courses never issues a certificate.
  6. Given the learner's certificates page and the public verify page, Then a path certificate shows the path title and the list of courses, and works at 375px in light and dark mode, with all output escaped through `esc()`.
  7. Given `npm test` and `npm run e2e` cover AC1 to AC6, and the existing course certificate journey stays green.
- **Notes / out of scope:** Depends on LMS-5a. Builds on `certificates` (`UNIQUE (user_id, course_id)`, so path certificates need their own table) and the existing certificate verify route. Out of scope: revoking a path certificate, PDF download, and certificate templates.
