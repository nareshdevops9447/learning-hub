# Sprint 2: iteration 2 (2026-12-01 to 2026-12-21; closed 2026-12-21)
**Goal:** Close the security and data-quality gaps found in Sprint 1 (sessions revoked on every password change, validated emails and due dates, fully parameterised SQL, automated dependency updates), keep the now-proven CI pipeline reliable and supported (Node 24-ready actions, no flaky browser install), and find out whether YouTube/Vimeo lessons can keep the anti-skip rule.
**Capacity:** 20 pts · **Committed:** 19 pts (15 at planning after tech-lead re-estimates LMS-10 2 → 3, LMS-12 1 → 2; +4 mid-sprint: LMS-20 1 and LMS-16 3, see Scope changes)
**Outcome:** velocity **14 burned now, 19 once the CI conditions are met** (PO review below). Branch `sprint-2`, commit `f7b04df`.
**Plan approved by:** stakeholder (goal approved 2026-12-01) · **Branch:** `sprint-2` · **Drop candidate if short:** LMS-12 (drop T7; T5 and T6 stand on their own)

> **Discrepancy for the PO:** the backlog header (`docs/scrum/backlog.md` lines 18 and 21) still says "committed 13 points" with LMS-10 (2) and LMS-12 (1). The story entries and `sprint-2-tasks.md` say LMS-10 = 3 and LMS-12 = 2, total **15**. This board uses 15. The PO should update the header (and the "7 points of spare capacity" line, now 5). The LMS-10 and LMS-11 status lines also still say "UX note pending", but both UX notes exist (`docs/design/LMS-10-email-validation.md`, `docs/design/LMS-11-due-date-validation.md`).

## Stakeholder decisions (2026-12-01)
1. **Scope:** Sprint 2 is the hardening set below. Sprint 3 is features: LMS-4 (only if LMS-13 says go), LMS-6, LMS-5. Together Sprints 2 and 3 finish the backlog. The spare capacity is not used to pull Sprint 3 work forward.
2. **LMS-11:** due dates in the past are **allowed** (they show as overdue straight away). Only malformed or impossible dates get a 400.
3. **Delivery:** one branch and one PR per sprint (Sprint 2: `sprint-2`). The **stakeholder merges** the PR.
4. **LMS-12:** repo `nareshdevops9447/learning-hub`; Dependabot config is a file in the repo; the lockfile must keep `dependencies` empty (`playwright` is the only devDependency).
5. **LMS-14/15:** mitigation (retry plus cache) accepted without a root-cause analysis.

**Environment limit (PR creation):** this environment cannot open a PR (`gh` token invalid, GitHub API returns 403). At T14 the orchestrator gives the stakeholder a compare link (`sprint-2` against `main`) so the stakeholder opens the PR. The CI run URLs needed as evidence must come from the stakeholder or from pages readable without the API.

## Sprint backlog
| Story | Title | Pts | Status (PO verdict, 2026-12-21) |
|---|---|---|---|
| LMS-9 | Admin password change revokes the user's sessions and clears the lock | 2 | Accepted |
| LMS-8 | Bind the manager scope as a SQL parameter (dashboard, course report) | 1 | Accepted |
| LMS-11 | Validate due dates when assigning courses | 2 | Accepted |
| LMS-10 | Validate email format on registration and user create/edit | 3 | Accepted |
| LMS-15 | Move GitHub Actions to Node 24-compatible versions | 1 | Accepted with conditions (AC3 needs PR CI run) |
| LMS-14 | Make the Playwright browser install step in CI reliable | 2 | Accepted with conditions (AC5, AC6 need CI runs) |
| LMS-12 | Dependabot and a committed lockfile | 2 | Accepted with conditions (AC6 needs PR CI run) |
| LMS-13 | Spike: YouTube/Vimeo lessons and the anti-skip rule (timebox) | 2 | Accepted (on ADR-0004, status Proposed) |
| LMS-20 | Heartbeat burst bypasses the anti-skip cap (Critical, added mid-sprint) | 1 | Accepted |
| LMS-16 | Staff-set video duration, server-side only (added mid-sprint) | 3 (about 5 actual) | Accepted |
| **Total** | | **19** | **14 accepted, 5 with conditions** |

Also accepted, not in the commitment: BUG-3 (non-array `user_ids` returned 500 and wrote rows), found by QA on LMS-11.

### Definition of Ready check
| Story | Persona + benefit | G/W/T AC | Est. ≤ 8 | Design note | UX spec (if UI) | Open questions | Ready? |
|---|---|---|---|---|---|---|---|
| LMS-9 | yes | yes | 2 | yes (backlog) | n/a | none | Yes |
| LMS-8 | yes | yes | 1 | yes | n/a | none | Yes |
| LMS-11 | yes | yes | 2 | yes | yes, `docs/design/LMS-11-due-date-validation.md` | none (past dates decided) | Yes |
| LMS-10 | yes | yes | 3 | yes | yes, `docs/design/LMS-10-email-validation.md` | none | Yes |
| LMS-15 | yes | yes | 1 | yes | n/a | none | Yes |
| LMS-14 | yes | yes | 2 | yes | n/a | none (no-RCA decided) | Yes |
| LMS-12 | yes | yes | 2 | yes | n/a | none | Yes |
| LMS-13 | yes | yes | 2 (timebox) | yes | n/a | none | Yes |

## Tasks
Source: `docs/scrum/sprints/sprint-2-tasks.md` (tech-lead); task rules there (dispatch header, evidence, temp servers, no edits to `test/api.test.js`, no `npm install`) apply to every task.

| # | Task | Owner agent | Files | Depends on | Parallel group | Status |
|---|---|---|---|---|---|---|
| T1 | LMS-9 `PUT /api/users/:id` (one `tx()`, revoke other sessions, clear lock) + LMS-8 bound manager scope; API tests | backend-developer | `server/server.js`, `test/users.test.js` (new), `test/sql-scope.test.js` (new) | — | G1 track A | Done |
| T2 | LMS-11 `isIsoDate` + 400; LMS-10 `normEmail`, `INVALID_EMAIL`, trimmed login, 409 race, trim migration; API tests | backend-developer (same agent, after T1) | `server/server.js`, `server/db.js`, `test/users.test.js`, `test/enrollments.test.js` (new) | T1 | G1 track A | Done |
| T3 | LMS-11/10 UI: `setFieldError` helper, `#assignForm` inline 400, register + `#uf` email validation; browser check 375px light/dark | frontend-developer | `public/app.js`, `public/styles.css` | UX notes (done); API contract from design notes; final browser check needs T2 | G1 track B | Done |
| T4 | Test plans LMS-9/8/10/11, temp-server pattern doc, demo-seed counts | qa-engineer | `docs/qa/LMS-9-test-plan.md`, `docs/qa/LMS-8-test-plan.md`, `docs/qa/LMS-10-test-plan.md`, `docs/qa/LMS-11-test-plan.md`, `docs/qa/temp-servers.md` (new) | — | G1 track D | Done |
| T5 | LMS-15 actions to `@v6` + guard test, red-path evidence | devops-engineer | `.github/workflows/ci.yml`, `test/ci-config.test.js` (new) | — | G1 track C | Done |
| T6 | LMS-14 `e2e` job: Playwright cache + 3-attempt retry | devops-engineer (after T5) | `.github/workflows/ci.yml` | T5 | G1 track C | Done |
| T7 | LMS-12 lockfile (`--package-lock-only`), `npm ci`, Dependabot config, guard test extension | devops-engineer (after T6) | `.github/workflows/ci.yml`, `.github/dependabot.yml` (new), `package-lock.json` (new), `test/ci-config.test.js` | T6 | G1 track C | Done |
| T8 | LMS-13 spike, ADR-0004 (Proposed) | tech-lead | `docs/adr/0004-third-party-video-lessons.md` (new) | — | G1 track E | Done |
| T9 | LMS-10/11 e2e (`getByLabel`, forced 400, 375px light/dark, `America/Los_Angeles`); full regression; QA verdicts | qa-engineer | `test/e2e/validation.e2e.cjs` (new) | T2, T3 | G2 | Done |
| T10 | UX review of the three touched forms, 375px light/dark, snapshot recorded | ux-designer | `docs/design/sprint-2-ux-review.md` (new) | T3 | G2 (may start as soon as T3 lands) | Done |
| T11 | Code review per story on frozen snapshots; ADR-0001 items 5 and 7 amended | tech-lead | `docs/scrum/sprints/sprint-2-review-tech.md` (new), `docs/adr/0001-dev-dependencies-for-testing.md` | per story (LMS-9/8 after T1; LMS-11/10 after T2+T3; LMS-15/14/12 after T5/T6/T7) | G2 (may start in G1 per story) | Done |
| T12 | Peer review of ADR-0004 (questions b, c, d) | backend-developer | none (findings in hand-off) | T8 | G2 | Done |
| T13 | LMS-13 AC5: update LMS-4; raise trade-offs to stakeholder | product-owner | `docs/scrum/backlog.md` | T8, T12 | G2 | Done |
| T14 | README, CHANGELOG; push `sprint-2`, compare link to stakeholder, collect CI evidence runs | devops-engineer | `README.md`, `CHANGELOG.md` | T7, T9, T11 fixes closed; stakeholder go-ahead | G3 | Done (README, CHANGELOG 1.2.0, runbook §11, version 1.2.0; branch-push CI evidence only, no PR) |
| T15 | LMS-20 server: heartbeat credit capped by wall-clock time x 2.05 across any number of beats; API tests (added mid-sprint) | backend-developer | `server/server.js`, `test/video-integrity.test.js` (new) | T8, T12 | G2b | Done |
| T16 | LMS-16 server: staff-set `duration_sec` only, client duration ignored, fail closed at 0, 400 on save without a length (added mid-sprint) | backend-developer | `server/server.js`, `server/db.js`, `test/video-integrity.test.js` | T15 (same route, serial) | G2b | Done |
| T17 | LMS-16 UI: lesson editor Duration field (mm:ss, probe prefill), learner "no length set" notice | frontend-developer | `public/app.js`, `public/styles.css` | T16 | G2b | Done |
| T18 | CI review fixes m3/m4: `ci-retry.sh` script, guard tests | devops-engineer | `.github/workflows/ci.yml`, `.github/scripts/ci-retry.sh`, `test/ci-config.test.js` | T11 findings | G2b | Done |
| T19 | Second tech review of LMS-16/20 on snapshot `7315954` (0 Blocker, 1 Major: LMS-16 e2e missing) | tech-lead | `docs/scrum/sprints/sprint-2-review-tech.md` | T16, T17 | G3a | Done |
| T20 | QA: `test/e2e/video-integrity.e2e.cjs`; BUG-5 orphaned e2e servers fix with proof; LMS-20 AC4 flake fix | qa-engineer | `test/e2e/video-integrity.e2e.cjs`, `test/e2e/*` harness | T17 | G3a | Done |
| T21 | UX review of LMS-16 UI and re-check of LMS-10/11 forms (375px, light/dark) | ux-designer | `docs/design/sprint-2-ux-review.md` | T17 | G3a | Done |
| T22 | Fixes from the tech reviews (n1 to n4, m1, m3, m4; LMS-16 e2e Major closed by T20) and the T19 findings | backend-developer | `server/server.js`, `test/*.test.js` | T19 | G3b | Done |
| T23 | Fixes from the UX review (M1, M2, m4) | frontend-developer | `public/app.js`, `public/styles.css` | T21 | G3b | Done |
| T24 | BUG-4 fix (Duration typed while the video probe runs is kept) | frontend-developer | `public/app.js` | T20 | G3b | Done |
| T25 | PO acceptance and Sprint 2 review in the backlog | product-owner | `docs/scrum/backlog.md` | T19 to T24 | G4 | Done |
| T26 | Close the sprint: board, review, evidence, demo script, retro | scrum-master | `docs/scrum/sprints/sprint-2.md`, `docs/scrum/retros.md` | T25 | G4 | Done (this file) |

### Parallel groups (file-overlap check by Scrum Master)
| Group | Tracks | Edit-overlap within group? | Notes |
|---|---|---|---|
| G1 | A: T1 → T2 · B: T3 · C: T5 → T6 → T7 · D: T4 · E: T8 | **None between tracks** | Track A owns `server/server.js`, `server/db.js`, `test/users.test.js`, `test/sql-scope.test.js`, `test/enrollments.test.js`. Track B owns `public/app.js`, `public/styles.css`. Track C owns `.github/workflows/ci.yml`, `.github/dependabot.yml`, `package-lock.json`, `test/ci-config.test.js`. Track D owns `docs/qa/*` (5 files listed). Track E owns `docs/adr/0004-*`. Shared files exist only inside one track (`server.js` and `users.test.js` T1 → T2; `ci.yml` T5 → T6 → T7; `ci-config.test.js` T5 → T7), each run by one agent serially. Nobody in G1 touches `package.json`, `test/api.test.js`, `README.md`, `CHANGELOG.md` or `docs/scrum/backlog.md`. |
| G2 | T9 · T10 · T11 · T12 → T13 | **None** | T9 new e2e file; T10 new UX doc; T11 review doc + ADR-0001; T12 no files; T13 `backlog.md`. Fixes go back to the owning track's agent and files, one fixer per file at a time. |
| G3 | T14 | n/a | Needs stakeholder approval to push. |

Cross-group handovers (same file, serialised): `server/server.js` / `public/*` / `ci.yml` back to their G1 owners only for review fixes; `docs/adr/0001-*` only T11; `docs/scrum/backlog.md` only T13 (plus the PO header fix below, which must not run while T13 is editing).

After G3: PO acceptance → retro. **Added after the spike:** T15 to T26 (groups G2b to G4 in the table above); T15 → T16 → T17 stay serial because they edit the same route and `public/app.js`. T14 is still open: its CI evidence runs on branch pushes exist, the PR does not.
**Critical path (as planned):** T1 → T2 → T9 → T14 (then stakeholder PR + merge).

## Risks
| # | Risk | Impact | Mitigation / owner |
|---|---|---|---|
| R1 | **T3 builds and tests before T2 lands.** T3 codes against the design-note contract (400 shapes, `INVALID_EMAIL`, trimmed email), but the server will not return those errors until T2 is in. Any T3 browser check before T2 can only exercise client-side validation; the inline-400 paths would be untested or tested against old behaviour. | T3 reported Done on unverified paths; contract drift between T2 and T3 | T3 is **not Done** until its 375px light/dark browser check runs against a server that includes T2, with the evidence quoted (retro item 2). If T2 changes any error code, message key or status from the design note, backend-developer reports it to the orchestrator before T3 closes. (frontend-developer, backend-developer) |
| R2 | **Runtime coupling in G1.** `npm test` runs every `test/*.test.js`, including track A's and track C's new files, while other tracks are mid-edit (e.g. `server.js` half-changed by T1 while T5 runs `npm test`). | False reds; or a real red ignored as "someone else's" | Treat a red in another track's file during G1 as non-blocking for your own task but report it; `npm test` must be green at the end of each task and rerun green at the end of G1 by the Scrum Master. |
| R3 | **T7 lockfile command touches the repo root.** `npm install --package-lock-only` could rewrite `package.json` (formatting/ordering) or create `node_modules`, breaking "`package.json` unchanged" and the sandbox rule. | Scope creep into an unowned file; ADR-0001 violation | T7 shows `git diff --exit-code package.json` and `test ! -d node_modules` output as evidence. (devops-engineer) |
| R4 | **CI evidence only exists after the push, and PR creation is impossible here** (`gh` token invalid, API 403). LMS-15 AC3, LMS-14 AC5/AC6 and LMS-12 AC6 depend on runs the team may not be able to read via the API. | Three stories cannot meet DoD #1 inside the sprint; repeat of Sprint 1's LMS-1 carry-over | Orchestrator gives the stakeholder a compare link; stakeholder opens the PR and shares run URLs/results. LMS-14 AC5 needs a throwaway red-path branch push, which the stakeholder may have to clean up (remote branch deletion got 403 in Sprint 1). Raise this at the first stand-up after G2 so it is not discovered at T14. (devops-engineer, orchestrator) |
| R5 | **Backend is the bottleneck:** one agent runs T1 → T2 (critical path) and also T12 in G2 plus any review fixes on `server.js`. | Late T2 delays T3 close, T9, T10 and T14 | Prioritise T1/T2 over T12; T12 only after T2 is handed off. |
| R6 | **Tech-lead load:** T8 (spike, timebox 2) runs in G1 while T11 reviews for LMS-9/8 can start as soon as T1 is Done. | Spike overruns timebox or reviews wait | Timebox T8 strictly; ADR records "unknown" where vendor docs are blocked. Reviews take a frozen snapshot (retro item 3). |
| R7 | **T2 migration vs T4 seed counts.** T4 reports invalid stored due dates and untrimmed emails in the demo seed; once T2's trim migration lands, a fresh DB shows different counts. | Inconsistent numbers in the QA plans | T4 runs the queries on a fresh temp DB and records the commit it ran against (pre- or post-T2). (qa-engineer) |
| R8 | **Backlog header says 13 points** while the board says 15. | Velocity and burndown disagree at review | PO updates the header (see note at the top); do it outside T13's editing window. (product-owner) |

## Stand-up log
### Day 1: 2026-12-01
- **Started (G1, in parallel):** track A T1 (backend-developer; T2 queued), track B T3 (frontend-developer), track C T5 (devops-engineer; T6, T7 queued), track D T4 (qa-engineer), track E T8 (tech-lead).
- **Done:** none yet. Baseline before G1 edits: `npm test` → `# tests 45 # pass 45 # fail 0`. Planning docs committed (`ea44d45 wip(sprint-2): planning board and in-progress work`). `git status --short` shows ` M .github/workflows/ci.yml` (T5 under way). `pgrep -af server/server.js` → no stray servers.
- **Blocked:** none. Known constraint: PR creation from this environment is impossible (R4).
- **Flags:** R1 (T3 cannot close before T2), R3 (T7 must prove `package.json` unchanged and no `node_modules`), R8 (PO header 13 vs 15).
- **Retro carry-over check (Sprint 1 action items):** 1 Done (LMS-1 conditions met 2026-12-01). 2, 5, 6, 8 are built into `sprint-2-tasks.md` rules and T4/T9 scope; the Scrum Master checks them per group. 3, 4 are built into T10/T11 timing. 7 (make `.claude/agents/` loadable, devops-engineer) has **no task on this board**; it is outside the sprint backlog, so it needs a PO decision to add it or carry it to Sprint 3.
- **Next:** T2 starts when T1 is green; T11 review of LMS-9/8 starts when T1 is Done; end-of-G1 check (`npm test` green, no stray servers) before G2.

### Day 1 to Day 2: 2026-12-01 to 2026-12-02 (summary, written at close)
- **2026-12-01:** G1 and G2 ran. T1 to T13 reached Done. The LMS-13 spike (T8) and the backend peer review (T12) found two bugs in the existing anti-skip rule, so the PO added LMS-20 (Critical) and LMS-16 (Major) and the tech lead confirmed 1 and 3 points. Committed went 15 → 19 (scope change below). T15 to T18 started.
- **2026-12-02:** a usage-limit stop interrupted 4 running agents. Work in the tree was saved by periodic WIP commits (`wip(sprint-2): ...`).
- **2026-12-02 to 2026-12-21:** no activity (about 19 days). Resumed agents continued from the saved work; the sprint board was not re-run in this gap, so T9 to T14 stayed "To do" on this file although most had finished. This is corrected at close.

### Day 3: 2026-12-21 (resume and close)
- **Done:** T15 to T25 (reviews on snapshots `50aaef7` and `7315954`, QA e2e, UX review and fixes, BUG-4, BUG-5, PO acceptance in `docs/scrum/backlog.md`). T26 (this close).
- **Done at close:** T14 (README, CHANGELOG 1.2.0, runbook, version 1.2.0). The `sprint-2` branch is pushed and CI ran on it; the PR cannot be opened from here.
- **Blocked:** nothing for the team. Stakeholder actions: open and merge the PR; close PR #1 and delete branch `ci-failure-check` (left from Sprint 1; this environment cannot).
- **Flags:** (1) LMS-15, LMS-14 and LMS-12 stay "accepted with conditions" until the PR run exists; (2) DoD #6 / PO condition 6 is **met**: `CHANGELOG.md` [1.2.0] - 2026-12-21, `README.md` (all new 400 messages, validation section, lockfile / `npm ci` / Dependabot / CI), `docs/ops/runbook.md` section 11, version 1.2.0 in `package.json` and `package-lock.json`; (3) review doc `sprint-2-review-tech.md` still shows m2 "Open" (now LMS-18).
- **Retro carry-over check:** see `docs/scrum/retros.md` (Sprint 2 section).

## Scope changes during the sprint
| # | Change | Requested by / decided by | Reason | Effect |
|---|---|---|---|---|
| SC1 | LMS-20 added (1 pt, Critical): a burst of heartbeats bypasses the anti-skip cap | Orchestrator found it through the LMS-13 spike and backend peer review (`docs/adr/0004-review-backend.md`); PO accepted into the sprint 2026-12-01 | Pre-existing Critical bug; ADR-0004's "server cap holds" claim was false without it | Committed 15 → 16 |
| SC2 | LMS-16 added (3 pts, Major): the client-supplied video duration is trusted, so completion can be forged | same | Pre-existing; also the prerequisite for LMS-4 (third-party lessons) | Committed 16 → 19 (about 5 pts actual: server validation, UI, UX note, e2e) |
| SC3 | BUG-3 (non-array `user_ids` → 500 and rows written), BUG-4, BUG-5 found and fixed in sprint | QA / PO | Defects in or beside touched code | No points; listed under Bugs |

Capacity check: 19 of 20. Stakeholder decision 1 (do not pull Sprint 3 work forward) was respected: the 4 added points are bugs found in the sprint scope, not feature scope. No other work outside the backlog was done.

## Incidents
| Date | Incident | Impact | Handling |
|---|---|---|---|
| 2026-12-01 | Periodic hook-driven WIP commits captured a temporary file state while backend was mid-check | Backend had to warn; risk of a snapshot containing a deliberate failing-code copy | Mutation checks now run in scratchpad copies, not the working tree |
| 2026-12-01 | A PO relay message arrived after the PO had already finished | The instruction was not applied until re-sent | Verify the change in the artefact, do not assume a relay reached a running agent |
| 2026-12-01 | LMS-20 AC4 (concurrent heartbeats) was reported green by the agent but was flaky when the orchestrator re-ran it | A float comparison against the client clock | Fixed in `7315954` (assertion uses the server's clock); `npm test` run 3 times, all green |
| 2026-12-02 | Usage-limit stop interrupted 4 agents; sprint idle until 2026-12-21 | About 19 days of calendar time; this board went stale | Agents resumed from saved work; board refreshed at close |
| 2026-12 | BUG-5: an interrupted e2e run left the harness server orphaned (parent PID 1) | Stray processes (retro item 6 again) | Fixed by QA (T20) with proof; no stray `server/server.js` at close |
| 2026-12 | PR #1 and branch `ci-failure-check` (Sprint 1 red-path) still open | Hygiene only | This environment cannot close or delete; stakeholder action |

## Review
**Date:** 2026-12-21 · **Branch / commit:** `sprint-2` / `f7b04df` · **PO:** acceptance recorded in `docs/scrum/backlog.md` ("Sprint 2 review").

| Story | Pts | Verdict | Condition or note |
|---|---|---|---|
| LMS-9 Admin password change revokes sessions | 2 | Accepted | none |
| LMS-8 Bound manager scope | 1 | Accepted | none |
| LMS-11 Due-date validation | 2 | Accepted | BUG-3 fixed on the way |
| LMS-10 Email validation | 3 | Accepted | ops note for untrimmed colliding emails (tech review i2) goes in the CHANGELOG |
| LMS-13 Spike (YouTube/Vimeo) | 2 | Accepted on ADR-0004 | ADR stays Proposed until the stakeholder answers 4 questions; LMS-4 split into LMS-4a (5) and LMS-4b (3) |
| LMS-20 Heartbeat burst bypass | 1 | Accepted | Completions gained earlier through the exploit are not revoked |
| LMS-16 Staff-set duration | 3 (about 5 actual) | Accepted | Fails closed: a 0-length video lesson cannot be completed until staff set a length |
| LMS-15 Node 24 actions | 1 | **Accepted with conditions** | AC3: sprint PR CI run all 4 jobs green, no Node 20 deprecation annotation |
| LMS-14 Playwright install reliability | 2 | **Accepted with conditions** | AC5 red-path run (`chromium-nope`), AC6 two green PR runs, second with a cache hit |
| LMS-12 Dependabot and lockfile | 2 | **Accepted with conditions** | AC6: `e2e` job green with `npm ci` on the PR run |

**Velocity:** committed 19; **14 burned now** (LMS-9, 8, 11, 10, 13, 20, 16); **19 once the CI conditions are met** (LMS-15, 14, 12 = 5). Planned at start 15, so the sprint finished the 15 original points minus the 5 conditional (10 burned from the original set) plus 4 from added bugs. Sprint 1 velocity was 18.

**Open for the stakeholder (PO list):** (a) LMS-16 fails closed; (b) old exploit completions are not revoked; (c) manager gets 400, not 403, for a non-existent user id in an enrolment request; (d) staff must set a length on the next edit of a legacy video lesson; (e) past due dates stay allowed; (f) the four ADR-0004 questions for Sprint 3.

**Leftovers logged:** LMS-17, LMS-18 (admin password change should cancel outstanding reset links, tech review m2), LMS-19, LMS-21 (toast behind dialog), LMS-22 ("No length set" badge), LMS-23 (due-date error wording), LMS-24 (Add-user single POST assertion), LMS-25 (role validation).

### Evidence (re-run by the orchestrator on `f7b04df`)
| Check | Result |
|---|---|
| `npm test` | 191/191, run 3 times, all green |
| `npm run e2e` | 62/62, 0 todo |
| Stray `server/server.js` processes | none |
| Tech review | snapshot `50aaef7`: 0 Blocker / 0 Major. T19 on `7315954`: 0 Blocker, 1 Major (LMS-16 e2e), closed by `test/e2e/video-integrity.e2e.cjs`. n1 to n4, m1, m3, m4 Fixed. m2 = LMS-18, open. (`sprint-2-review-tech.md`) |
| UX review | 0 Blocker. M1 and M2 fixed. m5 accepted. m8, m9 open (LMS-21, LMS-22). (`docs/design/sprint-2-ux-review.md`) |
| CI run 50821235870 (branch `sprint-2` push) | green, all 4 jobs |
| CI run 50822549512 (branch `sprint-2` push) | green, all 4 jobs |
| **Limit of the CI evidence** | Both runs are **branch-push** runs, **not PR-event** runs. The PO's conditions name the PR run (and a throwaway red-path branch for LMS-14 AC5). They stay open; I do not count them as met. |
| Definition of Done #6 (docs) | Met (T14 Done): `CHANGELOG.md` [1.2.0] - 2026-12-21, `README.md`, `docs/ops/runbook.md` section 11, version 1.2.0 in `package.json` and lockfile. Orchestrator at close: `npm test` 191/191 (x2), `npm run e2e` 62/62, no stray servers. |
| CI step evidence (DevOps) | Step conclusions prove `npm ci` ran in both runs. The e2e Playwright install was a cache **miss** on run 1 (50821235870) and a cache **hit** on run 2 (50822549512). Annotations of the two `e2e` jobs were empty (the other 3 jobs were not queried). **Not proven:** the literal "Cache restored" log line, PR-event runs, the `chromium-nope` red path. |

### Demo script for the stakeholder
Setup (temp DB, nothing persists):
```
cd /home/user/learning-hub && git checkout sprint-2
LMS_DB=/tmp/demo.db PORT=3999 node server/server.js     # leave running; open http://localhost:3999
```
Accounts: `admin@lms.local` / `admin123`, `manager@lms.local` / `manager123`, `learner@lms.local` / `learner123`.

1. **Lesson editor Duration field (LMS-16).** Sign in as admin. Courses > "Workplace Safety Essentials" > edit the video lesson "Identifying hazards". Find the **Duration** field (`mm:ss`). Type `0:20` and Save: it saves. Clear it and Save: an inline error asks for a length and nothing is saved. When you add a new video lesson with a URL, the field pre-fills from the video probe; if you type a value while the probe is still running, it is kept and the status reads "Kept the length you typed. The video reports ...".
2. **Learner notice on a 0-length lesson.** The editor cannot save 0, so simulate a legacy lesson: stop the server, run `node -e "new (require('node:sqlite').DatabaseSync)('/tmp/demo.db').exec('UPDATE lessons SET duration_sec=0 WHERE id=2')"`, and restart. Sign in as `learner@lms.local`, complete the text lesson, open "Identifying hazards": the notice reads "This video can't be marked complete until your instructor sets its length.", the badge says "Length not set", the progress bar is hidden, and the video still plays and resumes. After staff set a length it completes normally.
3. **Inline validation errors (LMS-10, LMS-11).** Sign out. On Register, type `not-an-email` and submit: an inline error appears under Email and no request is sent. As admin, Users > Add user: same check on Email; a duplicate email shows the server message under the field. As manager, open a course report > "Assign learners": a malformed due date shows an inline error under the date field (focus moves to it) and the learner selection is kept.
4. **Past-date hint (LMS-11 decision).** In "Assign learners" pick yesterday's date: the hint "This date is in the past, so the course will show as overdue straight away." appears, the form still saves, and the learner shows as overdue.
5. **Toast announcements.** Do any save (for example Save lesson): a toast appears; the toast region is `role="status"` with `aria-live="polite"`, so a screen reader announces it. Known leftover LMS-21: the toast can sit behind an open dialog.
6. **375px and dark mode.** In browser dev tools set the viewport to 375px and switch the system theme to dark; repeat steps 1 and 3.

**Anti-skip fix (LMS-20): 200 rapid heartbeats credit at most about 2.05 times real time.** With the server from the setup running, save this as `burst.mjs` and run `node burst.mjs` (Node 22 or newer, no dependencies). It signs in as the learner, completes the text lesson to unlock the video, opens "Identifying hazards", then sends 200 heartbeats back to back, each claiming 30 seconds of watching:
```js
const BASE = process.env.BASE || 'http://localhost:3999', LESSON = '2';
const j = async (p, o = {}) => (await fetch(BASE + p, { ...o, headers: { 'content-type': 'application/json', ...(o.headers || {}) } })).json();
const { token } = await j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'learner@lms.local', password: 'learner123' }) });
const H = { authorization: 'Bearer ' + token };
await j('/api/lessons/1/complete', { method: 'POST', headers: H });   // text lesson 1 unlocks lesson 2
const lesson = await j('/api/lessons/' + LESSON, { headers: H });     // starts the server-side watch clock
const t0 = Date.now(); let last;
for (let i = 0; i < 200; i++)
  last = await j(`/api/lessons/${LESSON}/progress`, { method: 'POST', headers: H, body: JSON.stringify({ position: 10, watched_delta: 30 }) });
const real = (Date.now() - t0) / 1000;
console.log(`"${lesson.title}" duration ${last.duration}s`);
console.log(`real ${real.toFixed(2)}s, credited ${last.watched_seconds.toFixed(2)}s, ratio ${(last.watched_seconds / real).toFixed(2)} (limit 2.05), completed=${last.completed}`);
```
Expected (run by the Scrum Master on this commit): `"Identifying hazards" duration 15s` then `real 0.54s, credited 1.10s, ratio 2.05 (limit 2.05), completed=false`. Before the fix each beat was credited up to its own cap, so a fast burst could add far more than real time (the Critical bug found by the backend peer review); the LMS-20 tests were shown to fail on the old code in scratchpad copies. The ratio never exceeds 2.05 whatever the loop speed. Stop the server with Ctrl-C when done. Automated proof: `test/video-integrity.test.js` "LMS-20 AC1" to "AC5" and the e2e test "LMS-20: a forged burst of 100 heartbeats ...".

## Burndown
Points burn only at PO acceptance. Committed scope grew from 15 to 19 on 2026-12-01 (SC1, SC2).

| Day | Date | Remaining pts | Done this day | Note |
|---|---|---|---|---|
| 0 | 2026-12-01 (start) | 15 | - | Committed 15 / capacity 20 |
| 1 | 2026-12-01 | 19 | 0 | +1 LMS-20, +3 LMS-16 added after the spike; G1 and G2 built, nothing accepted yet |
| 2 | 2026-12-02 | 19 | 0 | Usage-limit stop, agents interrupted |
| 3 to 18 | 2026-12-03 to 2026-12-20 | 19 | 0 | No activity (about 19 days) |
| 19 | 2026-12-21 | 5 | 14 | PO acceptance: LMS-9, 8, 11, 10, 13, 20, 16. LMS-15, 14, 12 (5 pts) accepted with conditions, not burned |

Ideal line (19 → 0 over the sprint) was not followed: all burn happened at acceptance on the last day (retro item: accept per story as it passes). Final remaining 5 pts burn when the CI conditions are met on the PR run.
