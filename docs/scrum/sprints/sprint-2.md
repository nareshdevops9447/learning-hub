# Sprint 2: iteration 2 (started 2026-12-01)
**Goal:** Close the security and data-quality gaps found in Sprint 1 (sessions revoked on every password change, validated emails and due dates, fully parameterised SQL, automated dependency updates), keep the now-proven CI pipeline reliable and supported (Node 24-ready actions, no flaky browser install), and find out whether YouTube/Vimeo lessons can keep the anti-skip rule.
**Capacity:** 20 pts · **Committed:** 15 pts (after tech-lead re-estimates: LMS-10 2 → 3, LMS-12 1 → 2)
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
| Story | Title | Pts | Status |
|---|---|---|---|
| LMS-9 | Admin password change revokes the user's sessions and clears the lock | 2 | In progress (T1) |
| LMS-8 | Bind the manager scope as a SQL parameter (dashboard, course report) | 1 | In progress (T1) |
| LMS-11 | Validate due dates when assigning courses | 2 | In progress (T2 queued after T1, T3) |
| LMS-10 | Validate email format on registration and user create/edit | 3 | In progress (T2 queued after T1, T3) |
| LMS-15 | Move GitHub Actions to Node 24-compatible versions | 1 | In progress (T5) |
| LMS-14 | Make the Playwright browser install step in CI reliable | 2 | To do (T6 queued after T5) |
| LMS-12 | Dependabot and a committed lockfile (drop candidate) | 2 | To do (T7 queued after T6) |
| LMS-13 | Spike: YouTube/Vimeo lessons and the anti-skip rule (timebox) | 2 | In progress (T8) |
| **Total** | | **15** | |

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
| T1 | LMS-9 `PUT /api/users/:id` (one `tx()`, revoke other sessions, clear lock) + LMS-8 bound manager scope; API tests | backend-developer | `server/server.js`, `test/users.test.js` (new), `test/sql-scope.test.js` (new) | — | G1 track A | In progress |
| T2 | LMS-11 `isIsoDate` + 400; LMS-10 `normEmail`, `INVALID_EMAIL`, trimmed login, 409 race, trim migration; API tests | backend-developer (same agent, after T1) | `server/server.js`, `server/db.js`, `test/users.test.js`, `test/enrollments.test.js` (new) | T1 | G1 track A | In progress (queued behind T1) |
| T3 | LMS-11/10 UI: `setFieldError` helper, `#assignForm` inline 400, register + `#uf` email validation; browser check 375px light/dark | frontend-developer | `public/app.js`, `public/styles.css` | UX notes (done); API contract from design notes; final browser check needs T2 | G1 track B | In progress |
| T4 | Test plans LMS-9/8/10/11, temp-server pattern doc, demo-seed counts | qa-engineer | `docs/qa/LMS-9-test-plan.md`, `docs/qa/LMS-8-test-plan.md`, `docs/qa/LMS-10-test-plan.md`, `docs/qa/LMS-11-test-plan.md`, `docs/qa/temp-servers.md` (new) | — | G1 track D | In progress |
| T5 | LMS-15 actions to `@v6` + guard test, red-path evidence | devops-engineer | `.github/workflows/ci.yml`, `test/ci-config.test.js` (new) | — | G1 track C | In progress (`ci.yml` modified in the working tree) |
| T6 | LMS-14 `e2e` job: Playwright cache + 3-attempt retry | devops-engineer (after T5) | `.github/workflows/ci.yml` | T5 | G1 track C | In progress (queued behind T5) |
| T7 | LMS-12 lockfile (`--package-lock-only`), `npm ci`, Dependabot config, guard test extension | devops-engineer (after T6) | `.github/workflows/ci.yml`, `.github/dependabot.yml` (new), `package-lock.json` (new), `test/ci-config.test.js` | T6 | G1 track C | In progress (queued behind T6) |
| T8 | LMS-13 spike, ADR-0004 (Proposed) | tech-lead | `docs/adr/0004-third-party-video-lessons.md` (new) | — | G1 track E | In progress |
| T9 | LMS-10/11 e2e (`getByLabel`, forced 400, 375px light/dark, `America/Los_Angeles`); full regression; QA verdicts | qa-engineer | `test/e2e/validation.e2e.cjs` (new) | T2, T3 | G2 | To do |
| T10 | UX review of the three touched forms, 375px light/dark, snapshot recorded | ux-designer | `docs/design/sprint-2-ux-review.md` (new) | T3 | G2 (may start as soon as T3 lands) | To do |
| T11 | Code review per story on frozen snapshots; ADR-0001 items 5 and 7 amended | tech-lead | `docs/scrum/sprints/sprint-2-review-tech.md` (new), `docs/adr/0001-dev-dependencies-for-testing.md` | per story (LMS-9/8 after T1; LMS-11/10 after T2+T3; LMS-15/14/12 after T5/T6/T7) | G2 (may start in G1 per story) | To do |
| T12 | Peer review of ADR-0004 (questions b, c, d) | backend-developer | none (findings in hand-off) | T8 | G2 | To do |
| T13 | LMS-13 AC5: update LMS-4; raise trade-offs to stakeholder | product-owner | `docs/scrum/backlog.md` | T8, T12 | G2 | To do |
| T14 | README, CHANGELOG; push `sprint-2`, compare link to stakeholder, collect CI evidence runs | devops-engineer | `README.md`, `CHANGELOG.md` | T7, T9, T11 fixes closed; stakeholder go-ahead | G3 | To do |

### Parallel groups (file-overlap check by Scrum Master)
| Group | Tracks | Edit-overlap within group? | Notes |
|---|---|---|---|
| G1 | A: T1 → T2 · B: T3 · C: T5 → T6 → T7 · D: T4 · E: T8 | **None between tracks** | Track A owns `server/server.js`, `server/db.js`, `test/users.test.js`, `test/sql-scope.test.js`, `test/enrollments.test.js`. Track B owns `public/app.js`, `public/styles.css`. Track C owns `.github/workflows/ci.yml`, `.github/dependabot.yml`, `package-lock.json`, `test/ci-config.test.js`. Track D owns `docs/qa/*` (5 files listed). Track E owns `docs/adr/0004-*`. Shared files exist only inside one track (`server.js` and `users.test.js` T1 → T2; `ci.yml` T5 → T6 → T7; `ci-config.test.js` T5 → T7), each run by one agent serially. Nobody in G1 touches `package.json`, `test/api.test.js`, `README.md`, `CHANGELOG.md` or `docs/scrum/backlog.md`. |
| G2 | T9 · T10 · T11 · T12 → T13 | **None** | T9 new e2e file; T10 new UX doc; T11 review doc + ADR-0001; T12 no files; T13 `backlog.md`. Fixes go back to the owning track's agent and files, one fixer per file at a time. |
| G3 | T14 | n/a | Needs stakeholder approval to push. |

Cross-group handovers (same file, serialised): `server/server.js` / `public/*` / `ci.yml` back to their G1 owners only for review fixes; `docs/adr/0001-*` only T11; `docs/scrum/backlog.md` only T13 (plus the PO header fix below, which must not run while T13 is editing).

After G3: PO acceptance → retro.
**Critical path:** T1 → T2 → T9 → T14 (then stakeholder PR + merge).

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

## Review
_To be filled at sprint review._

## Burndown
| Day | Date | Remaining pts | Done this day | Note |
|---|---|---|---|---|
| 0 | 2026-12-01 (start) | 15 | — | Committed 15 / capacity 20 |
| 1 | 2026-12-01 | 15 | 0 | G1 started (T1, T3, T4, T5, T8 in progress); points burn only at PO acceptance |

Ideal line: 15 → 0.
