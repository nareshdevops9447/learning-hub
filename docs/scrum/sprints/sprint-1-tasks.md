# Sprint 1: task breakdown (tech-lead)

Committed: **LMS-1 (3), LMS-2 (5), LMS-7 (5), LMS-3 (5) = 18 pts** (capacity 20).

Designs are in `docs/scrum/backlog.md` under each story's "Design notes (tech-lead)". ADRs:
- `docs/adr/0001-dev-dependencies-for-testing.md`
- `docs/adr/0002-computed-notifications.md`
- `docs/adr/0003-account-lockout-and-reset-tokens.md`

UX specs: `docs/design/LMS-7-lockout-password-reset.md` and `docs/design/LMS-3-due-date-notifications.md`, already delivered. They are aligned with the API, except that the token pre-check is `POST /api/auth/reset/check` with a single 400 (see the LMS-7 design note).

## Rules for every task
- **Never edit `test/api.test.js`.** New API tests go in new files.
- `npm test` must be green at the end of every group. Each `test/*.test.js` file runs in its own process with its own temp `LMS_DB`.
- **`test/e2e/helpers.cjs` is owned by T4.** Later e2e tasks import it. If they need a helper, they define it locally in their own spec file.
- **Do not run `npm install`, `npm install playwright` or `npx playwright install`.** Playwright and Chromium are pre-installed globally (ADR-0001).
- The Docker CLI and compose v5 are installed, but **the daemon is not running**. Devops can run `docker compose config -q` but cannot build or run images. Report the steps you could not verify.
- External hosts are blocked by the sandbox proxy (the seed video host returns 403). E2E must intercept those URLs and not depend on the network.

## Tasks

| ID | Story | Owner | Files (exclusive within its group) | Depends on | Summary |
|---|---|---|---|---|---|
| T1 | LMS-7 | backend-developer | `server/db.js`, `server/server.js`, `test/auth.test.js` (new) | — | Migrations (`addColumn` helper; `failed_logins`, `locked_until`; `password_resets`). Login lockout logic (423 + `locked_until`). `publicUser` strips the lock fields. `GET /api/users` adds `locked` and `locked_until`. New endpoints: `POST /api/users/:id/unlock`, `POST /api/users/:id/reset-link`, `POST /api/auth/reset/check`, `POST /api/auth/reset`. API tests for AC1–14. |
| T2 | LMS-3 | backend-developer (second instance) | `server/notifications.js` (new), `test/notifications.test.js` (new) | — | `getNotifications(user)` per the design SQL (bound params; published courses only; managers' active direct reports only; sort plus tiebreak). Unit tests call the function directly. Seed data goes in via `db` imported after setting `LMS_DB`. Covers AC1–4 and AC6 (complete the course through `recomputeProgress`, or by setting `completed_at`). |
| T3 | LMS-1 | devops-engineer | `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.github/workflows/ci.yml` (test job only), `docs/ops/runbook.md` | — | Image per the design (node:22-alpine, non-root, no npm install, `/app/data` + `/app/uploads` chowned, HEALTHCHECK on `/api/health`). Compose with named volumes and Caddy under a profile. CI `test` job (Node 22 + lts). Runbook: deploy, volumes, backup (`VACUUM INTO`), restore, `PUBLIC_URL`. Verify with `docker compose config -q`. |
| T4 | LMS-2 | qa-engineer | `package.json`, `test/e2e/helpers.cjs`, `test/e2e/journeys.e2e.cjs`, `test/e2e/fixtures/sample.mp4`, `docs/qa/LMS-2-test-plan.md` | — | `devDependencies.playwright: "1.63.0"` and the `e2e` script (ADR-0001). The harness: free port, temp DB, `pageerror`/console-error collectors, and a wait for `/api/health` with a fallback to `/api/me`. The 8 journeys of AC1. The video fixture (about 16 s, made with `/usr/bin/ffmpeg`) is served through `page.route` for `commondatastorage.googleapis.com`. The journeys run against the current UI. |
| T5 | all | qa-engineer | `docs/qa/LMS-1-test-plan.md`, `docs/qa/LMS-7-test-plan.md`, `docs/qa/LMS-3-test-plan.md` | — | Test plans mapping each acceptance criterion to test cases, with negative and edge cases. The same agent can run T5 serially after T4. |
| T6 | LMS-1, LMS-3 | backend-developer | `server/server.js`, `test/health.test.js` (new), `test/notifications.test.js` | T1, T2 | Add `GET /api/health` (200 ok, 503 on DB error). Wire `GET /api/notifications` (`auth`) to `getNotifications`. Add HTTP tests: health 200 without auth, notifications 401, shape `{count, items}`, a manager vs a non-manager. |
| T7 | LMS-7 | frontend-developer | `public/app.js`, `public/styles.css` | T1 (contract), UX spec | Login: forgot-password hint and the 423 message with "about N minutes". Public bare route `/reset/:token`: format check, `POST /api/auth/reset/check` on load, two password fields, client validation, success and invalid states. People page: Locked badge with tooltip, Unlock, and the "Create reset link" dialog with Copy and clipboard fallback, plus the inactive-user warning. Everything goes through `esc()`. Check at 375px in light and dark. |
| T8 | LMS-1, LMS-2 | devops-engineer | `.github/workflows/ci.yml` | T3, T4 | Add the `e2e` job (`npm install --no-audit --no-fund`, `npx playwright install --with-deps chromium`, `npm run e2e`, upload artifacts on failure). Add an optional `docker` job: build, run, curl `/api/health`. CI is the only place that can verify LMS-1 AC2. |
| T9 | LMS-3 | frontend-developer | `public/app.js`, `public/styles.css` | T6, T7 | Bell in the sidebar and in the mobile topbar (`.bell-btn` / `.bell-count`, no duplicate ids). Non-blocking fetch after `shell()`. Panel with sections, status text, links, empty and error states. Close on Escape, outside click and route change, per the UX spec. |
| T10 | LMS-7 | qa-engineer | `test/e2e/auth.e2e.cjs` (new) | T4, T7 | E2E for AC15–17: lock a fresh user through the UI and see the 423 message; admin Unlock; Create reset link, then copy, then open the link in a new context, then reset, then log in. Mismatch error without an API call; invalid link state. Rerun `journeys.e2e.cjs`. |
| T12 | all | devops-engineer | `README.md` | T1, T6, T8 | README: health endpoint, Docker/compose usage and volumes, `npm run e2e`, `PUBLIC_URL` env var, lockout/reset feature and API, notifications feature and API, ADR links. Update the architecture section (`server/notifications.js`, `test/` layout, devDependency note). |
| T11 | LMS-3 | qa-engineer | `test/e2e/notifications.e2e.cjs` (new) | T4, T9 | E2E for AC7–8. As admin, set relative due dates through the API. Check the badge count and `9+`, the panel items and links, the team item for the manager, and the empty state. Test at 375px. Full e2e and `npm test` regression. |

`CHANGELOG.md` is written by devops at release (run-sprint step 7). It is not a task here.

## Parallel groups

No two tasks in the same group touch the same file. The shared hot files are `server/server.js`, `public/app.js`, `public/styles.css`, `package.json`, `README.md`, `.github/workflows/ci.yml` and `test/notifications.test.js`.

| Group | Tasks in parallel | Hot files and their single owner in this group |
|---|---|---|
| **G1** | T1, T2, T3, T4 (+T5, same qa agent after T4) | `server/server.js` and `server/db.js`: T1. `test/notifications.test.js`: T2. `ci.yml`: T3. `package.json`: T4. |
| **G2** | T6, T7, T8 | `server/server.js`: T6. `public/app.js` and `styles.css`: T7. `ci.yml`: T8. |
| **G3** | T9, T10, T12 | `public/app.js` and `styles.css`: T9. `README.md`: T12. T10 writes only its new spec file. |
| **G4** | T11 | — |

Then: tech-lead code review, then the full QA regression (`npm test` + `npm run e2e`), then the UX review, then PO acceptance, then the CHANGELOG, then the retro.

**Critical path:** T1, then T7, then T9, then T11. LMS-3 is the drop candidate. If time runs short, drop T9 and T11 and leave the T2 and T6 backend in place, unused but harmless.

## Verification limits in this environment
- No Docker daemon: LMS-1 AC2 (`docker compose up`, volumes persist) can only be verified by the CI `docker` job or by the stakeholder.
- Playwright and Chromium are global only. Version 1.63.0 is pinned to match.
- No outbound access to the seed video host; the e2e suite uses the fixture through interception.
