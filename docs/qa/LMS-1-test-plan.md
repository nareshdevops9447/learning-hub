# LMS-1 test plan: Health endpoint, Docker image and CI pipeline

Owner: qa-engineer · Sprint 1 · Task T5

| AC | Test case | Type | Automated in / how verified |
|---|---|---|---|
| 1 | `GET /api/health` with no Authorization header returns 200 `{status:"ok", db:"ok"}` with `Cache-Control: no-store` | API | `test/health.test.js` "AC1: …" |
| 1 (neg) | Bad or expired bearer token is ignored (still 200; no auth involved) | API | `test/health.test.js` "health ignores a bad or expired Authorization header" |
| 1 (edge) | Trailing slash routes; POST/PUT/DELETE to `/api/health` give 404 | API | `test/health.test.js` "a trailing slash also routes…" |
| 1 (neg) | DB query throws → 503 `{status:"error", db:"error"}`, no stack logged per probe | API | `test/health.test.js` "when the DB query fails…" |
| 1 (regression) | e2e harness waits on `/api/health` 200 before running | e2e | `test/e2e/helpers.cjs` `waitForServer` |
| 2 | `docker compose up` → app on port 3000; `/api/health` 200 | Manual / CI | CI `docker` job (T8); **cannot run here: no Docker daemon** |
| 2 | Create data (enrol, upload), `docker compose down` (no `-v`), `up` again → data and uploads persist in `lms-data` / `lms-uploads` | Manual / stakeholder | Runbook steps; not verifiable in sandbox |
| 2 (neg) | Container runs as non-root `node`; `/app/data` and `/app/uploads` writable; image contains no `node_modules`, `test/`, `docs/`, `data.db` | Manual | `docker run --rm <img> id`, `ls -la /app`; `.dockerignore` review |
| 2 (edge) | HEALTHCHECK turns `unhealthy` when the server is stopped inside the container | Manual | `docker inspect --format '{{.State.Health.Status}}'` |
| 2 (static) | Compose file is valid | Static | `docker compose config -q` (devops, T3) |
| 3 | On push/PR, CI `test` job runs `npm test` on Node 22.x and lts/* | CI | `.github/workflows/ci.yml` review + first CI run |
| 3 (neg) | A deliberately failing test makes the job fail (red build) | CI | One-off check on a throwaway branch (stakeholder/devops) |
| 3 (ext) | CI `e2e` job runs `npm run e2e` and uploads artifacts on failure | CI | T8 |

## Exploratory
- `/api/health` must reveal nothing beyond up/down (no version, paths, DB file name).
- Hammer `/api/health` (e.g. 200 parallel requests): all 200, no log spam.

## Verification limits
AC2 can only be proven by the CI `docker` job or by the stakeholder: the Docker daemon is not running in this environment.
