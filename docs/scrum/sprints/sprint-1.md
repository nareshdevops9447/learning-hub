# Sprint 1: iteration 1 (2026-11-30, closed 2026-11-30)
**Goal:** Make Learning Hub safe to release: every change is built, containerised and regression-tested automatically, accounts are protected by lockout and admin-issued password resets, and learners and managers are warned in-app before compliance training goes overdue.
**Capacity:** 20 pts · **Committed:** 18 pts · **Accepted:** 15 pts (18 once the LMS-1 conditions are met)
**Plan approved by:** stakeholder (pre-approved, 2026-11-30) · **Drop candidate if short:** LMS-3 (drop T9 and T11, keep the T2/T6 backend)

## Sprint backlog
| Story | Title | Pts | Status |
|---|---|---|---|
| LMS-1 | Health endpoint, Docker image and CI pipeline | 3 | Accepted with conditions (AC2, AC3 unverified: no Docker daemon, no GitHub runner). Points not burned. |
| LMS-2 | Browser end-to-end regression suite | 5 | Done (accepted) |
| LMS-7 | Account lockout and admin-issued password reset | 5 | Done (accepted) |
| LMS-3 | Due-date reminders and overdue notifications | 5 | Done (accepted) |

### Definition of Ready check
| Story | Persona + benefit | G/W/T AC | Est. ≤ 8 | Design note | UX spec (if UI) | Open questions | Ready? |
|---|---|---|---|---|---|---|---|
| LMS-1 | yes (admin) | yes (3) | 3 | yes (backlog design notes) | n/a, no UI | none | Yes |
| LMS-2 | yes (team) | yes (3) | 5 | yes + ADR-0001 | n/a, test suite only | none | Yes |
| LMS-7 | yes (user, admin) | yes (17) | 5 | yes + ADR-0003 | yes, `docs/design/LMS-7-lockout-password-reset.md` | none (see Risk R3: one stale line in UX spec) | Yes |
| LMS-3 | yes (learner, manager) | yes (8) | 5 | yes + ADR-0002 | yes, `docs/design/LMS-3-due-date-notifications.md` | none | Yes |

The backlog still says "DoR: design note and UX spec to be attached at sprint planning" for LMS-7 and LMS-3. Both are now attached, so the condition is met (the PO may remove those lines).

## Tasks
Source: `docs/scrum/sprints/sprint-1-tasks.md` (tech-lead). Designs: backlog "Design notes (tech-lead)" per story.

| # | Task | Owner agent | Files | Depends on | Parallel group | Status |
|---|---|---|---|---|---|---|
| T1 | LMS-7 backend: migrations, lockout (423), unlock, reset-link, reset/check, reset; API tests AC1–14 | backend-developer | `server/db.js`, `server/server.js`, `test/auth.test.js` (new) | — | G1 | Done |
| T2 | LMS-3 `getNotifications(user)` + unit tests (AC1–4, AC6) | backend-developer (2nd instance) | `server/notifications.js` (new), `test/notifications.test.js` (new) | — | G1 | Done |
| T3 | LMS-1 Dockerfile, .dockerignore, compose, CI test job, runbook | devops-engineer | `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.github/workflows/ci.yml`, `docs/ops/runbook.md` | — | G1 | Done |
| T4 | LMS-2 Playwright harness, 8 journeys, video fixture, test plan | qa-engineer | `package.json`, `test/e2e/helpers.cjs`, `test/e2e/journeys.e2e.cjs`, `test/e2e/fixtures/sample.mp4`, `docs/qa/LMS-2-test-plan.md` | — | G1 | Done |
| T5 | Test plans for LMS-1, LMS-7, LMS-3 (serial after T4, same agent) | qa-engineer | `docs/qa/LMS-1-test-plan.md`, `docs/qa/LMS-7-test-plan.md`, `docs/qa/LMS-3-test-plan.md` | — (same agent as T4) | G1 | Done |
| T6 | `GET /api/health` + wire `GET /api/notifications`; HTTP tests | backend-developer | `server/server.js`, `test/health.test.js` (new), `test/notifications.test.js` | T1, T2 | G2 | Done |
| T7 | LMS-7 UI: login hint + 423, `/reset/:token` page, People lock/unlock/reset-link dialog | frontend-developer | `public/app.js`, `public/styles.css` | T1, UX spec | G2 | Done |
| T8 | CI `e2e` job + optional `docker` job | devops-engineer | `.github/workflows/ci.yml` | T3, T4 | G2 | Done |
| T9 | LMS-3 UI: bell (sidebar + topbar), panel, states | frontend-developer | `public/app.js`, `public/styles.css` | T6, T7 | G3 | Done |
| T10 | LMS-7 E2E (AC15–17); rerun journeys | qa-engineer | `test/e2e/auth.e2e.cjs` (new) | T4, T7 | G3 | Done |
| T12 | README: health, Docker, e2e, `PUBLIC_URL`, lockout/reset, notifications, ADR links | devops-engineer | `README.md` | T1, T6, T8 | G3 | Done |
| T11 | LMS-3 E2E (AC7–8) at 375px; full `npm test` + `npm run e2e` regression | qa-engineer | `test/e2e/notifications.e2e.cjs` (new) | T4, T9 | G4 | Done |

### Parallel groups (file-overlap check by Scrum Master)
| Group | Tasks | Edit-overlap within group? | Notes |
|---|---|---|---|
| G1 | T1, T2, T3, T4 (+T5 serial after T4) | **None** | Hot files each have one owner: `server/server.js` + `server/db.js` T1; `test/notifications.test.js` T2; `ci.yml` T3; `package.json` T4. See R1, R2. |
| G2 | T6, T7, T8 | **None** | `server/server.js` T6; `public/*` T7; `ci.yml` T8. All dependencies are in G1. |
| G3 | T9, T10, T12 | **None** | `public/*` T9; `README.md` T12; T10 writes only its new spec. See R4. |
| G4 | T11 | n/a | — |

Cross-group handovers (same file, serialised): `server/server.js` T1 → T6; `test/notifications.test.js` T2 → T6; `ci.yml` T3 → T8; `public/app.js`/`styles.css` T7 → T9. Every task's dependencies sit in an earlier group.

After G4: tech-lead code review → QA regression (`npm test` + `npm run e2e`) → UX review → PO acceptance → `CHANGELOG.md` (devops) → retro.
**Critical path:** T1 → T7 → T9 → T11.

## Risks
| # | Risk | Impact | Mitigation / owner |
|---|---|---|---|
| R1 | **Hidden overlap T2 ↔ T1 on `server/server.js`.** T2's summary allows completing a course "through `recomputeProgress`", but that function is private (not exported) in `server/server.js`, which T1 owns in G1. Exporting it means editing T1's file; importing `server.js` would also start the HTTP server. | Parallel-edit rule broken or flaky T2 tests | T2 must cover AC6 by setting `enrollments.completed_at` directly via `db`. T2 must not touch `server/server.js`. AC6 over HTTP is covered later by T6/T11. (backend-developer, tech-lead) |
| R2 | Runtime (read) coupling in G1: T2 imports `server/db.js` and T4's journeys run `server/server.js` while T1 is editing both. No file edit conflict, but tests run mid-edit may fail transiently. | False failures during G1 | Treat failures before T1 finishes as non-blocking; `npm test` and `journeys.e2e.cjs` must be rerun green at the end of G1. (qa-engineer) |
| R3 | `docs/design/LMS-7-lockout-password-reset.md` (API assumptions) still mentions `GET /api/auth/reset/:token` and "no pre-check endpoint". The agreed contract is `POST /api/auth/reset/check` with a single 400 (backlog design note, ADR-0003 §6). | T7 could build the wrong call and leak tokens into URL paths | T7 follows the backlog design note; ux-designer to correct the line before G2 starts. |
| R4 | Runtime coupling in G3: T10 runs e2e against `public/app.js` while T9 edits it. | Flaky T10 run | T10's final run (including the journeys rerun) happens after T9 lands. |
| R5 | `/api/health` only arrives in T6 (G2), but T3's HEALTHCHECK and T4's harness use it in G1. | T4 harness | T4 uses the agreed `/api/me` fallback; T3 cannot run Docker anyway (R6). |
| R6 | No Docker daemon in the sandbox: LMS-1 AC2 can only be verified by the CI `docker` job (T8) or the stakeholder. | LMS-1 DoD verification | Report as unverified locally; stakeholder confirms. |
| R7 | Seed video host blocked (403); e2e must be offline-safe. | LMS-2 video journey | Local fixture + `page.route` interception (T4). |

## Stand-up log
### Day 1: 2026-11-30
- **Started (G1, in parallel):** T1 (backend-developer), T2 (backend-developer #2), T3 (devops-engineer), T4 then T5 (qa-engineer).
- **Done:** none yet. Baseline: only `test/api.test.js` exists; project is not a git repo, so progress is tracked in this file.
- **Blocked:** none.
- **Flags:** R1 (T2 must not use `recomputeProgress`/edit `server.js`), R3 (stale pre-check line in LMS-7 UX spec, fix before G2).
- **Next:** G2 (T6, T7, T8) starts once T1, T2, T3 and T4 are done and `npm test` is green.

### Sprint close: 2026-11-30
- **Done:** all 12 tasks (T1 to T12). Groups ran G1 → G2 → G3 → G4 as planned. No task was dropped; LMS-3 (the drop candidate) was delivered in full.
- **After G4:** tech-lead review (0 Blocker, 2 Major: M1 fixed by devops, M2 closed by T11) → QA regression → UX review (5 Major, all fixed) → PO acceptance → CHANGELOG 1.1.0 (devops).
- **Bugs:** BUG-1 (Major, pre-existing appraisal draft-rating leak, found by the LMS-2 journeys) fixed, plus 2 related leaks in the same code path (detail view and PUT response). No open Critical or Major bugs.
- **Risks closed:** R1 (T2 set `completed_at` via `db`, no edit to `server.js`), R2/R4 (final runs green after every group), R3 (UX spec line corrected before G2), R5 (`/api/health` landed in T6), R7 (offline fixture + `page.route`). **R6 still open:** LMS-1 AC2/AC3 need a real Docker daemon and GitHub runner.
- **Scope change:** none from the PO. Extra work inside the sprint came only from review findings on sprint code (tech-lead m1/m2, UX M1 to M5) and BUG-1; all of it stayed in files the sprint already owned.
- **Process incidents:** (1) one risk instruction meant for T2 was sent to T1, corrected within the same group, no file damage; (2) a stray temp test server was left running by an agent (stopped, none running at close); (3) the tech review doc went stale mid-flight (M2 "missing" file was being written at the time); (4) custom agents could not be loaded as subagent types, so each role ran as a general agent reading its role file. See the retro.

## Review
**Date:** 2026-11-30 · **PO:** product-owner (verdicts in `docs/scrum/backlog.md`, "Sprint 1 review") · **Stakeholder:** human

### Evidence
| Check | Result |
|---|---|
| `npm test` | **45/45** pass (`api`, `auth`, `health`, `notifications`, `appraisals`) |
| `npm run e2e` | **28/28** pass (journeys 11, auth 9, notifications 8), headless Chromium, temp DB, offline |
| Tech-lead review (`docs/scrum/sprints/sprint-1-review-tech.md`) | 0 Blocker · 2 Major, both closed (M1 CI pipefail fixed; M2 closed by T11) · 9 Minor: 6 fixed/accepted, 3 moved to backlog (LMS-8, LMS-9, LMS-10) |
| UX review (`docs/design/sprint-1-ux-review.md`) | 0 Blocker · 5 Major, all fixed (3 CSS by UX, M2 labels and M5 due-date timezone by frontend) · 375px light/dark checked |
| QA (`docs/qa/bugs.md`, `docs/qa/LMS-*-test-plan.md`) | "Ready for PO acceptance" for LMS-2, LMS-7, LMS-3. BUG-1 (Major) fixed with a regression test. No open Critical/Major bugs |
| Docs (DoD #6) | README updated (health, Docker, e2e, `PUBLIC_URL`, lockout/reset, notifications, pinned image tag); ADR-0001..0003; `CHANGELOG.md` 1.1.0 final (no "release candidate", no stale e2e known issue) |
| Docker / CI | Reviewed statically only. `docker compose config -q` passes. Never built or run: no Docker daemon, project is not yet a git repo with a GitHub remote |

### Stories and verdicts
| Story | Pts | DoD | PO verdict | Points burned |
|---|---|---|---|---|
| LMS-2 Browser e2e regression suite | 5 | Met | **Accepted** | 5 |
| LMS-7 Account lockout and admin-issued reset | 5 | Met | **Accepted** | 5 |
| LMS-3 Due-date reminders and overdue notifications | 5 | Met | **Accepted** | 5 |
| LMS-1 Health endpoint, Docker image and CI | 3 | #1/#2 not met for AC2, AC3 (unverified) | **Accepted with conditions**: AC1 met; AC2, AC3 pending the first real CI run | 0 (3 when conditions met) |

**Velocity:** 15 accepted of 18 committed (83%). It becomes 18 once LMS-1 is confirmed. LMS-1 conditions (backlog): (1) first GitHub Actions run green for `test` x2, `e2e`, `docker`; (2) a deliberate red build fails CI; (3) README image line = pinned Dockerfile tag (**done**); (4) CHANGELOG known-issue line updated with the result. LMS-1 carries over to Sprint 2 at ~0 pts of new work.

**New backlog items from this sprint (PO):** LMS-9 (admin password change revokes sessions, tech m4), LMS-8 (bind manager scope in SQL, m3), LMS-11 (validate due dates), LMS-10 (validate email, m8), LMS-12 (Dependabot + lockfile, m9), LMS-13 (YouTube/Vimeo spike). Proposed Sprint 2 goal is in the backlog.

### Demo script (stakeholder)
Prerequisites: Node 22.13 or later. Playwright 1.63.0 and Chromium must be available for step 7 (they are pre-installed in the dev sandbox; elsewhere run `npm install` then `npx playwright install chromium`). Use a throwaway DB so `data.db` is untouched.

**1. Start the app and check health (LMS-1 AC1)**
```bash
cd /home/user/lms
LMS_DB=/tmp/demo.db PORT=3000 npm start          # seeds demo data on first start
curl -s http://localhost:3000/api/health          # {"status":"ok","db":"ok"}  (no login needed)
```
Demo logins: `admin@lms.local` / `admin123` · `manager@lms.local` / `manager123` · `learner@lms.local` / `learner123` (Leo Learner) · `lina@lms.local` / `learner123` (Lina Lee, reports to Maya Manager).

**2. Sign-in page (LMS-7 AC15)**
1. Open http://localhost:3000. Note the hint "Forgot your password? Ask your administrator for a reset link."
2. Enter `lina@lms.local` with a wrong password once: red "Invalid email or password"; the password field clears and gets focus.

**3. Lock a user (LMS-7 AC1–3, AC15)**
1. Enter `lina@lms.local` with a wrong password 4 more times (5 in total).
2. Now enter the **correct** password `learner123`: amber message "Account locked. Try again later or ask your administrator to reset your password." plus "You can try again in about 15 minutes." (or 14, rounded from the lock expiry)
   - Same via API: `for i in 1 2 3 4 5; do curl -s -o /dev/null -w "%{http_code} " -H 'Content-Type: application/json' -d '{"email":"lina@lms.local","password":"x"}' http://localhost:3000/api/auth/login; done` → `401 401 401 401 401`, then the correct password → `423`.

**4. Unlock and reset link as admin (LMS-7 AC4–14, AC16–17)**
1. Sign in as `admin@lms.local` / `admin123`. Sidebar **Manage → People**.
2. Lina Lee's row shows **Active** and a red **Locked** badge (hover: "Locked until HH:MM"). Click **Unlock**: the badge disappears.
3. Click **Create reset link** on Lina's row. The dialog shows the link (`http://localhost:3000/#/reset/<64 hex chars>`) and "Expires <date, time> (in 24 hours)". Click **Copy link** ("Copied ✓"), then **Done**.
4. Open the copied link in a private/incognito window. The page shows "l•••@lms.local" and the expiry.
5. Type `newpass1` and `newpass2`: inline "Passwords don't match." (no request is sent). Fix both to `newpass1`, submit: "Password updated" and a **Sign in** button. The token is gone from the address bar.
6. Sign in as `lina@lms.local` / `newpass1`: works. Open the same reset link again: "Link not valid" (single use).

**5. Notifications bell (LMS-3 AC1–8)**
1. As admin: **Manage → Progress reports**, open **Effective Communication**, expand **Assign learners**, select **Lina Lee**, set **Due date** to yesterday, click **Assign course**.
2. Optional "due soon" item: assign another course (or set via API) with a due date 1–3 days from today.
3. Sign in as `lina@lms.local` / `newpass1`. The bell in the sidebar shows a red badge **1**. Click it: "Effective Communication · Overdue · Due <date>"; the link opens the course. Press **Esc**: the panel closes and focus returns to the bell. The course card shows the same due date as the bell (UX M5 fix).
4. Sign in as `manager@lms.local` / `manager123`. The bell lists **Your team**: "Lina Lee · Effective Communication · Overdue"; the link opens Lina's transcript.
5. Sign in as admin: the bell says "You're all caught up" (no badge).
6. Narrow the window to 375px (or DevTools device mode): the bell moves to the top bar, the panel fits the screen, and People/Reports tables scroll inside their card with no sideways page scroll. Toggle OS dark mode: same result.

**6. Unit/API regression**
```bash
npm test          # expect: tests 45, pass 45, fail 0
```

**7. Browser e2e regression (LMS-2)**
```bash
npm run e2e       # expect: tests 28, pass 28, fail 0 (journeys 11, auth 9, notifications 8)
```
Runs headless Chromium against its own server on a free port with a temp DB; it does not touch `data.db` and needs no network (the video lesson uses `test/e2e/fixtures/sample.mp4`).

**8. Not demoable here (LMS-1 AC2/AC3):** `docker compose up -d --build` and the GitHub Actions run. Needs a machine with a Docker daemon and the repo pushed to GitHub (Sprint 2 action item). Stop the demo server with Ctrl+C and `rm -f /tmp/demo.db*`.

## Burndown
| Day | Date | Remaining pts | Done this day | Note |
|---|---|---|---|---|
| 0 | 2026-11-30 (start) | 18 | — | Committed 18 / capacity 20 |
| 1 | 2026-11-30 | 18 | 0 | G1 started; no story Done yet (points burn only at PO acceptance) |
| 1 | 2026-11-30 (G1–G4 built) | 18 | 0 | All 12 tasks Done; reviews and fixes in progress |
| Close | 2026-11-30 (review) | **3** | 15 | LMS-2, LMS-7, LMS-3 accepted. LMS-1 (3) accepted with conditions, carried over |

Ideal line: 18 → 0. Actual: 18 → 3. The whole sprint ran in one working day, so the line is flat until PO acceptance and then drops in one step; the 3 remaining points are verification evidence, not unbuilt work.
