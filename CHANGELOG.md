# Changelog

All notable changes to Learning Hub LMS are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] - 2026-12-22 (Sprint 3)

Sprint 3 (features and account security) on branch `sprint-3`. Test counts at the snapshot: `npm test` 315 and `npm run e2e` 131 passing (0 failed, 0 todo).
Product Owner acceptance (2026-12-22): **all Sprint 3 stories are accepted:** LMS-18, LMS-17, LMS-25, LMS-19, LMS-22, LMS-6, LMS-5a and LMS-5b, plus LMS-42 (brought forward). **BUG-6 is closed.**

### Added
- **Learning paths** (LMS-5a; [ADR-0007](docs/adr/0007-learning-paths.md)): admins and instructors build ordered paths of published courses; staff and managers (own team only) assign them with an optional due date. Progress is computed on read. `GET/POST /api/paths`, `GET/PUT/DELETE /api/paths/:id`, `POST /api/paths/:id/assign`, `GET /api/paths/:id/assignments`; four new tables (`paths`, `path_courses`, `path_assignments`, `path_certificates`). A learner sees only assigned paths (others are 404).
  - **Due-date rule (PO-accepted A6):** a path assigned without a `due_date` keeps existing course due dates; with one, it sets it on every published course. `POST /api/enrollments` is unchanged and still clears the date when none is sent.
- **Path certificates** (LMS-5b): code `P` + 12 hex characters, issued once per learner and path in the same transaction as the completing change, with a snapshot of the path title and courses. `GET /api/certificates` items now carry `kind` (`path` or `course`), and `GET /api/certificates/verify/:code` resolves both kinds, case-insensitively. Deleting a user deletes their path certificates (as for course certificates; those codes stop verifying).
- **Question bank** (LMS-6): `quizzes.draw_count` ("Questions per attempt", 0 = all) and `quiz_attempts.question_ids`. The draw is stored when the attempt starts, so resuming shows the same questions; only drawn questions are graded and reviewed. `GET /api/quizzes/:id` adds `draw_count`, `questions_per_attempt` and `open_attempt`.
- **"No length set" badge** (LMS-22, accepted): the course builder marks video lessons without a duration, with a **Set length** button and a summary.
- **New 400 messages:** `Role must be learner, instructor, manager or admin` (LMS-25), `Questions per attempt must be between 1 and N (or 0 for all)`, `Answers must be lists of option numbers` (BUG-6), and the path messages listed in the README.
- **Tests:** `npm test` 191 to 315 (new files `user-validation`, `reset-links`, `quiz-draw`, `quiz-draw.unit`, `quiz-settings`, `url-validation`, `seed-hosts`, `paths`, `path-certificates`); `npm run e2e` 62 to 131 (new `account-security`, `no-length-badge`, `question-bank`, `learning-paths`, `path-certificates`, `xss-sinks`, `no-external-hosts`). The e2e harness now fails any test that reaches an unstubbed non-local host.

- **CI e2e annotations** (CI-1, CI-2): when the `e2e` job fails it now emits public annotations (failing test names with the first lines of their errors, the TAP totals and runner facts; log text is encoded so it cannot inject workflow commands) and appends them to the step summary, so a failure can be read without log access. Harness page-error messages include a short stack. The e2e suite has an opt-in `E2E_CPU_THROTTLE=<n>` (n > 1) that slows every page's CPU n times, to reproduce slow-runner failures locally.

### Changed
- **Admin password change cancels the user's unused reset links** (LMS-18), in the same transaction as the password change, lock clear and session revocation.
- **Admin-created accounts need a password of at least 6 characters** (LMS-17) and a valid role (LMS-25). Whitespace-only passwords are rejected on register, reset, `POST /api/users` and `PUT /api/users/:id` (LMS-19); passwords are never trimmed and length counts UTF-16 code units. **Non-string passwords are now 400** on register and reset (before, they were converted). `PUT /api/users/:id` ignores `email`. Validation order is fixed and documented in the README.
- Staff-only pages are guarded in the browser: a learner or manager who types the URL goes to the dashboard with "You don't have access to that page." (UX finding; the server already enforced access).
- **The demo seed is self-hosted** (LMS-42, accepted): four clips in `public/demo/` replace the Google sample videos, so a fresh database makes no third-party request.
- README and runbook: sections for the new routes, `docs/ops/runbook.md` section 11b.

- **Server-side validation of quiz settings and URLs** (Sprint 3 review): `POST /api/modules/:id/quizzes` and `PUT /api/quizzes/:id` now validate every setting, and lesson and course routes validate URLs. Exact 400 messages are in the README; nothing is saved on a 400.

### Fixed
- **BUG-8:** a late response (for example "Mark as complete") could write into a page the learner had already left and throw `Cannot set properties of null (setting 'innerHTML')`. `router()` now hands out render ids, so stale async work skips its DOM writes (16 places guarded). Found by the GitHub e2e job, reproduced deterministically, with a regression test.
- The learning-path page no longer scrolls sideways at 320 and 375 px (screen-reader-only cells inside table wrappers; `.table-wrap` is `position: relative`).
- **Quiz `position` is validated on update:** `PUT /api/quizzes/:id` returns 400 `Position must be a whole number from 0 to 100000` for any other value (`POST` ignores `position`). Found by the tech-lead delta review.
- **BUG-6:** `POST /api/attempts/:id/submit` returned 500 when an answer was not a list of integers; it returns 400 and keeps the attempt open.

### Security
- **LMS-18:** an old reset link can no longer undo an admin-set password.
- **LMS-17, LMS-19, LMS-25:** no weak, whitespace-only or non-string passwords and no arbitrary role strings reach the database through the user routes. Register and reset now reject non-string passwords.
- **LMS-42:** the seeded demo no longer sends learners' IP addresses and browser details to a third party.
- **Review-driven hardening (stored XSS and URL handling):**
  - A **stored-XSS path through the quiz `pass_mark` field** is closed: the server validates every quiz setting (`Pass mark must be a whole number from 0 to 100`, `Max attempts must be a whole number from 0 to 1000`, `Time limit must be a whole number of minutes from 0 to 1440`, `Shuffle must be true or false`, plus title and description limits), and the page escapes the values it renders.
  - **Two real holes that predate Sprint 3 are closed:** a PDF lesson whose attachment URL was `javascript:` was rendered into an iframe, and a crafted course thumbnail URL could break out of CSS `url()`.
  - **22 unescaped interpolations** in the frontend now go through `esc()`.
  - **Server-side URL validation** on lesson and course routes: `Video URL must be an http(s) address or a path starting with /`, and the same for `Attachment URL` and `Thumbnail URL`. Other schemes (`javascript:`, `data:`, `vbscript:`, `blob:`, `file:`), credentials in the URL, whitespace, quotes, angle brackets, backticks and more than 2048 characters are refused. **External http(s) hosts are still allowed**; whether to restrict them is stakeholder decision LMS-47 (pending).

### Upgrade notes
- Migrations are automatic and additive; take a backup first.
- **Startup resets invalid stored quiz settings.** `server/db.js` runs three `UPDATE`s on every start: a quiz whose `pass_mark` is not an integer from 0 to 100 gets 70, `max_attempts` not an integer from 0 to 1000 gets 3, and `time_limit_min` not an integer from 0 to 1440 gets 0. Only invalid rows change, valid ones are never touched, and it is idempotent. Each start logs one warning per column when it changed rows (count only, no values; a second start logs nothing): `Quiz settings: reset N quiz row(s) with an invalid pass_mark to the default`, and the same with `max_attempts` and `time_limit_min` (defaults 70, 3 and 0 = no limit). Runbook section 11c shows what to grep for and how to preview the rows first.
- **Legacy rows with bad URLs are left alone** (the server only validates writes). The UI no longer renders an unsafe stored URL, so such a lesson shows no video or attachment until staff replace the URL.
- `POST /api/auth/register` and `POST /api/auth/reset` now reject non-string passwords with 400.
- **Existing databases still point at the Google demo videos.** Run the idempotent `UPDATE` in [runbook section 11b](docs/ops/runbook.md#demo-videos-moved-to-public-demo-lms-42), then the query that lists remaining external media URLs.
- Backup and restore are unchanged and include the new tables.

### Known issues and not delivered
- **Tech-lead delta review 2 left 1 Minor:** `router()` does not re-check the render id after `await api('/api/me')` on first load or with an expired session (pre-existing; tracked for Sprint 4).
- **Unhandled rejections in the course builder:** several buttons (delete course, module and lesson, add module, enrol) have no `catch` on their `await`, so a failed request is an unhandled rejection with no message to the user (Sprint 4 candidate).
- **Evidence:** the tech-lead delta review of the review-driven hardening found 0 Blocker and 0 Major findings, and its 8 mutation checks were all caught by the tests; its findings n1 and n2 are fixed.
- **Sprint 2 CI evidence is still pending:** the pull-request runs that confirm LMS-12 (Dependabot), LMS-14 (Playwright retry) and LMS-15 (action versions) have not been seen yet; the stakeholder opens the Sprint 2 PR.
- **Sprint 4 groundwork is design only; nothing is implemented:** [ADR-0006](docs/adr/0006-video-provider-architecture.md) (video providers), [ADR-0008](docs/adr/0008-token-isolation-and-cookie-auth.md) (cookie auth) and [ADR-0009](docs/adr/0009-security-headers.md) (security headers) are Proposed (ADR-0006 partially accepted, with no Google-contacting code until the compliance gates are signed off). Auth tokens still live in `localStorage` and the server sends no security headers.
- **BUG-7 (Minor, the lesson editor probed an unsafe legacy video URL for its length) is fixed** in the frontend; no script ever ran, so it was defence in depth.
- YouTube and Vimeo lessons (LMS-4) are not built.
- External video, attachment and thumbnail hosts are still allowed (LMS-47, decision pending).
- Passwords have no upper length bound (LMS-46, planned for Sprint 4).

## [1.2.0] - 2026-12-21 (Sprint 2)

Sprint 2 (hardening) was reviewed by the Product Owner on branch `sprint-2`, commit `f7b04df`.
Accepted outright: LMS-9, LMS-8, LMS-11, LMS-10, LMS-13, LMS-20, LMS-16 and BUG-3 (14 points).
Accepted with conditions that need CI runs: LMS-15, LMS-14 and LMS-12 (5 points, see Known issues).
Final regression on the released code: `npm test` 191/191 and `npm run e2e` 62/62 passing.

### Added
- **Video duration field** (LMS-16): the lesson editor has a **Duration** field for video lessons. It accepts seconds (`270`), `m:ss` (`4:30`) or `h:mm:ss` (`1:04:30`), from 1 second to 24 hours, with a live "Will be saved as ..." hint. It is pre-filled from the video's metadata when the URL changes or an upload finishes, and you can overwrite it. Learners see a notice when a video has no length yet.
- **Input validation with inline errors** (LMS-10, LMS-11):
  - Email addresses are validated on Register and Add user, and stored trimmed and lower-cased (up to 254 characters).
  - The Assign learners form validates the due date and the learner list, shows a hint for past dates, and reports "Assigned to N learner(s)".
  - Errors appear next to the field (`aria-invalid`, `aria-describedby`, focus moves to the field) and the entered values are kept.
- **New 400 messages** (all return `{ "error": "<message>" }` and write nothing):
  - `Enter a valid email address`: `POST /api/auth/register` and `POST /api/users` (LMS-10).
  - `Due date must be a valid date (YYYY-MM-DD)`: `POST /api/enrollments`, for example `2026-02-30` or `2026-13-45` (LMS-11).
  - `user_ids must be a non-empty array of user ids`: `POST /api/enrollments` (LMS-11, BUG-3).
  - `Unknown user id: <ids>`: `POST /api/enrollments` for ids that do not exist (tech review n1).
  - `Lesson type must be video, text or pdf`: lesson create and update (LMS-16).
  - `Video lessons need a duration (duration_sec > 0)`: lesson create and update (LMS-16).
  - `Password must be at least 6 characters`: now also on `PUT /api/users/:id` when a password is sent (LMS-9).
- **Dependency automation** (LMS-12): `package-lock.json` is committed and CI installs with `npm ci`; `.github/dependabot.yml` proposes weekly updates for the Docker base image (Node major bumps ignored), npm and GitHub Actions. Dependabot reads the file from the default branch, so it starts after the sprint is merged to `main`.
- **Reliable Playwright install in CI** (LMS-14): browsers are cached by OS and Playwright version, and both install steps retry through `.github/scripts/ci-retry.sh` (3 attempts, 15 s apart, `exit 1` after the third failure).
- **Third-party video spike** (LMS-13): [ADR-0004](docs/adr/0004-third-party-video-lessons.md) (status **Proposed**) recommends a "Go" with reduced scope for YouTube/Vimeo lessons that keep the server-capped heartbeat; the peer review is in `docs/adr/0004-review-backend.md`. No production code was written for it.
- **Tests:** `npm test` grew from 45 to 191 tests (new files `ci-config`, `enrollments`, `sql-scope`, `users`, `video-integrity`), and `npm run e2e` from 28 to 62 (new `validation` and `video-integrity` specs).

### Upgrade notes
Three behaviour changes were **accepted by the stakeholder on 2026-12-22**: video lessons with no duration cannot be completed until staff set one, completions earned through the old exploits are not revoked, and `POST /api/enrollments` returns 400 for unknown user ids. Admins should list legacy zero-duration lessons and fix them before learners reach them: see [README](README.md#behaviour-changes-in-120-accepted-by-the-stakeholder-2026-12-22) and runbook section 11.

### Changed
- **Video completion fails closed** (LMS-16, accepted by the stakeholder on 2026-12-22): the 90% rule is measured against the staff-set `duration_sec` only. The `duration` a browser reports is ignored and never written to the lesson.
  - A video lesson whose `duration_sec` is 0 saves resume position and capped watch time, but cannot complete (the heartbeat response says `duration_required: true`) until staff set a length. Such lessons block completion and certificates for their course until fixed; the demo seed has none.
  - **Staff must set a duration on the next edit of a legacy video lesson**: even a title-only edit returns 400 until they do.
  - `duration_sec` must be an integer 1 to 86400 for videos; strings, decimals and `null` are refused rather than converted.
- **A manager now gets 400, not 403** (accepted by the stakeholder on 2026-12-22), for `POST /api/enrollments` naming a user id that does not exist (`Unknown user id`). A real user outside the team still gets 403. A manager can therefore learn that an id does not exist.
- **Old exploit completions are not revoked** (accepted by the stakeholder on 2026-12-22): lessons completed before 1.2.0 through burst heartbeats or forged durations keep their completed state and certificates, because nothing recorded how they were earned. Runbook section 11 has an optional manual audit query.
- `POST /api/enrollments` and the lesson routes validate their input before any write (`user_ids`, `due_date`, lesson `type`).
- The e2e harness has orphan-server protection (BUG-5): the server child exits when the test process dies, so an interrupted run no longer leaves a server behind.
- CI: actions moved to Node 24-runtime majors (`checkout@v6`, `setup-node@v6`, `cache@v5`, `upload-artifact@v6`) (LMS-15); the `e2e` job uses `npm ci`; `pull_request` stays unfiltered so Dependabot PRs run every job.
- `package.json` and the lockfile root version are 1.2.0.

### Fixed
- **BUG-3:** `POST /api/enrollments` with a non-array `user_ids` returned 500, and a string was split into characters and written before the error. It now returns 400 and writes nothing.
- **BUG-2:** the Add user **Save** button is disabled and shows "Saving..." while the request runs, so a double-click no longer sends two requests.
- **BUG-4:** a Duration typed while the video probe is still running is no longer overwritten when the probe finishes.
- **BUG-5:** an interrupted e2e run no longer leaves the LMS server running.
- Accessibility (UX review: 0 Blocker, 0 open Major):
  - Toasts are announced to screen readers (one persistent `role="status"` region).
  - The Assign learners list has an empty state ("Everyone is already enrolled in this course.") and a hint on selecting several learners.
  - Every lesson-editor field has a programmatic label.
  - The focus ring no longer hides the red border of an invalid field; native file inputs no longer overflow the lesson card at 375px.
  - Lengths of an hour or more use one notation.
- A schema migration trims whitespace around stored user emails (LMS-10); see Known issues for rows it leaves alone.

### Security
- **LMS-20 (Critical, present since Sprint 0): video anti-skip bypass.** The heartbeat cap allowed a 1 s grace on every request, so a script sending rapid heartbeats completed a 600 s video in about 1.3 s (538 requests). Credit per beat is now `clamp(watched_delta, 0, 2.05 x seconds since the previous successful beat)`, with no per-request grace, so the total can never exceed 2.05x real time however often beats arrive. A failed beat does not move the clock.
- **LMS-16:** a client-supplied `duration` could complete a lesson (a tiny value) or permanently block it (a huge value written to the lesson). Completion now trusts only the staff-set duration (see Changed).
- **LMS-9:** an admin password change (`PUT /api/users/:id`) now revokes all of that user's sessions except the caller's own, clears the lock and failed-login count, validates the length before any write, and runs in one transaction.
- **LMS-8:** the manager scope in the dashboard and course report SQL is a bound parameter instead of string concatenation. A test now scans every `prepare`/`exec` template literal in `server/` and fails if a user value is interpolated.
- `POST /api/enrollments` rejects unknown or unsafe user ids before writing (tech review n1).

### Known issues / unverified
- **Completions gained through the old exploits are not revoked** (the heartbeat burst, the forged duration). Nothing records how they were earned, so they cannot be told apart. Past certificates stay valid. (PO decision, 2026-12-21.)
- Legacy video lessons with `duration_sec = 0` cannot be completed until staff set a length, and the course builder does not yet flag them (UX m9, backlog LMS-22). To list them, see the runbook ("Legacy video lessons without a duration").
- An email the migration left untrimmed after a collision can no longer sign in (tech review i2). The server logs a count at every start. Find and fix them as described in the runbook ("Emails left untrimmed").
- An admin password change does not cancel an outstanding password-reset link (tech review m2, backlog LMS-18).
- [ADR-0004](docs/adr/0004-third-party-video-lessons.md) is **Proposed** until the stakeholder answers its open questions. Backlog LMS-4 depends on it.
- Open leftovers: LMS-17, LMS-18, LMS-19, LMS-21 (toast behind the reset-link dialog), LMS-22, LMS-23 (due-date error wording), LMS-24, LMS-25 (role validation).
- **CI evidence for the PO's conditions is partial.** Checked on 2026-12-21 through the public GitHub API without authentication (job logs need a token, so no log text was read). Both runs are **`push` events on branch `sprint-2`, not `pull_request` events**, and each had 4 of 4 jobs green:
  - [Run 50821235870](https://github.com/nareshdevops9447/learning-hub/actions/runs/50821235870), commit `7ca961a`: `npm test (Node 22.x)`, `npm test (Node lts/*)`, `e2e (Playwright, Chromium)` and `docker compose (health + volume persistence)` all `success`.
  - [Run 50822549512](https://github.com/nareshdevops9447/learning-hub/actions/runs/50822549512), commit `f7b04df` (the reviewed commit): the same four jobs, all `success`.
  - **LMS-12 AC6 (`npm ci` in the e2e job): proven on push runs.** The step `Run npm ci --no-audit --no-fund` has conclusion `success` in the e2e job of both runs ([job 156844046762](https://github.com/nareshdevops9447/learning-hub/actions/runs/50821235870/job/156844046762), [job 156848604187](https://github.com/nareshdevops9447/learning-hub/actions/runs/50822549512/job/156848604187)), and `npm run e2e` succeeded after it. The PO asked for the sprint PR's run; that run does not exist yet.
  - **LMS-14 AC6 (cache miss, then hit): proven by step conclusions on push runs.** Run 1: `Install Playwright browsers (Chromium + OS deps)` `success`, `... (OS deps only, cache hit)` `skipped` (cache miss, full install). Run 2: the first `skipped`, the second `success` (cache hit, OS dependencies only). Both runs used the same Playwright pin (1.63.0, one lockfile and `package.json` pin across the two commits). The literal log line "Cache restored from key" was **not** read because logs need authentication. The PO asked for two consecutive **pull request** runs; these are push runs.
  - **LMS-15 AC3 (no "Node.js 20 actions are deprecated" warning): not proven.** `GET /check-runs/<job_id>/annotations` returned an empty list (`[]`) for both e2e jobs. That is consistent with no deprecation warning, but the annotations of the other three jobs were not queried and the sprint PR run does not exist, so the PO's condition stays open.
  - **Still open:** the CI run of the sprint pull request (LMS-15 AC3, LMS-12 AC6, LMS-14 AC6 as the PO worded them), and **LMS-14 AC5**, the red path: a run on a throwaway branch with the browser name `chromium-nope` that must show `attempt 1/3` to `3/3`, the job failing at the "Install Playwright browsers ..." step and the upload step passing. The stakeholder deletes that branch.

## [1.1.0] - 2026-11-30 (Sprint 1)

Sprint 1 stories LMS-2, LMS-3 and LMS-7 were accepted by the Product Owner; LMS-1 was accepted with conditions, which CI verified on 2026-12-01 (see Known issues).
Final regression on the released code: `npm test` 45/45 and `npm run e2e` 28/28 passing.

### Added
- **Health endpoint, Docker image and CI** (LMS-1)
  - `GET /api/health` (no auth) returns `{"status":"ok","db":"ok"}`, or 503 when the database check fails.
  - `Dockerfile` (non-root `node` user, `HEALTHCHECK` against `/api/health`, no `npm install`, so devDependencies never reach the image), `.dockerignore` and `docker-compose.yml` with named volumes for `/app/data` and `/app/uploads`, plus an optional Caddy HTTPS proxy under the `https` profile.
  - GitHub Actions CI (`.github/workflows/ci.yml`): `npm test` on Node 22.x and LTS, a Playwright `e2e` job, and a `docker` job that checks health and persistence across `down`/`up`.
  - Online backup (`scripts/backup.sh`, SQLite `VACUUM INTO` plus `uploads/` archive) and restore (`scripts/restore.sh`) scripts; operations runbook in `docs/ops/runbook.md`.
- **Browser end-to-end regression suite** (LMS-2): Playwright journeys in `test/e2e/` run with `npm run e2e` (Playwright is a pinned devDependency, per ADR-0001). The suite works offline: the video anti-skip journey uses a local fixture video, and every test fails on page errors or console errors.
- **Account lockout and admin-issued password reset** (LMS-7, ADR-0003)
  - 5 consecutive failed logins lock the account for 15 minutes; a locked login returns 423 without checking the password.
  - Admin Users page: "Locked" badge and "Unlock" button.
  - Admin "Create reset link": a single-use link valid for 24 hours; issuing a new link invalidates the previous one. Completing a reset sets the password, clears the lock and revokes all of that user's sessions.
  - Login page hint: "Forgot your password? Ask your administrator for a reset link."
  - New `PUBLIC_URL` environment variable sets the origin of reset links (set it in production).
- **Due-date notifications** (LMS-3, ADR-0002): a bell with a badge in the sidebar and the mobile top bar. Learners see `due_soon` (due within 3 days) and `overdue` items; managers also see `team_overdue` items for their direct reports. Notifications are computed on every request; there is no new table and no scheduler.

### Changed
- `package.json` version is now 1.1.0; new `e2e` script and the `playwright` devDependency.
- Docker base image pinned to `node:22.23.5-alpine3.24` so rebuilds are reproducible.
- Form fields use a new `--input-border` colour token, and the light-mode `--ok` colour is slightly darker for contrast.

### Fixed
- A JSON request body that is not an object (`null`, a string, an array) now returns 400 `Invalid JSON` instead of a 500 error.
- `GET /api/users` uses a bound SQL parameter for the manager scope instead of string concatenation.
- CI: piped steps now run with `pipefail` (`shell: bash`), so a failing e2e run can no longer turn the build green.
- A malformed `%` escape in the URL hash (for example `#/reset/%E0`) no longer shows a blank page; it redirects to the dashboard.
- Accessibility:
  - The sign-in, register and Add/Edit user form labels are now linked to their inputs.
  - Input borders now meet non-text contrast (3:1 or more in light and dark mode).
  - The "Active" badge meets AA contrast in light mode.
  - Notification items have a fully visible focus ring.
  - Screen readers no longer read the decorative "ⓘ" glyph in the reset dialog.
  - The lock-expiry time is available to screen readers, not only in a tooltip.
- Layout at 375px and other widths of 860px or less: the page no longer scrolls sideways; wide tables scroll inside their card, and "Add user" stays on screen.
- Due dates on course cards, the course page, reports and transcripts no longer show one day early for users west of UTC, and they now match the notification panel.

### Security
- **BUG-1:** the employee could see the manager's draft appraisal ratings through the API (`overall_rating` in `GET /api/appraisals`). Manager ratings, comments, goals and the overall rating are now hidden from the employee until the appraisal is completed, in the list, the detail view and the `PUT` response. A regression test covers it.
- After a successful password reset, the used reset token is removed from the URL bar and browser history.
- Account lockout and single-use, hashed reset tokens (LMS-7, see Added).

### Known issues / unverified
- **LMS-1 Docker persistence and CI: verified on GitHub Actions (2026-12-01).** The conditions are met; the PO records final acceptance in the backlog.
  - Green path, first CI run on `main` (commit `a2812b7`, push event): [run 46660659376](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376), conclusion `success`.
    - `npm test (Node 22.x)`: success ([job](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376/job/142688986932))
    - `npm test (Node lts/*)`: success ([job](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376/job/142688986582))
    - `e2e (Playwright, Chromium)`: success ([job](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376/job/142688986300))
    - `docker compose (health + volume persistence)`: success, which proves AC2: image build, health check, and user + upload surviving `down`/`up` ([job](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376/job/142688986985))
  - Red path, deliberate failure (AC3): branch `ci-failure-check` (commit `4735c5b`, never merged) added `test/zz-ci-failure-check.test.js` with `assert.equal(1, 2)`. The branch push triggered CI: [run 46660815256](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256), conclusion `failure`. Both `npm test` jobs failed at the `npm test` step ([Node 22.x](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256/job/142689525739), [Node lts/*](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256/job/142689525899)), so a failing test turns the build red. Locally, `node --test test/zz-ci-failure-check.test.js` exits 1 with `# fail 1`.
  - Not explained yet: in the red-path run the `e2e` job also failed, at the `npx playwright install --with-deps chromium` step, before any test ran ([job](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256/job/142689525796)). The same step passed on `main`. The job logs need authentication, so the cause (probably a transient apt or download error) is not confirmed. Watch for it again.
  - The `ci-failure-check` branch could not be deleted from this environment (the git push to delete it returned HTTP 403). Delete it on GitHub (Branches page). It is not merged and does not affect `main`.
  - Every job warns that `actions/checkout@v4`, `actions/setup-node@v4` and `actions/upload-artifact@v4` target the deprecated Node.js 20 runtime. They still run (on Node.js 24); bump to their next major versions in a later sprint.
- Open follow-ups are tracked in the backlog as LMS-8 to LMS-13 (see `docs/scrum/backlog.md`).

## [1.0.0] - Sprint 0

Initial release of Learning Hub LMS: Node.js 22.13 or later with zero runtime dependencies (built-in `node:http` and `node:sqlite`) and a vanilla-JS single-page front end.

### Added
- **Learning content:** courses, modules and lessons (video, reading, PDF) plus assessments; draft and published courses, categories, levels and catalog search; sequential mode enforced on the server.
- **Video:** upload videos and PDFs (stored in `uploads/`) or paste a video URL; uploads are streamed with HTTP Range requests so seeking works.
- **Progress tracking:** video resume from the last position; anti-skip rule (a video completes only after 90% real playback time, with heartbeats capped by wall-clock time on the server); course percentage recalculated on every change; last activity, due dates and overdue flags.
- **Assessments:** single-choice, multiple-choice and true/false questions with points; pass mark, attempt limit, server-enforced time limit and question shuffling; answers are never sent to learners.
- **Certificates:** issued automatically at 100%, printable, and verifiable by code at `/#/certificate/<code>`.
- **Performance appraisals:** admin-defined competencies rated 1 to 5; workflow of self-review, manager review, completed and acknowledged; the learning record is embedded and frozen when the review is completed.
- **Reports:** course report matrix (learner by item) with CSV export, and learner transcripts with full assessment history.
- **Users:** roles (admin, instructor, manager, learner), reporting lines, departments and deactivation; course assignment with due dates (managers can assign only to their own team).
- Demo data seeded on first start; `npm start`, `npm test` and `npm run reset`.

[1.2.0]: #120---2026-12-21-sprint-2
[1.1.0]: #110---2026-11-30-sprint-1
[1.0.0]: #100---sprint-0
