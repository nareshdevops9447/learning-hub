# Sprint 1: tech-lead code review

- **Reviewer:** tech-lead · **Date:** 2026-11-30
- **Scope:** LMS-1, LMS-2, LMS-7, LMS-3 and BUG-1. Files: `server/server.js`, `server/db.js`, `server/notifications.js`, `public/app.js`, `public/styles.css`, `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.github/workflows/ci.yml`, `scripts/backup.sh`, `scripts/restore.sh`, `package.json`, `test/*.test.js`, `test/e2e/*.cjs`.
- **Checked against:** the ACs and design notes in `docs/scrum/backlog.md`, ADR-0001 to ADR-0003, and `CLAUDE.md`.

## Results
- `npm test`: **45/45 pass**, before and after my fixes.
- `npm run e2e`: **20/20 pass** (auth + journeys). I ran it once, before QA's current edits.
- `scripts/backup.sh` → `scripts/restore.sh` round trip against a running server on a temp DB: OK. The archive holds `data.db` and `uploads/`, the restored DB has 5 users and the uploads were restored.
- Docker image and compose: reviewed statically only. There is no Docker daemon here; the CI `docker` job proves LMS-1 AC2.

**Totals:** 0 Blocker · 2 Major (both open, owners below) · 9 Minor (2 fixed by me, 7 open or accepted).

## Verdict by area
- **Lockout (LMS-7 AC1–7)** — matches ADR-0003. `server/server.js:182-202`:
  - The 423 is returned before scrypt runs and does not extend the lock.
  - An expired lock is reset before a new count starts.
  - The counter and the lock are set in one atomic `UPDATE … CASE`.
  - Unknown and inactive emails get 401 and write nothing.
  - **Race:** the handler body after `readJson` is fully synchronous (`node:sqlite` plus `scryptSync`), so login requests cannot interleave in one process. The atomic UPDATE also covers this in any case.
  - `publicUser()` strips `password_hash`, `failed_logins` and `locked_until`, and is used in `authenticate()`, login, register and `POST /api/users`.
- **Reset tokens (AC8–14)** — correct:
  - Tokens are 32 bytes from `crypto.randomBytes`. Only `sha256` is stored, in a UNIQUE column, and lookup is by hash, so no secret is compared in code.
  - The format is checked with `/^[0-9a-f]{64}$/` before any DB call.
  - Newest link wins: a delete and an insert run in one `tx()`.
  - Single use: `UPDATE … WHERE used_at IS NULL` must report `changes === 1` inside the same transaction as the password change, the lock clear and `DELETE FROM sessions`. A test covers a concurrent double-submit.
  - Tokens travel only in JSON bodies and the URL fragment, never in a URL path. The server has no request logging, and `console.error` fires only on non-HTTP errors and never includes bodies.
  - `/reset/check` returns one uniform 400 and is read-only.
- **Session revocation** — a reset deletes all of the user's sessions (AC11, tested). Deactivation is enforced on each request by `authenticate()` (`u.active = 1`).
- **Migrations** — `addColumn()` checks `PRAGMA table_info`; the new table and index use `IF NOT EXISTS`; they run before `seed()`. A test re-imports `db.js` on an existing DB.
- **Notifications (LMS-3)** — the SQL matches the design. Both queries use bound `user.id`. Team items are returned only for `role === 'manager'`, only for active direct reports and only for published courses. The sort is deterministic. The route requires `auth`.
- **BUG-1** — `hideManagerDraft()` (`server/server.js:611`) is applied to the list, the detail view and the PUT response. It masks drafts for the employee only, while the status is not completed or acknowledged. It is covered by `test/appraisals.test.js`.
- **Health (LMS-1 AC1)** — no auth, `SELECT 1`, returns 503 without logging a stack, and is uncached.
- **XSS** — all new UI escapes its values:
  - Bell and panel: titles, names, initials, unparseable dates and `encodeURIComponent` hrefs.
  - People: badge tooltip and `aria-label`s.
  - Reset dialog: the name goes through `esc()` and the URL is set via `textarea.value`.
  - Reset page: `email_hint` goes through `esc()`.
  - Login: 423 and 401 messages go through `esc()`.
  - E2E covers a user name containing HTML.
- **SQL** — every new statement is parameterised. The `addColumn` interpolation uses code constants only. One pre-existing concatenation in a route changed this sprint has been fixed (see m1).
- **Docker** — correct:
  - Runs as non-root `USER node`. The app code is root-owned and read-only to that user. `/app/data` and `/app/uploads` are chowned in the image so named volumes inherit the ownership.
  - No `npm install`, so devDependencies cannot reach the image.
  - `.dockerignore` excludes `.env*`, DBs, `.git`, `.claude`, `docs` and `test`.
  - There are no secrets in the image or in compose. `PUBLIC_URL` defaults to empty, which falls back to the `Host` header.
  - The healthcheck uses Node's `fetch`. `init: true` is set.
- **CI** — the `test` matrix (22.x, lts/*) and the `docker` job (health check plus a persistence check across `down`/`up`) are correct. **The `e2e` job does not fail when e2e fails** (see M1).

## Findings

### Blocker
None.

### Major
| # | File:line | Finding | Fix | Owner | Status |
|---|---|---|---|---|---|
| M1 | `.github/workflows/ci.yml:49` | `run: npm run e2e 2>&1 \| tee e2e-output.log` has no `shell:` set, so GitHub runs it with `bash -e {0}` **without `pipefail`**. The step's exit code is `tee`'s (0), so a failing e2e run turns CI **green**. This breaks DoD #2 and the LMS-1/LMS-2 "build fails on any test failure" intent. | Add `shell: bash` to that step, which makes GitHub use `-eo pipefail`. Alternatively, start the command with `set -o pipefail;`. | devops-engineer | **Fixed (devops)**: `defaults: run: shell: bash` at workflow level plus `shell: bash` on the e2e step. Every piped step (tee, curl\|jq, curl\|cmp) now runs with pipefail. |
| M2 | `test/e2e/notifications.e2e.cjs` (missing) | LMS-3 AC7/AC8 (bell badge and `9+`, panel items and links, team item, empty state, 375px) have no e2e coverage yet. Task T11 is planned but the file does not exist. DoD #1 and #2 are not met for LMS-3 until it lands. The UI code itself reviews clean. | Write T11 as planned in `docs/qa/LMS-3-test-plan.md`. | qa-engineer | **Open** (in progress per orchestrator) |

### Minor
| # | File:line | Finding | Fix | Owner | Status |
|---|---|---|---|---|---|
| m1 | `server/server.js:511-515` | `GET /api/users` (changed this sprint) built the manager scope by string concatenation (`'WHERE u.manager_id = ' + Number(id)`). It was safe because of `Number()`, but it broke the "always bound parameters" rule. | Changed to `WHERE u.manager_id = ?` with `req.user.id` bound. | tech-lead | **Fixed** |
| m2 | `server/server.js:35-43` | `readJson` accepted any JSON value. A body of `null` (or `"x"`, `[]`) made `POST /api/auth/login` throw a TypeError on destructuring, which returned 500 and logged a stack. It reproduced as `curl -d null /api/auth/login` returning 500. This affected every route. | `readJson` now returns 400 `Invalid JSON` for any non-object body. No route takes an array body; I checked all callers. | tech-lead | **Fixed** |
| m3 | `server/server.js:256`, `:580` | Pre-existing, not changed this sprint: the dashboard and course-report manager scopes still concatenate `Number(id)` into SQL. Safe, but inconsistent with the rule. | Bind the parameter as in m1. | backend-developer | Open (follow-up) |
| m4 | `server/server.js:532` | `PUT /api/users/:id` with `password` neither revokes sessions nor clears the lock. This was already logged in ADR-0003 as a follow-up. | In the same statement, set `failed_logins = 0, locked_until = NULL` and `DELETE FROM sessions WHERE user_id = ?` (except the admin's own current token). | backend-developer | Open (accepted follow-up) |
| m5 | `server/server.js:548` | When `PUBLIC_URL` is unset, the reset-link origin trusts the `Host` and `X-Forwarded-Proto` headers (host-header injection into a link only the admin sees). This is accepted in ADR-0003. | Set `PUBLIC_URL` in production and document it in the README and runbook. | devops-engineer | Accepted. **Fixed (devops)**: the README already covers it (Production notes and env table: "Set it in production"), and so does runbook §10. |
| m6 | `public/app.js:1087-1163` | After a successful reset, the used token stays in the URL bar and browser history (`#/reset/<token>`). It is single-use and already consumed, so the impact is low. | On success, `history.replaceState(null, '', '#/dashboard')` before rendering the success card. | frontend-developer | **Fixed (frontend)**: on success, and on the "Link not valid" state, the reset route calls `history.replaceState(null, '', '#/dashboard')`; the Sign in links re-run the router. Verified with Playwright. |
| m7 | `public/app.js:73` | Pre-existing: `decodeURIComponent` on route params sits outside the router's try/catch. A malformed `%` in the hash, for example `#/reset/%E0`, gives an unhandled rejection and a blank page. | Wrap the param decode in try/catch and fall back to the raw value, or move it inside the existing try. | frontend-developer | **Fixed (frontend)**: the param decode is in a try/catch and a malformed escape redirects to `#/dashboard`. Verified with Playwright (`#/course/%E0%A4%A`, `#/reset/%E0`). |
| m8 | `server/server.js:210` | `emailHint` assumes the email contains `@`. Emails are not validated on `POST /api/users`, so a malformed address gives an odd hint. The output is cosmetic and is escaped. | Validate the email format on user create (backlog candidate). | backend-developer | Open (follow-up) |
| m9 | `Dockerfile:4` | `node:22-alpine` is a floating tag, so rebuilds are not reproducible. | Pin a minor version (for example `node:22.x-alpine`) or a digest, and bump it with Dependabot. | devops-engineer | **Fixed (devops)**: pinned to `node:22.23.5-alpine3.24`, verified on Docker Hub. Dependabot not added yet. |

## Fixed by tech-lead in this review
1. `server/server.js` `GET /api/users`: the manager scope is now a bound parameter (m1).
2. `server/server.js` `readJson`: a non-object JSON body now returns 400 instead of 500 (m2).

After both fixes `npm test` is 45/45 green. I did not edit `README.md`, `test/e2e/*` or any devops file.

## Remaining before DoD #3 is met
- **M1** (devops-engineer): add `shell: bash` to the e2e step in `ci.yml`. **Fixed (devops).**
- **M2** (qa-engineer): land `test/e2e/notifications.e2e.cjs`, then run `npm run e2e` in full.
- Once both are closed, the tech-lead review has no open Blocker or Major findings. Every Minor finding can roll into the backlog.
