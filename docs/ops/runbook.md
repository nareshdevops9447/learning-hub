# Ops runbook: Learning Hub LMS

Owner: devops-engineer. Covers deploy, volumes, health, logs, upgrade/rollback,
backup/restore, rotating sessions and HTTPS.

## 1. What runs where

| Item | Value |
|---|---|
| Runtime | Node.js >= 22.13, **zero runtime dependencies** (no `npm install` in production, ADR-0001) |
| Image | `node:22-alpine`, runs as the non-root `node` user, built from `Dockerfile` |
| State | SQLite DB (WAL mode) at `$LMS_DB`, uploaded videos/PDFs in `/app/uploads` |
| Volumes (compose) | `lms-data` -> `/app/data` (holds `data.db`, `data.db-wal`, `data.db-shm`), `lms-uploads` -> `/app/uploads` |
| Health | `GET /api/health` (no auth): 200 `{"status":"ok","db":"ok"}`, 503 when the DB query fails |
| Logs | stdout/stderr only (`docker compose logs`); compose rotates them (json-file, 5 x 10 MB) |

### Environment variables

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3000` | Listen port inside the container. The healthcheck follows it. |
| `LMS_DB` | `/app/data/data.db` in the image, `./data.db` outside it | Must stay inside the `/app/data` volume in containers. |
| `PUBLIC_URL` | empty | Origin for admin-issued password-reset links (ADR-0003), e.g. `https://lms.example.com`. **Set it in production**; otherwise the link origin comes from the request `Host` header. |
| `LMS_PORT` | `3000` | Compose only: host port published for the app. |
| `LMS_TAG` | `latest` | Compose only: tag of the locally built `lms` image (used for rollback). |
| `LMS_DOMAIN` | `localhost` | Compose `https` profile only: public DNS name Caddy obtains a certificate for. |

Put per-environment values in a `.env` file next to `docker-compose.yml` (compose
reads it automatically). Never commit `.env`; it is excluded from the image build
context by `.dockerignore`.

## 2. Deploy

### Docker Compose (recommended)

```sh
git clone <repo> lms && cd lms
echo 'PUBLIC_URL=https://lms.example.com' > .env     # production
docker compose up -d --build
docker compose ps            # STATUS should become "healthy" within ~45 s
curl -fsS http://localhost:3000/api/health
```

First start seeds demo accounts (see README). **Change or deactivate the seeded
accounts before exposing the service.**

### HTTPS with the bundled Caddy (optional)

Needs a public DNS name pointing at the host and ports 80/443 open.

```sh
echo 'LMS_DOMAIN=lms.example.com'        >> .env
echo 'PUBLIC_URL=https://lms.example.com' >> .env
docker compose --profile https up -d --build
```

Caddy waits for `lms` to be healthy, gets the certificate automatically and
forwards `X-Forwarded-Proto`. Certificates persist in the `caddy-data` volume.
Port 3000 stays published too; firewall it or set `LMS_PORT=127.0.0.1:3000`
if only Caddy should be reachable.

### Plain Docker

```sh
docker build -t lms .
docker run -d --name lms --init -p 3000:3000 \
  -v lms-data:/app/data -v lms-uploads:/app/uploads \
  -e PUBLIC_URL=https://lms.example.com lms
```

Use `--init` (compose sets `init: true`) so `docker stop` terminates node at once
instead of waiting 10 s for SIGKILL.

### Without Docker

```sh
LMS_DB=/var/lib/lms/data.db PORT=3000 PUBLIC_URL=https://lms.example.com npm start
```

Uploads are always written to `<app dir>/uploads`. Run under a process manager
(systemd) and back up both the DB and that directory.

## 3. Volumes and persistence

- Data survives `docker compose down`, `up --build` and container recreation.
- **`docker compose down -v` deletes the volumes, i.e. all data.** Never use `-v` in production.
- The image creates `/app/data` and `/app/uploads` owned by `node:node`, so fresh
  named volumes inherit that ownership. If you bind-mount host directories instead,
  `chown 1000:1000` them first or the server cannot write.
- Inspect: `docker volume inspect lms_lms-data lms_lms-uploads` (compose project name `lms`).

## 4. Health, logs, status

```sh
docker compose ps                                   # health column
docker inspect --format '{{json .State.Health}}' $(docker compose ps -q lms)
docker compose logs -f --tail=200 lms
```

The container HEALTHCHECK calls `/api/health` every 30 s (5 s timeout, 3 retries,
15 s start period). `unhealthy` means the server is not answering or the DB query
failed (503): check the logs, disk space on the data volume, and file ownership.
The app logs to stdout/stderr only; do not add log files inside the container.

## 5. Backup

`scripts/backup.sh` takes an **online** backup (no downtime):

1. `VACUUM INTO` a consistent snapshot of the DB (includes data still in the WAL),
2. `PRAGMA integrity_check` on the snapshot,
3. a `tar.gz` with `data.db` and `uploads/`, named `lms-backup-<UTC timestamp>.tar.gz`.

It needs only `node`, `tar` and `gzip`, and is shipped in the image (`/app/scripts`).

```sh
# Compose: stream the archive out of the running container to the host
mkdir -p backups
docker compose exec -T lms scripts/backup.sh - > "backups/lms-backup-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"

# Without Docker (writes ./backups/lms-backup-*.tar.gz, keeps newest 14)
LMS_DB=/var/lib/lms/data.db BACKUP_KEEP=14 scripts/backup.sh /srv/backups
```

Options: first argument is the destination directory (default `./backups`) or `-`
for stdout; `LMS_DB`, `LMS_UPLOADS` override the paths; `BACKUP_KEEP=N` prunes all
but the newest N archives in the destination. Exit code is non-zero on any failure;
logs go to stderr.

Schedule it (host crontab, daily 02:17 UTC) and copy archives off the host:

```cron
17 2 * * * cd /opt/lms && docker compose exec -T lms scripts/backup.sh - > backups/lms-$(date -u +\%Y\%m\%d).tar.gz && find backups -name 'lms-*.tar.gz' -mtime +14 -delete
```

Do not back up by copying `data.db` alone: in WAL mode recent writes live in
`data.db-wal`, and a plain file copy of a live DB can be inconsistent.

## 6. Restore

`scripts/restore.sh` verifies the archive (`integrity_check`) **before** touching
anything, keeps the current DB as `data.db.pre-restore-<timestamp>` (plus its
`-wal`/`-shm`), installs the archived DB and replaces the contents of the uploads
directory. **The server must be stopped.**

```sh
# Compose
docker compose stop lms
docker compose run --rm --no-deps -T lms scripts/restore.sh - < backups/lms-backup-XXXX.tar.gz
docker compose start lms
curl -fsS http://localhost:3000/api/health

# Without Docker
systemctl stop lms
LMS_DB=/var/lib/lms/data.db scripts/restore.sh /srv/backups/lms-backup-XXXX.tar.gz
systemctl start lms
```

Afterwards: log in, open a course with an uploaded video, then delete the
`*.pre-restore-*` files once satisfied (they stay in the data volume:
`docker compose exec lms sh -c 'rm /app/data/*.pre-restore-*'`).

Restored sessions are as of the backup time; consider rotating them (section 8).
Test a restore into a scratch environment at least once per release.

## 7. Upgrade and rollback

Schema changes are idempotent, additive migrations that run at start-up
(`server/db.js`), so upgrading is "rebuild and restart". Older code generally
ignores the newer columns/tables, but that is not guaranteed: always keep a
pre-upgrade backup.

```sh
# Upgrade
docker compose exec -T lms scripts/backup.sh - > backups/pre-upgrade-$(date -u +%Y%m%dT%H%M%SZ).tar.gz
docker tag lms:latest lms:previous          # keep the running image for rollback
git pull                                    # or: git checkout vX.Y.Z
docker compose up -d --build
docker compose ps && curl -fsS http://localhost:3000/api/health

# Rollback (image only)
LMS_TAG=previous docker compose up -d --no-build

# Rollback including data (if the new version wrote data the old one cannot read)
docker compose stop lms
docker compose run --rm --no-deps -T lms scripts/restore.sh - < backups/pre-upgrade-XXXX.tar.gz
LMS_TAG=previous docker compose up -d --no-build
```

Note `LMS_TAG=previous` also applies to `docker compose run`; it is harmless because
`restore.sh` exists in every image built since Sprint 1.

## 8. Rotating sessions

Sessions are bearer tokens in the `sessions` table. Revoking them forces every
user to log in again (do this after a suspected token leak, after a restore, or
when decommissioning an admin):

```sh
docker compose exec -T lms node --disable-warning=ExperimentalWarning - <<'JS'
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.LMS_DB);
db.exec('PRAGMA busy_timeout = 5000');
console.log('revoked sessions:', db.prepare('DELETE FROM sessions').run().changes);
JS
```

To only purge expired rows, use
`DELETE FROM sessions WHERE expires_at < datetime('now')` in the same snippet.
A single user's sessions are revoked automatically when they complete a
password reset (ADR-0003). Without Docker, run the same snippet with
`LMS_DB=/path/to/data.db node --disable-warning=ExperimentalWarning -`.

## 9. CI

`.github/workflows/ci.yml` runs on every push and pull request:

- `test`: `npm test` on Node `22.x` and `lts/*` (no install step: zero dependencies). Any failing test fails the build.
- `e2e`: on Node `22.x`, runs `npm ci` (the committed lockfile), restores the Playwright browser cache (key `<OS>-playwright-<version>`), installs Chromium through `.github/scripts/ci-retry.sh` (3 attempts, 15 s apart; the full install on a cache miss, `install-deps` only on a hit), then `npm run e2e`. Output is tee'd to `e2e-output.log`, which is uploaded as the `e2e-output` artifact (kept 7 days) when the job fails. Any failing journey fails the build.
- `docker`: runs `docker compose build`, then `up -d --wait`, and checks that `/api/health` reports `status` and `db` as `ok`. It then registers a user and uploads a PDF as the seeded admin. Next it runs `docker compose down` (keeping volumes) and `up` again, and checks that the user can still log in and the upload is byte-identical. Container logs are always printed, and the stack is torn down with `down -v`. This job is the proof for LMS-1 AC2.

Every `run:` step uses `shell: bash` (workflow-level `defaults`), which GitHub runs as
`bash -eo pipefail`. Piped commands (`| tee`, `| jq`, `| cmp`) therefore fail the step when any stage fails.
Keep this default; without it GitHub uses `bash -e` with no pipefail.

**Verification record.** The pipeline first ran on 2026-12-01: all four jobs passed on `main`
([run 46660659376](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376)), and a deliberately failing test
on a throwaway branch turned both `test` jobs red ([run 46660815256](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256)).
Details are in `CHANGELOG.md` (1.1.0, Known issues).

**Re-running the red-path check** (after you change `ci.yml` triggers or the test step):
1. `git checkout -b ci-failure-check main`, then add `test/zz-ci-failure-check.test.js` with a failing `assert.equal(1, 2)`.
2. Commit and push the branch. The `push` trigger runs CI for any branch.
3. Confirm that both `npm test` jobs conclude `failure`. You can check unauthenticated with `curl -s https://api.github.com/repos/<owner>/<repo>/actions/runs/<id>/jobs`.
4. Delete the branch on GitHub and locally. Never merge it.

Job logs (`/actions/jobs/<id>/logs`) need an authenticated token. Without one, use the job's step conclusions and
`/check-runs/<job_id>/annotations`.

**Reading an e2e failure without log access.** When the `e2e` job fails, the step "e2e failure summary (annotations)"
(`.github/scripts/e2e-failure-summary.mjs`, runs only on failure) writes one `error` annotation per failing test (up to
10: name, location, first lines of error, expected and actual), a notice with the TAP totals (tests, pass, fail,
cancelled, skipped, todo) and notices with runner facts (node, npm, uname, nproc, memory, font count, `fc-match`,
timezone, locale, Playwright version). The same text goes to the run's step summary. Unauthenticated:

```sh
curl -s https://api.github.com/repos/<owner>/<repo>/actions/runs/<run_id>/jobs      # find the e2e job id
curl -s https://api.github.com/repos/<owner>/<repo>/check-runs/<job_id>/annotations # failing tests + runner facts
```

The full log is the `e2e-output` artifact (needs a login; kept 7 days). To reproduce a slow-runner failure locally use
`E2E_CPU_THROTTLE=4 npm run e2e` (opt-in; slows each page's CPU 4 times).

Playwright is pinned to `1.63.0` in `devDependencies` (ADR-0001). Bump the pin and
the dev-sandbox global install together.

## 10. Troubleshooting

| Symptom | Check |
|---|---|
| Container `unhealthy`, logs show `SQLITE_CANTOPEN` / `EACCES` | Volume ownership: `docker compose exec lms ls -ld /app/data /app/uploads` must show `node node`. |
| `unhealthy` right after an upgrade | `docker compose logs lms` for a migration error; roll back (section 7). |
| Uploads fail with 500 | Free space on the `lms-uploads` volume (`docker system df -v`). Max upload is 500 MB. |
| Reset links point at the wrong host | Set `PUBLIC_URL`. |
| `database is locked` during backup | Rare; the backup waits up to 10 s. Re-run it. |

## 11. Data notes after upgrading to 1.2.0 and 1.3.0

Run the queries with the same snippet pattern as section 8 (Compose: `docker compose exec -T lms node
--disable-warning=ExperimentalWarning - <<'JS' ... JS`; without Docker: `LMS_DB=/path/to/data.db node
--disable-warning=ExperimentalWarning -`). Take a backup first (section 5) before any `UPDATE`.

### Emails left untrimmed after a collision (LMS-10)

On start, a migration trims whitespace around every stored user email. It skips a row when another row already has
the same address once trimmed (case-insensitively), because trimming it would break the unique index. The server then
logs a count only, at **every** start until it is fixed:

```
LMS-10: 2 user email(s) with surrounding whitespace left untrimmed because the trimmed address is already in use
```

Such a user cannot sign in: login trims the typed email and finds the other row. Find them:

```js
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.LMS_DB);
db.exec('PRAGMA busy_timeout = 5000');
console.table(db.prepare(`
  SELECT u.id, '[' || u.email || ']' AS email, u.name, u.role, u.active, u.created_at,
         o.id AS clashes_with_id, o.name AS clashes_with_name
  FROM users u JOIN users o ON o.id <> u.id
   AND trim(o.email, ' \t\n\r\v\f') = trim(u.email, ' \t\n\r\v\f') COLLATE NOCASE
  WHERE u.email <> trim(u.email, ' \t\n\r\v\f')`).all());
```

Both rows of a pair can show up when both are untrimmed variants; the brackets make the whitespace visible.
Decide per pair which account is real, then either:
- **give the duplicate a different valid address**: `UPDATE users SET email = ? WHERE id = ?` (bound parameters: the
  new address, the id of the untrimmed row), or
- **deactivate it**: `UPDATE users SET active = 0 WHERE id = ?` (it cannot sign in anyway; keep it if it owns
  enrolments or progress you need), then fix its address as above when the person needs access again.

Restart the app: when no row is left untrimmed, the warning disappears (the migration is idempotent and retries on every start).

### Legacy video lessons without a duration (LMS-16)

Since 1.2.0 a video completes only against the staff-set `lessons.duration_sec` (the browser's value is ignored). A
video lesson with `duration_sec = 0` still saves resume position and watch time, but **cannot be completed**, so
learners cannot finish that course or get its certificate. The demo seed has none; older databases can. List them:

```js
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.LMS_DB);
db.exec('PRAGMA busy_timeout = 5000');
console.table(db.prepare(`
  SELECT l.id AS lesson_id, l.title AS lesson, m.title AS module, c.id AS course_id, c.title AS course, c.published
  FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
  WHERE l.type = 'video' AND l.duration_sec = 0 ORDER BY c.id, m.position, l.position`).all());
```

**How staff fix it (preferred, no SQL):** an admin or instructor opens the course builder, clicks **Edit** on the
lesson, confirms the **Duration** field (pre-filled from the video's metadata when the browser can read it; otherwise
type seconds, `m:ss` or `h:mm:ss`) and saves. Until a length is set, even a title-only edit returns 400 `Video lessons
need a duration (duration_sec > 0)`. Time a learner already watched counts on their next heartbeat after the length is set.
The course builder does not flag these lessons yet (backlog LMS-22), so use the query above to find them.
This behaviour change was accepted by the stakeholder on 2026-12-22; see
[README: Behaviour changes in 1.2.0](../../README.md#behaviour-changes-in-120-accepted-by-the-stakeholder-2026-12-22).

Completions earned through the old heartbeat or duration exploits (before 1.2.0) are not revoked: nothing recorded how
they were earned. Past certificates stay valid.

**Optional audit (manual review only).** Nothing is revoked or flagged automatically. An admin who wants to look at
possible exploit completions can list completed video lessons whose recorded watch time is below 90% of the staff-set
length, or whose browser-reported `duration` differs from it (a forged duration). `lesson_progress` keeps only
`completed_at` and `updated_at`, not a start time, so timing is judged by `watched_s` against `duration_sec`. Honest
rows can match too (for example a duration edited after the learner watched), so treat each row as a lead, not proof:

```js
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.LMS_DB);
db.exec('PRAGMA busy_timeout = 5000');
console.table(db.prepare(`
  SELECT u.id AS user_id, u.name AS learner, l.id AS lesson_id, l.title AS lesson, l.duration_sec,
         round(p.watched_seconds) AS watched_s, p.duration AS browser_duration, p.completed_at,
         CASE WHEN p.watched_seconds < 0.9 * l.duration_sec THEN 'watched < 90%' ELSE 'duration mismatch' END AS why
  FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id JOIN users u ON u.id = p.user_id
  WHERE p.completed = 1 AND l.type = 'video' AND l.duration_sec > 0
    AND (p.watched_seconds < 0.9 * l.duration_sec OR (p.duration > 0 AND p.duration <> l.duration_sec))
  ORDER BY p.completed_at DESC`).all());
```

To act on a row, reset that learner's lesson with a bound-parameter `UPDATE lesson_progress SET completed = 0,
completed_at = NULL WHERE user_id = ? AND lesson_id = ?` after a backup (section 5); course progress recalculates on
the learner's next change, and an issued certificate is not withdrawn by this.

## 11b. Upgrading to 1.3.0 (Sprint 3)

Take a backup first (section 5). The new tables and columns are created by idempotent migrations at start-up; there
is nothing to run for them. Only the demo videos below need a manual step on an existing database.

### New tables and columns
- Tables: `paths`, `path_courses`, `path_assignments`, `path_certificates` (learning paths and path certificates).
- Columns: `quizzes.draw_count` (default 0 = every question) and `quiz_attempts.question_ids` (NULL for old attempts).
- Existing quizzes and attempts behave as before until staff set **Questions per attempt**.
- **Backup and restore are unaffected:** `VACUUM INTO` copies every table, so the new ones are in each archive, and
  `scripts/restore.sh` needs no change. A 1.3.0 backup restored under 1.2.0 is readable (the old code ignores the new
  tables), but path certificates and draws are then invisible; use the data-restore rollback in section 7 only with a
  pre-upgrade backup.
- Deleting a user removes their path certificates together with their course certificates (cascade).

### Demo videos moved to `public/demo` (LMS-42)
A fresh 1.3.0 database seeds four self-hosted clips (`/demo/hazards.mp4`, `ppe.mp4`, `fire-evacuation.mp4`,
`active-listening.mp4`), so the demo contacts no third-party host. A database seeded by 1.2.0 or earlier still has
the Google sample URLs on its four demo lessons, so those learners' browsers contact `commondatastorage.googleapis.com`.
The seed never runs on a non-empty database, so update the rows once. The image already contains `public/demo`
(the Dockerfile copies all of `public/`; the CI `docker` job does not yet check that the clips are served). Idempotent; run it with the section 8 snippet pattern:

```js
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.LMS_DB);
db.exec('PRAGMA busy_timeout = 5000');
const B = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/';
console.log('lessons updated:', db.prepare(`UPDATE lessons SET video_url = CASE video_url
  WHEN '${B}ForBiggerBlazes.mp4' THEN '/demo/hazards.mp4'
  WHEN '${B}ForBiggerEscapes.mp4' THEN '/demo/ppe.mp4'
  WHEN '${B}ForBiggerFun.mp4' THEN '/demo/fire-evacuation.mp4'
  WHEN '${B}ForBiggerJoyrides.mp4' THEN '/demo/active-listening.mp4'
  ELSE video_url END
  WHERE video_url IN ('${B}ForBiggerBlazes.mp4', '${B}ForBiggerEscapes.mp4', '${B}ForBiggerFun.mp4', '${B}ForBiggerJoyrides.mp4')`).run().changes);
```

The same statement without the `WHERE` line is equivalent (it rewrites other rows to themselves); the `WHERE` only
makes the count meaningful. Learner progress is untouched (it is keyed by lesson id). Then list any **remaining**
external video, attachment or thumbnail URLs (staff-entered links are legitimate, but each one makes learners'
browsers contact that host; relevant for the GDPR review of third-party embeds):

```js
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.LMS_DB);
db.exec('PRAGMA busy_timeout = 5000');
console.table(db.prepare(`
  SELECT 'lesson video' AS what, l.id, l.title, l.video_url AS url FROM lessons l
    WHERE l.video_url LIKE 'http://%' OR l.video_url LIKE 'https://%' OR l.video_url LIKE '//%'
  UNION ALL SELECT 'lesson attachment', l.id, l.title, l.attachment_url FROM lessons l
    WHERE l.attachment_url LIKE 'http://%' OR l.attachment_url LIKE 'https://%' OR l.attachment_url LIKE '//%'
  UNION ALL SELECT 'course thumbnail', c.id, c.title, c.thumbnail_url FROM courses c
    WHERE c.thumbnail_url LIKE 'http://%' OR c.thumbnail_url LIKE 'https://%' OR c.thumbnail_url LIKE '//%'
  ORDER BY 1, 2`).all());
```

An empty table means every media URL is same-origin (`/demo/...` or `/uploads/...`). Uploaded text lesson content
(markdown) can also contain links or images; this query does not scan it.

### Existing admin sessions and reset links
Nothing to do. From 1.3.0 an admin password change cancels that user's unused reset links; links issued earlier stay
valid until used or expired (24 h) unless the password is changed again.

## 11c. What the 1.3.0 startup does to existing data

On every start 1.3.0 runs three idempotent `UPDATE`s in `server/db.js` that reset **invalid** quiz settings to the column
defaults: `pass_mark` that is not an integer from 0 to 100 becomes 70, `max_attempts` not an integer from 0 to 1000
becomes 3, and `time_limit_min` not an integer from 0 to 1440 becomes 0. Valid rows are never touched, and nothing else
is rewritten: legacy lesson, attachment and course thumbnail URLs with bad schemes are **left as they are** (the UI
refuses to render them; replace them in the editor, and find external ones with the query in section 11b).
Each column that changed rows logs one warning at start-up, with a count and no values (a second start logs nothing):

```
Quiz settings: reset 2 quiz row(s) with an invalid pass_mark to the default
Quiz settings: reset 1 quiz row(s) with an invalid max_attempts to the default
Quiz settings: reset 1 quiz row(s) with an invalid time_limit_min to the default
```

Look for them with `docker compose logs lms | grep "Quiz settings: reset"` (defaults: 70, 3 and 0 = no limit).
Take a backup first (section 5). To preview the affected rows before upgrading, run (read-only):

```js
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.LMS_DB);
db.exec('PRAGMA busy_timeout = 5000');
console.table(db.prepare(`
  SELECT q.id AS quiz_id, q.title, m.course_id, q.pass_mark, q.max_attempts, q.time_limit_min,
         CASE WHEN typeof(q.pass_mark) <> 'integer' OR q.pass_mark NOT BETWEEN 0 AND 100 THEN 70 END AS pass_mark_becomes,
         CASE WHEN typeof(q.max_attempts) <> 'integer' OR q.max_attempts NOT BETWEEN 0 AND 1000 THEN 3 END AS max_attempts_becomes,
         CASE WHEN typeof(q.time_limit_min) <> 'integer' OR q.time_limit_min NOT BETWEEN 0 AND 1440 THEN 0 END AS time_limit_becomes
  FROM quizzes q JOIN modules m ON m.id = q.module_id
  WHERE typeof(q.pass_mark) <> 'integer' OR q.pass_mark NOT BETWEEN 0 AND 100
     OR typeof(q.max_attempts) <> 'integer' OR q.max_attempts NOT BETWEEN 0 AND 1000
     OR typeof(q.time_limit_min) <> 'integer' OR q.time_limit_min NOT BETWEEN 0 AND 1440
  ORDER BY q.id`).all());
```

An empty table means nothing will change. The `*_becomes` columns show the new value (blank = unchanged). If a row
should keep a special value, fix it to a valid one before upgrading. Rolling back to 1.2.0 does not restore the old
values; restore the pre-upgrade backup for that (section 7).
