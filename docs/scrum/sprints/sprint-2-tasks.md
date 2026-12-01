# Sprint 2: task breakdown (tech-lead)

Committed: **LMS-9 (2), LMS-8 (1), LMS-11 (2), LMS-10 (3), LMS-15 (1), LMS-14 (2), LMS-12 (2), LMS-13 (2, timebox) = 15 pts** (capacity 20). The tech lead raised LMS-10 (2 → 3) and LMS-12 (1 → 2); the reasons are in the stories' Estimate fields. The PO updates the header total.

Designs are in `docs/scrum/backlog.md` under each story's "Design notes (tech-lead)". UX notes: `docs/design/LMS-10-email-validation.md`, `docs/design/LMS-11-due-date-validation.md`. Drop candidate: LMS-12 (T7).

## Rules for every task
- **Dispatch header (retro item 5):** every instruction starts with `Task Tn · <owner agent> · <files>`. If the ID, owner or files don't match this board, stop and report back. Only touch the files listed for your task.
- **Evidence (retro item 2):** a "verified", "fixed" or "fails on…" claim quotes the exact command and its output, or names the test. For CI, a red-path run counts; reading YAML does not.
- **Temp servers (retro item 6):** start them only with `trap 'kill $PID' EXIT` or through the e2e harness. The Scrum Master checks for stray `server/server.js` processes at the end of each group.
- Never edit `test/api.test.js`. New tests go in new files. Each `test/*.test.js` runs in its own process with its own temp `LMS_DB`; create fresh users, never touch seeded accounts.
- No `npm install` / `npx playwright install` in the sandbox (ADR-0001 item 6). The only npm command allowed is T7's `npm install --package-lock-only --ignore-scripts`, which creates no `node_modules`.
- `npm test` is green at the end of every task. Tasks touching the UI also run `npm run e2e`.

## Tasks

| ID | Story | Owner | Files (exclusive within its group) | Depends on | Summary |
|---|---|---|---|---|---|
| T1 | LMS-9, LMS-8 | backend-developer | `server/server.js`, `test/users.test.js` (new), `test/sql-scope.test.js` (new) | — | `PUT /api/users/:id`: validate the password first, then one `tx()` for the field update, the hash + lock clear and `DELETE FROM sessions WHERE user_id = ? AND token <> ?`. Bind the manager scope in `GET /api/dashboard` and `GET /api/reports/courses/:id`. API tests LMS-9 AC1-5, AC7; LMS-8 static source check + scope tests. |
| T2 | LMS-11, LMS-10 | backend-developer (same agent, after T1) | `server/server.js`, `server/db.js`, `test/users.test.js`, `test/enrollments.test.js` (new) | T1 | `isIsoDate` + 400 in `POST /api/enrollments` before any write. `normEmail` + `INVALID_EMAIL` in register and `POST /api/users`; trimmed login lookup; UNIQUE race → 409; `emailHint` guard. Collision-safe trim migration in `db.js`. API tests for every listed value, plus the migration's idempotency and collision case. |
| T3 | LMS-11, LMS-10 | frontend-developer | `public/app.js`, `public/styles.css` | UX notes (done before G1); API contract from the design notes (not T2's code) | Shared `setFieldError(input, errId, msg)` helper (lifted from the reset page). `#assignForm`: linked labels, `#assignDueErr`, try/catch, inline 400, keep selection. Register form and `#uf`: `novalidate`, client regex + 254 limit on the trimmed value, `#authEmailErr` / `#ufEmailErr`, API 400 shown the same way. Everything through `esc()`. Browser check at 375px light/dark once T2 is in. |
| T4 | all | qa-engineer | `docs/qa/LMS-9-test-plan.md`, `docs/qa/LMS-8-test-plan.md`, `docs/qa/LMS-10-test-plan.md`, `docs/qa/LMS-11-test-plan.md`, `docs/qa/temp-servers.md` (new, retro item 6 pattern) | — | AC-to-test mapping with negative and edge cases. Report the demo-seed count of invalid stored due dates and untrimmed emails (queries in the design notes). |
| T5 | LMS-15 | devops-engineer | `.github/workflows/ci.yml`, `test/ci-config.test.js` (new) | — | `checkout@v6`, `setup-node@v6`, `upload-artifact@v6`. Guard test with the minimum-major table (checkout 5, setup-node 5, upload-artifact 6, cache 5). Red-path evidence: set one action to `@v4`, show the test failing, revert. |
| T6 | LMS-14 | devops-engineer (after T5) | `.github/workflows/ci.yml` | T5 | `e2e` job: version step, `actions/cache@v5` on `~/.cache/ms-playwright` keyed by `runner.os` + Playwright version, two install steps (full on miss, `install-deps` on hit) wrapped in the 3-attempt `retry` function. |
| T7 | LMS-12 | devops-engineer (after T6) | `.github/workflows/ci.yml`, `.github/dependabot.yml` (new), `package-lock.json` (new), `test/ci-config.test.js` | T6 | `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` (prove no `node_modules` was created), check `packages[""]`, commit. `e2e` job → `npm ci`. Dependabot: docker (ignore node semver-major), npm, github-actions, weekly. Extend the guard test (AC5). `package.json` and `Dockerfile` unchanged. |
| T8 | LMS-13 | tech-lead | `docs/adr/0004-third-party-video-lessons.md` (new) | — | Spike within the 2-point timebox; ADR status Proposed with sourced answers a-f, recommendation and revised LMS-4 estimate. Prototype stays in the scratchpad. |
| T9 | LMS-10, LMS-11 | qa-engineer | `test/e2e/validation.e2e.cjs` (new) | T2, T3 | LMS-10 AC6-7 and LMS-11 AC6-7: `getByLabel` for every touched field (retro item 8), `page.route` forcing the due-date 400, no API call on a client-side email error, 375px light/dark, a context with `timezoneId: 'America/Los_Angeles'`. Full `npm test` + `npm run e2e` regression. QA verdict per story. |
| T10 | LMS-10, LMS-11 | ux-designer | `docs/design/sprint-2-ux-review.md` (new) | T3 (review as soon as T3 lands, retro item 4) | UX review of the three touched forms at 375px light/dark; records the snapshot reviewed (retro item 3). |
| T11 | all build stories | tech-lead | `docs/scrum/sprints/sprint-2-review-tech.md` (new), `docs/adr/0001-dev-dependencies-for-testing.md` | per story: LMS-9/8 after T1; LMS-11/10 after T2+T3; LMS-15/14/12 after T5/T6/T7 | Code review per story on a frozen snapshot (time + `npm test`/`npm run e2e` counts). Confirm LMS-9 AC6 (single transaction) and LMS-12 AC7 (unfiltered `pull_request`). Amend ADR-0001 items 5 and 7 (lockfile committed, CI uses `npm ci`). Findings go back to the owner; only the fixer updates a finding's status, with evidence. |
| T12 | LMS-13 | backend-developer | none (findings returned in the hand-off; the tech lead applies them to the ADR) | T8 | Peer review of ADR-0004 (DoD #3 for the spike), focused on the heartbeat cap and server-trust questions (b, c, d). |
| T13 | LMS-13 | product-owner | `docs/scrum/backlog.md` | T8, T12 | LMS-13 AC5: update LMS-4 per the recommendation; raise trade-offs to the stakeholder as open questions. |
| T14 | all | devops-engineer | `README.md`, `CHANGELOG.md` | T7, T9, T11 fixes closed | README: email and due-date rules, `PUT /api/users/:id` password semantics, lockfile and `npm ci`, Dependabot. With stakeholder go-ahead: push `sprint-2`, open the PR, and collect the evidence runs (LMS-15 AC3; LMS-14 AC5 red-path branch, AC6 two green runs with a cache hit; LMS-12 AC6). Record every run URL and the ADR-0004 line in `CHANGELOG.md`. |

## Parallel groups

Hot files and their single owner per group: `server/server.js` (T1 then T2, one agent, serial), `public/app.js` + `styles.css` (T3), `.github/workflows/ci.yml` (T5 → T6 → T7, one agent, serial, order fixed by the PO), `test/users.test.js` (T1 → T2), `test/ci-config.test.js` (T5 → T7), `docs/scrum/backlog.md` (T13 only, after this planning edit).

| Group | Tracks running in parallel (tasks within a track are serial) | Notes |
|---|---|---|
| **G1: build** | A: T1 → T2 (backend) · B: T3 (frontend) · C: T5 → T6 → T7 (devops) · D: T4 (qa) · E: T8 (tech-lead) | No file is shared between tracks. T3 codes against the contract in the design notes; its final browser check waits for T2. T11 reviews start per story as soon as that story's tasks are Done. |
| **G2: verify** | T9 (qa) · T10 (ux) · T11 (tech-lead, finishing) · T12 (backend, ADR review) → T13 (PO) | Fixes go back to the owning task's agent and files (T1/T2 backend, T3 frontend, T5-T7 devops); no two fixers on one file at once. |
| **G3: release** | T14 (devops) | Needs the stakeholder to approve the push. The PR runs are the only evidence for LMS-15 AC3, LMS-14 AC5/AC6 and LMS-12 AC6. |

Then: PO acceptance, then the retro.

**Critical path:** T1 → T2 → T9 → T14. The CI track (T5-T7) is short but its evidence only exists after the T14 push. If time runs short, drop T7 (LMS-12): T5 and T6 still stand on their own.

## Verification limits in this environment
- `api.github.com` returns 403 through the sandbox proxy; action versions were checked against `raw.githubusercontent.com` (`action.yml` at each tag). Vendor docs for T8 may be blocked too; the ADR says "unknown" where that happens.
- The npm registry is reachable, so T7 can generate the lockfile, but nothing may be installed into the repo.
- No Docker daemon: the `docker` job is verified only by the CI run in T14.
