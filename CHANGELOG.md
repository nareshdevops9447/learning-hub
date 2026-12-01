# Changelog

All notable changes to Learning Hub LMS are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-11-30 (Sprint 1)

Sprint 1 stories LMS-2, LMS-3 and LMS-7 were accepted by the Product Owner; LMS-1 was accepted with conditions (see Known issues).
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
- **LMS-1 Docker persistence and CI: pending first CI run.** There is no Docker daemon in the dev environment, so the image build, `docker compose up` and volume persistence across restarts (AC2), and the CI workflow itself, were only reviewed statically. They will be verified by the first GitHub Actions run; LMS-1 is Done once all CI jobs are green and a deliberate-failure check turns the build red.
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

[1.1.0]: #110---2026-11-30-sprint-1
[1.0.0]: #100---sprint-0
