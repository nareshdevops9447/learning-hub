# Learning Hub — LMS

A complete Learning Management System with **video courses, assessments, performance appraisals and per-user progress tracking**.
Zero runtime dependencies: Node.js ≥ 22.13 (built-in `node:http` + `node:sqlite`) and a vanilla-JS single-page front end.

```bash
npm start          # http://localhost:3000  (creates data.db with demo data on first run)
npm test           # API tests, 315 tests (node:test, no install needed)
npm run e2e        # Playwright browser journeys, 132 tests (see "Testing"; needs Playwright + Chromium)
npm run reset      # wipe the database and reseed
```

| Demo account | Password | Can do |
|---|---|---|
| admin@lms.local | admin123 | Everything: users, courses, reports, all appraisals |
| instructor@lms.local | instructor123 | Build courses / quizzes, upload videos, reports |
| manager@lms.local | manager123 | See own team's progress, assign courses, run appraisals |
| learner@lms.local | learner123 | Take courses, quizzes, self-appraisal |

The demo accounts are seeded on first start. The CI `docker` job logs in as `admin@lms.local` / `admin123`
to test uploads, so keep that seed account as is in the repository. **In a real deployment, change or
deactivate the seeded accounts before exposing the service** (see the [runbook](docs/ops/runbook.md)).

## Features

**Learning content**
- Courses → modules → lessons (video, reading, PDF) + assessments
- Upload videos/PDFs (stored in `uploads/`, streamed with HTTP Range so seeking works) or paste a video URL
- Sequential mode: each item unlocks only when the previous one is complete (enforced server-side)
- Draft / published courses, categories, levels, catalog search
- **Duration field** (LMS-16): the lesson editor asks staff for each video's length as seconds (`270`), `m:ss` (`4:30`) or `h:mm:ss` (`1:04:30`), from 1 second to 24 hours, and shows what will be saved. It is pre-filled from the video's metadata and can be overwritten. Learners see a notice when a video has no length yet, and staff see a "No length set" badge. See [Behaviour changes in 1.2.0](#behaviour-changes-in-120-accepted-by-the-stakeholder-2026-12-22).

**Progress tracking (per user)**
- Video resume: the last position is saved, and the next visit continues from there
- Anti-skip: a video completes only after **90% real playback time**. The browser counts only continuous playback, and the server caps every heartbeat by the wall-clock time since the last one (allowing up to 2× speed, with no per-request grace, so sending beats faster gains nothing). Seeking to the end or forging requests does not count.
- The 90% is measured against the **staff-set duration** of the lesson only; the duration a browser reports is ignored. A video lesson with no duration (legacy rows with `duration_sec = 0`) still saves resume position and watch time but cannot complete until staff set one ([details](#behaviour-changes-in-120-accepted-by-the-stakeholder-2026-12-22)).
- Course % = completed lessons + passed assessments ÷ total items. This is recalculated on every change.
- Last activity, due dates and overdue flags. A certificate is issued automatically at 100%.

**Due-date notifications** (LMS-3, [ADR-0002](docs/adr/0002-computed-notifications.md))
- A bell in the sidebar (and in the mobile top bar) shows a badge with the number of notifications (`9+` above 9; no badge at 0).
- Kinds:
  - `due_soon`: one of your incomplete courses is due today or within the next 3 days;
  - `overdue`: its due date has passed;
  - `team_overdue` (managers only): an active direct report has an overdue course.
- The panel shows "Due in N days" / "Due today" / "Overdue" / "&lt;name&gt;: overdue". A learner item opens the course; a team item opens that learner's transcript. With nothing to show it says "You're all caught up".
- Notifications are **computed on every request** from enrollments (no table, no scheduler), so they disappear as soon as the course is completed. Only published courses count. "Today" is the server's UTC date. There is no email/push and no mark-as-read.

**Account security** (LMS-7, [ADR-0003](docs/adr/0003-account-lockout-and-reset-tokens.md))
- **Lockout:** 5 consecutive failed logins lock the account for 15 minutes. While locked, login returns 423 even with the right password (the password is not checked and the lock is not extended). A successful login resets the counter. Unknown or inactive emails always get 401.
- **Admin unlock:** the admin Users page shows a "Locked" badge and an "Unlock" button.
- **Admin-issued reset link:** there is no email server, so an admin clicks "Create reset link" and hands the link to the user (chat, in person). The link is `<origin>/#/reset/<token>`:
  - valid for 24 hours and single use; issuing a new link invalidates the previous unused one;
  - the token (32 random bytes, hex) is stored only as a SHA-256 hash and only travels in the URL fragment and JSON bodies, never in a request path;
  - completing a reset sets the new password, clears the lock and **revokes all of that user's sessions**. It does not log the user in and does not reactivate a deactivated account.
- The login page says "Forgot your password? Ask your administrator for a reset link."
- Set `PUBLIC_URL` in production so reset links use the right origin (otherwise it comes from the request `Host` header).

**Input validation** (LMS-10, LMS-11)
- Emails on Register and Add user must look like `name@host.tld` (at most 254 characters). They are stored trimmed and lower-cased, and a concurrent duplicate returns 409, not 500.
- The Assign learners due date must be a real calendar date (`YYYY-MM-DD`); a past date is allowed and shows overdue at once.
- The forms show errors inline next to the field (`aria-invalid`, focus moves to the field), keep what was typed, and disable the button while the request runs. Toasts are announced to screen readers.

**Learning paths and path certificates** (LMS-5a, LMS-5b, [ADR-0007](docs/adr/0007-learning-paths.md))
- An admin or instructor builds a path: a title, a description and an ordered list of **published** courses (1 to 50, each at most once). Staff open **Learning paths** in the sidebar.
- Staff and managers assign a path to learners (a manager only to their own team), with an optional due date. Assigning enrols each learner in every published course of the path that they are not enrolled in yet. Nothing is ever removed or reduced.
- **Due dates (A6):** a path assigned **without** a `due_date` **keeps** any due date already on an existing course enrolment. A path assigned **with** a `due_date` sets it on every published course of the path. This differs from `POST /api/enrollments`, which clears an existing due date when none is sent; that route is unchanged.
- Path progress is computed on every read from the enrolments (the average of the published courses, rounded half up; no stored value). A path is complete when it has at least one published course and all of them are complete. Draft courses are left out for learners and managers; staff see them marked Draft.
- A learner sees only the paths assigned to them; any other path returns 404, so ids do not leak.
- **Path certificate:** issued once per learner and path, in the same transaction as the course completion that finishes the path (or at assignment, when the learner had already finished every course). It stores a snapshot of the path title and its published courses at that moment, so later edits do not change it. A learner who was never assigned the path never gets one.
- Deleting a path keeps its certificates (they show the stored title). **Deleting a user deletes their path certificates, exactly like their course certificates**, and those codes stop verifying.

**Question bank and randomised quizzes** (LMS-6)
- A quiz can draw a random subset of its questions for each attempt: staff set **Questions per attempt** (`draw_count`, 0 means all, the default). The draw is stored with the attempt when it starts, so reloading or resuming shows the same questions in the same order and uses no extra attempt. Only the drawn questions are graded, shown in the review and stored.
- A question deleted after the draw is skipped. Attempts started before this feature, and quizzes with `draw_count = 0`, behave as before.

**Account security, Sprint 3** (LMS-17, LMS-18, LMS-19, LMS-25)
- An admin password change on `PUT /api/users/:id` also **cancels the user's unused reset links** (LMS-18), so an old link cannot undo the new password. Together with the earlier rule it signs out the user's other sessions and clears a lock. The admin's own session is kept.
- Admin-created accounts need a password of at least 6 characters, and the role must be `learner`, `instructor`, `manager` or `admin`. Whitespace-only passwords are rejected on register, reset, `POST /api/users` and `PUT /api/users/:id`. Passwords are never trimmed (hashed exactly as sent), and the length counts UTF-16 code units. Details under "User routes" below.

**Course builder**
- A video lesson with no length shows a **No length set** badge and a **Set length** button in the course builder (and a summary count), so staff can find the lessons that [cannot be completed](#behaviour-changes-in-120-accepted-by-the-stakeholder-2026-12-22). Text and PDF lessons never show it.
- Staff pages (course builder, learning paths admin, and so on) are guarded in the browser: a learner or manager who types the URL is sent to the dashboard with "You don't have access to that page." The server enforces authorisation either way.

**Self-hosted demo media** (LMS-42)
- The demo seed contacts **no third-party host**: its four video lessons are short clips in `public/demo/` (`hazards.mp4`, `ppe.mp4`, `fire-evacuation.mp4`, `active-listening.mp4`) served by the app with Range support, and the seed courses have no thumbnails. To keep a deployment free of third-party requests, use only uploads (`/uploads/...`) or `/demo/...` paths as video URLs and do not paste external URLs. Databases created before 1.3.0 still point at the old Google sample files: see [runbook section 11](docs/ops/runbook.md#demo-videos-moved-to-public-demo-lms-42).

**Assessments**
- Single-choice, multiple-choice and true/false questions with points
- Pass mark, attempt limit, time limit (enforced server-side), question shuffling and optional random draws (see above)
- Answers are never sent to learners. The review shows correct answers only after passing.

**Performance appraisals**
- Admin-defined competencies, each rated 1–5
- Workflow: employee self-review → manager review → completed → employee acknowledges
- The manager's ratings stay hidden from the employee until the review is completed
- Each appraisal embeds the employee's learning record (courses completed, average quiz score, watch time, overdue courses) and freezes it when the review is completed

**Management & reporting**
- Course report: a matrix of each learner × each item (✓ / partly watched / quiz score), with CSV export
- Learner transcript: courses, progress and full assessment history
- Assign courses with a due date to users (a manager can assign only to their own team)
- User management: roles, reporting lines, departments, deactivation, lock status, unlock and reset links
- Certificates are printable and can be verified by code at `/#/certificate/<code>` (course codes are 12 hex characters, path codes start with `P`)

**Operations**
- `GET /api/health` for load balancers and the Docker `HEALTHCHECK`
- Docker image and Compose file with persistent volumes and an optional HTTPS proxy
- Online backup and restore scripts

## Configuration

All configuration is through environment variables. Never commit secrets; put per-environment values in a
`.env` file next to `docker-compose.yml` (Compose reads it automatically; it is excluded from the image build).

| Variable | Default | Used by | Notes |
|---|---|---|---|
| `PORT` | `3000` | server | Listen port. The container `HEALTHCHECK` follows it. |
| `LMS_DB` | `./data.db` (`/app/data/data.db` in the image) | server, scripts | SQLite database file. In containers it must stay inside the `/app/data` volume. |
| `PUBLIC_URL` | empty | server | Origin for admin-issued password reset links, e.g. `https://lms.example.com` (trailing `/` is stripped). **Set it in production.** When empty, the origin is built from the request `Host` header and `X-Forwarded-Proto`. |
| `LMS_PORT` | `3000` | Compose | Host port published for the app (e.g. `127.0.0.1:3000` to expose it only locally). |
| `LMS_TAG` | `latest` | Compose | Tag of the locally built `lms` image; used for rollback (`LMS_TAG=previous`). |
| `LMS_DOMAIN` | `localhost` | Compose `https` profile | Public DNS name Caddy obtains a certificate for. |

Uploads are always written to `<app dir>/uploads` (`/app/uploads` in the image).
The backup/restore scripts also read `LMS_UPLOADS` and `BACKUP_KEEP` (see below).

## Running with Docker

```bash
docker compose up -d --build                 # http://localhost:3000
docker compose ps                            # STATUS becomes "healthy" within ~45 s
curl -fsS http://localhost:3000/api/health   # {"status":"ok","db":"ok"}
docker compose logs -f lms                   # the app logs to stdout/stderr only

# Optional HTTPS via the bundled Caddy reverse proxy (needs public DNS and ports 80/443)
LMS_DOMAIN=lms.example.com PUBLIC_URL=https://lms.example.com \
  docker compose --profile https up -d --build
```

- **Image** (`Dockerfile`): `node:22.23.5-alpine3.24`, runs as the non-root `node` user, no `npm install` at all (so
  devDependencies can never reach it), `HEALTHCHECK` on `/api/health` every 30 s.
- **Volumes:** `lms-data` → `/app/data` (`data.db` plus its `-wal`/`-shm` files) and `lms-uploads` → `/app/uploads`.
  Data survives `docker compose down`, rebuilds and container recreation.
  **`docker compose down -v` deletes the volumes, i.e. all data.** Caddy keeps its certificates in `caddy-data`/`caddy-config`.
- If you bind-mount host directories instead of named volumes, `chown 1000:1000` them first.

Plain `docker run`, running without Docker under systemd, upgrades and rollback (`LMS_TAG`), rotating
sessions and troubleshooting are in the **[ops runbook](docs/ops/runbook.md)**.

### Backup and restore

`scripts/backup.sh` takes an **online** backup (no downtime): a SQLite `VACUUM INTO` snapshot, an
`integrity_check` on it, and a `lms-backup-<UTC timestamp>.tar.gz` with `data.db` and `uploads/`.
`scripts/restore.sh` checks the archive first, keeps the current DB as `data.db.pre-restore-<timestamp>`,
then installs the archived DB and uploads. **Stop the server before restoring.** Both scripts are shipped in the image.

```bash
# Compose
docker compose exec -T lms scripts/backup.sh - > backups/lms-backup-$(date -u +%Y%m%dT%H%M%SZ).tar.gz
docker compose stop lms
docker compose run --rm --no-deps -T lms scripts/restore.sh - < backups/lms-backup-XXXX.tar.gz
docker compose start lms

# Without Docker
LMS_DB=/var/lib/lms/data.db BACKUP_KEEP=14 scripts/backup.sh /srv/backups
LMS_DB=/var/lib/lms/data.db scripts/restore.sh /srv/backups/lms-backup-XXXX.tar.gz
```

`backup.sh [DEST_DIR | -]` writes to `./backups` by default, or to stdout with `-`; `BACKUP_KEEP=N` keeps the
newest N archives. Both scripts honour `LMS_DB` and `LMS_UPLOADS`. Do not back up a live database by copying
`data.db` alone (recent writes live in the WAL file). Scheduling and restore checks: [runbook §5–6](docs/ops/runbook.md).

## Testing

| Command | What | Needs |
|---|---|---|
| `npm test` | `node --test test/*.test.js`: API and unit tests. Each file starts the server in-process on a free port with its own temp `LMS_DB`. | Node only |
| `npm run e2e` | `node --test --test-concurrency=1 test/e2e/*.e2e.cjs`: Playwright journeys in headless Chromium against a real server on a free port with a temp DB. | Playwright + Chromium |

Playwright is the project's only dependency, and it is a **devDependency** pinned to `1.63.0`
([ADR-0001](docs/adr/0001-dev-dependencies-for-testing.md)). Only files under `test/e2e/` may require it; it is
kept out of `npm test` and out of the Docker image. On a fresh machine or in CI, install it first:

```bash
npm ci                               # installs the locked playwright devDependency
npx playwright install chromium      # downloads the browser (add --with-deps on a bare Linux host)
npm run e2e
```

(In the project's dev sandbox Playwright and Chromium are pre-installed globally and resolve through
`NODE_PATH`, so those install steps are skipped there.) The specs are CommonJS (`*.e2e.cjs`) for that reason.
The e2e suite needs no network. The demo seed uses self-hosted clips, and the harness fails any test that reaches a non-local host (naming it) unless the test explicitly stubs it with `stubVideo`, which serves `test/e2e/fixtures/sample.mp4`.

The e2e harness (`test/e2e/helpers.cjs`) starts one server per spec file on a free port. It protects against orphan
servers: the server child watches its stdin pipe and exits when the test process dies (even by SIGKILL), and the test
process kills its servers on exit and on SIGINT/SIGTERM/SIGHUP.

The e2e harness has an opt-in `E2E_CPU_THROTTLE=<n>` (n > 1, for example `E2E_CPU_THROTTLE=4 npm run e2e`) that slows every page's CPU n times through the browser's DevTools protocol, to reproduce failures that only show on slow CI runners. It is off by default.

### CI

`.github/workflows/ci.yml` runs on every push and pull request:

| Job | What it does |
|---|---|
| `test` | `npm test` on Node `22.x` and `lts/*` (no install step). |
| `e2e` | `npm ci` (installs exactly the locked tree), caches the Playwright browsers by OS and Playwright version, installs Chromium through the retry script (full install on a cache miss, OS dependencies only on a hit), then `npm run e2e` on Node 22; uploads the run output on failure. |
| `docker` | `docker compose build` and `up --wait`, checks `/api/health`, registers a user and uploads a file (logging in as the seeded `admin@lms.local`), then `down` / `up` and checks both persisted in the volumes. |

- **Failure annotations:** job logs need a GitHub login, so when the `e2e` job fails a step (`.github/scripts/e2e-failure-summary.mjs`, only on failure) turns `e2e-output.log` into public annotations (up to 10 failing tests, the TAP totals, runner facts such as Node, CPU, fonts and Playwright versions) and appends them to the step summary. Log text is encoded, never evaluated. The e2e step itself still fails the job. How to read them without log access: [runbook section 9](docs/ops/runbook.md#9-ci).
- **Lockfile and `npm ci`:** `package-lock.json` is committed. Use `npm ci` in CI and for clean installs; it fails if the lockfile and `package.json` disagree. Keep the two `version` fields in `package.json` and the lockfile root (`packages[""]`) equal when you release.
- **Retry and cache** (LMS-14): both Playwright install steps run through `.github/scripts/ci-retry.sh`, which tries up to 3 times, 15 s apart, and fails with `exit 1` after the third failure. Usage: `bash .github/scripts/ci-retry.sh <command> [args...]`. The browser cache key is `<OS>-playwright-<pinned version>`, so bumping the pin downloads fresh browsers.
- **Dependabot** (LMS-12): `.github/dependabot.yml` proposes weekly updates for the Docker base image (Node major bumps are ignored), npm and GitHub Actions. GitHub reads it from the default branch, so it starts once merged to `main`. `pull_request` is unfiltered so those PRs run every job.
- `test/ci-config.test.js` (part of `npm test`) guards the workflow, the retry script and the Dependabot file.

## API reference (Sprint 1 to 3 additions)

JSON in and out. Authenticated routes take `Authorization: Bearer <token>` (from `POST /api/auth/login`).
Errors are `{ "error": "<message>" }` with the HTTP status. The existing course, lesson, quiz, report and
appraisal routes are unchanged and live in `server/server.js`, except the lesson routes listed under
"Video lessons and heartbeats" below.

### `GET /api/health`
No auth. Used by the Docker `HEALTHCHECK` and the CI `docker` job. Never cached (`Cache-Control: no-store`).
- **200** `{ "status": "ok", "db": "ok" }`
- **503** `{ "status": "error", "db": "error" }` when the database query fails.

### `POST /api/auth/login` (changed)
No auth. Body `{ "email", "password" }`.
- **200** `{ "token", "user" }`; resets the failed-attempt counter.
- **401** `Invalid email or password`: wrong password (attempts 1–5; the 5th one locks the account for 15 minutes), or unknown/inactive email (nothing is recorded).
- **423** `{ "error": "Account locked. Try again later or ask your administrator to reset your password.", "locked_until": "2026-11-30T10:15:00.000Z" }` while locked, whatever password was sent.

### `POST /api/auth/reset/check`
No auth. Read-only pre-check used by the reset page; never consumes the token. Body `{ "token" }`.
- **200** `{ "valid": true, "email_hint": "l•••@lms.local", "expires_at": "<ISO 8601>" }`
- **400** `Invalid or expired reset link` for an unknown, used, expired or malformed token (one response for all, on purpose).

### `POST /api/auth/reset`
No auth. Body `{ "token", "password" }`.
- **200** `{ "ok": true }`. Sets the password, clears the lock and failed-attempt count, marks the token used and revokes **all** the user's sessions. No auto-login.
- **400** `Invalid or expired reset link` (the token must be 64 lowercase hex characters, unused and unexpired).
- **400** `Password must be at least 6 characters`; the token stays usable.

### `GET /api/users` (changed)
Admin, instructor, manager (a manager sees only their direct reports). Each item now also has
`"locked": true|false` and `"locked_until": "<ISO 8601>" | null` (`null` unless currently locked).
The failed-attempt count is never exposed, and `/api/me` and the login response never include lock fields.

### `POST /api/users/:id/unlock`
Admin only; empty body. Clears the lock and failed-attempt count; idempotent.
- **200** `{ "ok": true }` · **403** for non-admins · **404** `User not found`

### `POST /api/users/:id/reset-link`
Admin only; empty body. Deletes the user's earlier unused links, then issues a new one valid for 24 hours.
Allowed for inactive users too (a reset does not reactivate them).
- **201** `{ "url": "https://lms.example.com/#/reset/<64 hex chars>", "expires_at": "<ISO 8601, now + 24 h>" }`
- **403** for non-admins · **404** `User not found`

The origin of `url` is `PUBLIC_URL` when set, otherwise `http(s)://<Host header>`.

### User routes: passwords and roles (LMS-9, LMS-17, LMS-18, LMS-19, LMS-25)
`POST /api/users` and `PUT /api/users/:id` are admin only (others get 403). Validation runs **before hashing and before any write**, so a 400 changes nothing.

`POST /api/users` checks in this order, and the first failure wins:
1. **400** `Name, email and password are required` (name, email or password missing, null or `""`).
2. **400** `Enter a valid email address`.
3. **400** `Password must be at least 6 characters`: not a string (numbers, arrays, objects: no coercion), shorter than 6 UTF-16 code units, or only whitespace.
4. **400** `Role must be learner, instructor, manager or admin`: only when `role` is sent; case-sensitive, no coercion. Omitted means `learner`.
5. **409** `Email already exists`.

`PUT /api/users/:id`: **404** `User not found` comes first, so an unknown id never reveals validation rules. A missing, `null` or `""` password means "no password change". A sent password is checked with the same 400 as above, then `role` (same message; omitted means unchanged). The body's `email` is **ignored** (it cannot be changed here).
- **200** `{ "ok": true }`. When a new password is set, in one transaction: the lock and failed-login count are cleared, **all the user's other sessions are deleted** (the caller's own is kept), and **all the user's unused reset links are deleted** (LMS-18; used links stay for the audit trail).

Passwords are never trimmed: surrounding spaces are part of the password (login needs them). The same "6+ characters, not only whitespace" rule applies to `POST /api/auth/register` (**400** `Name, email and a password of 6+ characters are required`) and `POST /api/auth/reset` (**400** `Password must be at least 6 characters`, and the token stays usable). Non-string passwords on those two routes are now 400 too.

### `GET /api/notifications`
Any logged-in user (**401** without a token). Items are sorted by `due_date` ascending
(ties: `type`, `course_title`, `user_name`); `count` is the number of items.

```json
{ "count": 3, "items": [
  { "type": "overdue",      "course_id": 1, "course_title": "…", "due_date": "2026-11-20" },
  { "type": "team_overdue", "user_id": 5, "user_name": "Lina Lee", "course_id": 1, "course_title": "…", "due_date": "2026-11-25" },
  { "type": "due_soon",     "course_id": 2, "course_title": "…", "due_date": "2026-12-02" } ] }
```

- `due_soon`: own incomplete enrollment on a published course, due today up to 3 days ahead (UTC).
- `overdue`: own incomplete enrollment, due date before today.
- `team_overdue`: managers only; an overdue incomplete enrollment of an active direct report (`users.manager_id`).
  Admins and instructors get only their own items.

### `POST /api/enrollments` (changed, BUG-3)
Admin, instructor, manager (own team only). Body `{ "user_ids": [4, 5], "course_id": 1, "due_date": "2026-12-31" }`.
`user_ids` must be a non-empty array of positive integer ids; anything else (`"45"`, `{}`, `null`, `[]`, `["x"]`)
returns **400** `user_ids must be a non-empty array of user ids` before any write.

All validation runs before any lookup or write, so a 400 saves nothing. In this order:
- **400** `Due date must be a valid date (YYYY-MM-DD)` (LMS-11): `due_date` may be omitted, `null` or `""` (no due date);
  anything else must be a real calendar date in exactly that format (`2026-02-30`, `2026-13-45`, numbers and arrays are refused).
  Past dates are accepted.
- **400** `user_ids must be a non-empty array of user ids` (see above).
- **400** `Unknown user id: 99, 100` (T19 n1): one or more ids do not exist. A **manager** now gets this 400, not 403 ([accepted change](#behaviour-changes-in-120-accepted-by-the-stakeholder-2026-12-22)),
  for a non-existent id; a real user outside their team still returns **403** `You can only assign your own team`.

### Other validation messages (Sprint 2)

| Route | Status and message | When |
|---|---|---|
| `POST /api/auth/register`, `POST /api/users` | **400** `Enter a valid email address` | The email is not a string, is longer than 254 characters, or is not `name@host.tld` without spaces (LMS-10). It is trimmed and lower-cased before it is saved. A missing email keeps the old "required" message; a duplicate is **409**. |
| `PUT /api/users/:id` (admin) | **400** `Password must be at least 6 characters` | A `password` that is not a string of 6 or more characters. Omitted, `null` or `""` means no password change. Nothing is saved on a 400. |
| `POST /api/modules/:id/lessons`, `PUT /api/lessons/:id` | **400** `Lesson type must be video, text or pdf` | Any other `type` (LMS-16; previously a 500 from the CHECK constraint). |
| same | **400** `Video lessons need a duration (duration_sec > 0)` | See "Video lessons and heartbeats". |

`PUT /api/users/:id` with a valid new password also clears the lock and failed-login count and **revokes all of that
user's other sessions** (the admin's own session is kept), in one transaction (LMS-9).

### Video lessons and heartbeats (LMS-16, LMS-20; changed)

`POST /api/modules/:id/lessons` and `PUT /api/lessons/:id` (admin, instructor; learners get **403**) validate
`duration_sec` on the resulting lesson. For `type: "video"` (the default type) it must be an integer from `1` to
`86400` seconds; for other types it may be omitted (stored as `0`), and any value sent must be a non-negative integer.
Strings (`"60"`), decimals (`12.5`) and `null` are refused, not converted. A `PUT` that leaves a legacy video at
`duration_sec = 0` (for example a title-only edit) is refused too, so staff set the duration on their next edit.
- **400** `Video lessons need a duration (duration_sec > 0)`; nothing is saved.

`POST /api/lessons/:id/progress` (enrolled learner, after `GET /api/lessons/:id` starts the watch clock). Body
`{ "position": 42.5, "watched_delta": 9.8 }`; a `duration` field is still accepted but ignored.
- Credit per beat is `clamp(watched_delta, 0, 2.05 × seconds since the previous successful beat)`, so the total is
  never more than 2.05× real time however often beats arrive. A failed beat does not move the clock.
- Completion uses only `lessons.duration_sec` (90% of it). A heartbeat never writes to `lessons`.
- **200**
  ```json
  { "watched_seconds": 90, "duration": 100, "completed": true, "just_completed": true,
    "duration_required": false, "course_progress": { "progress": 50, "completed": 1, "total": 2, "completed_at": null } }
  ```
  `duration_required: true` (with `duration: 0`) means the lesson has no staff-set duration: position and capped
  watch time are saved but it cannot complete. Once staff set a duration, the time already credited counts on the
  next beat. `course_progress` is `null` unless this beat completed the lesson.

### Learning paths (LMS-5a, Sprint 3)
All routes need a bearer token. Errors follow the usual `{ "error" }` shape. For every route that names an id, an unknown path is **404** `Path not found` before any validation.

| Route | Who | Notes |
|---|---|---|
| `GET /api/paths` | any user | Learners see only paths assigned to them; staff and managers see all. |
| `GET /api/paths/:id` | any user | A learner who is not assigned gets **404** `Path not found`. |
| `POST /api/paths` | admin, instructor | **201**, returns the path detail. |
| `PUT /api/paths/:id` | admin, instructor | Only the fields sent are changed; **200** with the detail. |
| `DELETE /api/paths/:id` | admin, instructor | **200** `{ "ok": true }`; assignments go, certificates stay. |
| `POST /api/paths/:id/assign` | admin, instructor, manager | Manager: own team only. |
| `GET /api/paths/:id/assignments` | admin, instructor, manager | Manager: only their direct reports. |

Learners get **403** on the staff-only routes and on assign and assignments.

Body of `POST` and `PUT`: `{ "title", "description", "course_ids": [3, 5, 4] }`; the order of `course_ids` is the path order. `POST` needs `title` and `course_ids`; on `PUT` a field that is absent is unchanged. **400** messages (nothing is saved): `Path title is required`, `Path title must be 120 characters or fewer`, `Description must be text`, `Description must be 2000 characters or fewer`, `Add at least one course to the path`, `course_ids must be an array of course ids`, `A path can have at most 50 courses`, `A course can appear only once in a path`, `Unknown course id: 99`, `Only published courses can be added: 7` (a draft course already in the path may stay on `PUT`).

List and detail items: `id, title, description, course_count` (published courses), `assigned`, `progress` and `completed` (both `null` when the caller is not assigned), `due_date`, `certificate_code` and `team` (`null` for learners, otherwise `{ assigned, completed }`; a manager's counts cover their team). The detail adds `courses: [{ id, title, position, published, enrolled, progress, completed_at, due_date }]`; learners do not see draft courses.

`POST /api/paths/:id/assign` body `{ "user_ids": [4, 7], "due_date": "2027-03-01" }` (`due_date` optional):
- **200** `{ "ok": true, "assigned": 2, "enrolled": 3 }`: `assigned` is the number of users, `enrolled` the number of **new** course enrolments. Assigning again is safe (idempotent).
- Checks run in this order: the date (**400** `Due date must be a valid date (YYYY-MM-DD)`), `user_ids` (**400** `user_ids must be a non-empty array of user ids`, **400** `Unknown user id: ...`), the manager's team rule (**403** `You can only assign your own team`), then **400** `This path has no published courses`.
- **Due-date rule (A6):** no `due_date` keeps existing course due dates and the path's own date; a `due_date` is set on the path and on every published course of it. `POST /api/enrollments` still clears an existing date when none is sent.
- A learner who already finished every course gets the path certificate at once.

`GET /api/paths/:id/assignments` returns `[{ user_id, name, email, assigned_at, due_date, progress, completed, courses: [{ course_id, progress, completed_at }] }]`.

### Path certificates (LMS-5b, Sprint 3)
- A path certificate has a code of `P` plus 12 uppercase hex characters (13 characters). It is issued **once** per learner and path (a unique constraint), in the same transaction as the change that completes the path: a course completion, a staff edit of the path's courses, or a course update or delete that leaves the path complete. It stores a **snapshot** of the path title and its published courses at that time.
- `GET /api/certificates` returns the caller's path certificates first, then course certificates; every item has `kind`: `"path"` (`{ kind, id, path_id, path_title, courses: [{ id, title }], code, issued_at }`) or `"course"` (the existing fields plus `kind`).
- `GET /api/certificates/verify/:code` (no auth) resolves course codes and path codes. Codes are not case-sensitive. A path code returns `{ kind: "path", code, issued_at, name, path_title, courses }`; a course code returns the existing shape. Unknown codes are **404** `Certificate not found`.
- Deleting a user deletes their path certificates as it does their course certificates (cascade), so those codes stop verifying. Deleting a path keeps its certificates (`path_id` becomes null).

### Question bank and quiz attempts (LMS-6, BUG-6, Sprint 3)
- `PUT /api/quizzes/:id` accepts `draw_count` (staff only), an integer from 0 to the number of questions now in the quiz; 0 means all. No coercion: `"5"`, `2.5`, `null` and `true` are refused. **400** `Questions per attempt must be between 1 and 8 (or 0 for all)` (8 stands for the pool size); nothing is saved. The column is `quizzes.draw_count INTEGER NOT NULL DEFAULT 0`, and `quiz_attempts.question_ids` stores the draw as JSON (NULL for older attempts).
- `GET /api/quizzes/:id` now also returns `draw_count`, `question_count`, `questions_per_attempt` (`min(draw_count, question_count)`, or all when `draw_count` is 0) and `open_attempt` (`{ id, started_at, deadline }` or `null`). A learner can resume an open attempt from it. Questions with their correct answers are still returned only to staff.
- `POST /api/quizzes/:id/start` draws once and stores the ids; calling it again while an attempt is open returns the same questions in the same order and uses no attempt. With the quiz's `shuffle` off, drawn questions keep quiz order; on, they are in draw order.
- `POST /api/attempts/:id/submit` grades only the drawn questions and ignores answers to others. **400** `Answers must be lists of option numbers` (BUG-6, was a 500) when `answers` is not an object or a value is not a list of integers; nothing is graded and the attempt stays open (`null` or a missing value means unanswered).

### Quiz settings and URL validation (Sprint 3 review)
Staff only. Checked before any write, so a **400** saves nothing. Fields absent from a `PUT` are left alone.
- `POST /api/modules/:id/quizzes`, `PUT /api/quizzes/:id`: **400** `Title is required (200 characters at most)`, `Description must be at most 2000 characters`, `Pass mark must be a whole number from 0 to 100`, `Max attempts must be a whole number from 0 to 1000` (0 = unlimited), `Time limit must be a whole number of minutes from 0 to 1440` (0 = none), `Shuffle must be true or false`, and on `PUT` only `Position must be a whole number from 0 to 100000` (`POST` ignores `position`). Numbers are not coerced: `"70"`, `70.5` and `null` are refused.
- Lesson create and update: **400** `Video URL must be an http(s) address or a path starting with /` and `Attachment URL must be an http(s) address or a path starting with /`. Course create and update: **400** `Thumbnail URL must be an http(s) address or a path starting with /`. An empty value or `null` clears the field.
- A URL is accepted when it is an absolute `http(s)` address without credentials, or a same-origin path with a single leading `/`. `javascript:`, `data:`, `vbscript:`, `blob:` and `file:` URLs, whitespace, backslashes, quotes, angle brackets, backticks and anything over 2048 characters are refused. **External hosts are still allowed** (a product decision, LMS-47, is pending).
- **Startup cleanup:** every start resets invalid stored quiz settings (`pass_mark`, `max_attempts`, `time_limit_min` that are not integers or are out of range) to 70, 3 and 0, and logs one warning per changed column (count only). Valid rows are not touched; legacy bad URLs are left in place and are not rendered by the UI. See [runbook section 11c](docs/ops/runbook.md#11c-what-the-130-startup-does-to-existing-data).

## Behaviour changes in 1.2.0 (accepted by the stakeholder 2026-12-22)

Three changes in 1.2.0 can surprise an existing installation. The stakeholder accepted all three on 2026-12-22.

**1. Videos need a staff-set duration to complete.** Completion is measured against `lessons.duration_sec` only.
- *Learners* see a "Length not set" notice on such a video. Their position and watch time are still saved, and the time already watched counts once staff set a length. The lesson, and so the course and its certificate, cannot finish until then.
- *Staff*: a legacy video lesson (`duration_sec = 0`) is refused on **any** edit, even a title-only one, with 400 `Video lessons need a duration (duration_sec > 0)`, until a duration of 1 to 86400 seconds is set. In the course builder click **Edit** on the lesson, confirm the **Duration** field (`270`, `4:30` or `1:04:30`) and save.
- *Admins, before learners get there*: list the affected lessons with the query in [runbook section 11](docs/ops/runbook.md#legacy-video-lessons-without-a-duration-lms-16) (`WHERE l.type = 'video' AND l.duration_sec = 0`). The demo seed has none.

**2. Earlier completions are not revoked.** Lessons completed before 1.2.0 through the old exploits (burst heartbeats, forged durations) stay completed and their certificates stay valid. Nothing recorded how a completion was earned, so any automatic revocation would also hit honest learners. An admin who wants to review them can use the optional audit query at the end of runbook section 11; resets are manual.

**3. `POST /api/enrollments` returns 400, not 403, for an unknown user id** (`Unknown user id: 99`), including for managers. A real user outside a manager's team still returns 403. A manager can therefore tell that an id does not exist.

## Architecture

```
server/db.js             schema (18 tables), idempotent migrations (addColumn), password hashing, seed data
server/server.js         router, auth (bearer sessions, lockout, reset links), REST API, health check,
                         progress engine, static + range serving
server/notifications.js  getNotifications(user): due-date notifications computed per request (ADR-0002)
server/paths.js          learning paths and path certificates (ADR-0007), mounted by server.js
server/quiz-draw.js      pure helpers for random question draws (LMS-6)
public/                  demo/ (four self-hosted clips), index.html, app.js (hash-routed SPA incl. reset page and notifications bell),
                         styles.css (light/dark, responsive)
test/*.test.js           npm test (315): api (locking, anti-skip, grading, certificates, permissions), appraisals,
                         auth (lockout, reset links), health, notifications, users (LMS-9/10), enrollments
                         (LMS-11, BUG-3), sql-scope (LMS-8), video-integrity (LMS-16/20), ci-config (workflow guards)
test/e2e/                npm run e2e (132): helpers.cjs (shared Playwright harness), *.e2e.cjs specs
                         (journeys, auth, notifications, validation, video-integrity), fixtures/sample.mp4
scripts/                 backup.sh, restore.sh (also shipped in the Docker image)
Dockerfile, docker-compose.yml, .dockerignore
.github/workflows/ci.yml CI: test, e2e, docker jobs; .github/scripts/ci-retry.sh; .github/dependabot.yml
docs/                    adr/ (decisions), ops/runbook.md, scrum/ (backlog, sprints, retros),
                         design/ (UX specs), qa/ (test plans, bugs)
```

Key tables: `users` (incl. `failed_logins`, `locked_until`), `courses`, `modules`, `lessons`, `quizzes`,
`questions`, `enrollments`, `lesson_progress`, `quiz_attempts`, `certificates`, `competencies`, `appraisals`,
`sessions`, `password_resets` (hashed reset tokens), `paths`, `path_courses`, `path_assignments`, `path_certificates` (Sprint 3), and the columns `quizzes.draw_count` and `quiz_attempts.question_ids`. Schema changes are additive migrations that run at start-up.

### Architecture decisions

- [ADR-0001](docs/adr/0001-dev-dependencies-for-testing.md): dev-only dependencies for testing (Playwright); zero runtime dependencies stays.
- [ADR-0002](docs/adr/0002-computed-notifications.md): in-app notifications are computed at request time, not stored.
- [ADR-0003](docs/adr/0003-account-lockout-and-reset-tokens.md): account lockout state and admin-issued reset tokens.
- [ADR-0004](docs/adr/0004-third-party-video-lessons.md) (**Proposed**): YouTube/Vimeo lessons feeding the server-capped heartbeat. Not implemented.
- [ADR-0005](docs/adr/0005-fail-closed-video-completion.md): video completion fails closed against the staff-set duration.
- [ADR-0007](docs/adr/0007-learning-paths.md): learning paths, assignments and path certificates (built in Sprint 3).
- Sprint 4 groundwork designs, **all Proposed and not implemented**: [ADR-0006](docs/adr/0006-video-provider-architecture.md) (video providers; no Google-contacting code until the compliance gates are signed off), [ADR-0008](docs/adr/0008-token-isolation-and-cookie-auth.md) (cookie auth) and [ADR-0009](docs/adr/0009-security-headers.md) (security headers).

## Production notes
- Run it behind HTTPS (the Compose `https` profile with Caddy, or nginx). Set `PUBLIC_URL` and, as needed, `PORT` and `LMS_DB`.
- Change or deactivate the demo accounts, schedule `scripts/backup.sh` and copy the archives off the host. See the [runbook](docs/ops/runbook.md).
- For large video libraries, put files on S3 or a CDN and paste their URLs. YouTube/Vimeo embeds would need a player adapter that reports progress (see ADR-0004, Proposed).
- SQLite works for hundreds of concurrent users. The SQL is portable to Postgres if you need more.
