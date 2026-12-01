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
- `e2e`: on Node `22.x`, runs `npm install`, then `npx playwright install --with-deps chromium`, then `npm run e2e`. Output is tee'd to `e2e-output.log`, which is uploaded as the `e2e-output` artifact (kept 7 days) when the job fails. Any failing journey fails the build.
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
