# Sprint 3: iteration 3 (started 2026-12-22)
**Goal:** Close the account-security gaps (LMS-18, 17, 25), make legacy video lessons without a length visible (LMS-22), and deliver the question bank (LMS-6) and learning paths with a path certificate (LMS-5a, 5b), with no dependency on YouTube or Vimeo.
**Capacity:** 20 pts · **Committed:** 20 pts (+ LMS-19, 1 pt, stretch, not counted)
**Branch:** `sprint-3` (base `1a2d951`). Task detail (designs, ACs, file ownership): `docs/scrum/sprints/sprint-3-tasks.md` (tech lead). Stories and PO capacity box: `docs/scrum/backlog.md`.

## Stakeholder decisions of 2026-12-22 (recorded)
1. **Sprint 3 proceeds as planned** (priority order: account security, LMS-22, LMS-6, LMS-5a/5b).
2. **YouTube and Vimeo are not a dependency of Sprint 3.** LMS-4a/4b are not in this sprint.
3. **Sprint 4 non-Google groundwork approved in principle:** security headers, provider registry and adapter architecture, HttpOnly-cookie investigation, certificate assessment requirement, bulk video-link import (preview, staff-entered durations).
4. **ON HOLD:** Google/YouTube player, Google API key and Data API, any Google network request before consent, production release of third-party video. No Google-contacting code until the compliance gates are signed. A formal review by the designated data-protection owner (DPO) is required before external embeds go live.
5. **Baseline constraint (unchanged):** the security and data-integrity work of LMS-7, 8, 9, 10, 11, 16 and 20 must not be weakened by any Sprint 3 task. Proof: baseline test files unedited and green (see Rules).
6. **Branch stack:** `sprint-3` is stacked on `sprint-2`, which the stakeholder is merging. If Sprint 2 is **squash-merged**, `sprint-3` needs a rebase onto the new base (tech lead / orchestrator, before the Sprint 3 PR). Not a blocker for building.
7. **Sprint 2 PR and PR #1** (and branch `ci-failure-check`) are owned by the stakeholder: open and merge the Sprint 2 PR, close PR #1, delete throwaway branches. The agents cannot do this.

## Sprint backlog
| Story | Pts | Status |
|---|---|---|
| LMS-18 Reset links cancelled on admin password change | 1 | In progress (T1) |
| LMS-17 Password minimum on admin-created users | 1 | To do (T2) |
| LMS-25 Role validation on user create/edit (AC5 declined, split to LMS-38) | 1 | To do (T3) |
| LMS-22 "No length set" badge | 1 | To do (T8) |
| LMS-6 Question bank and randomised quizzes | 5 | In progress (T11, T12) |
| LMS-5a Learning paths: build, assign, track | 8 (tech-lead re-estimate; PO 5) | To do (T17) |
| LMS-5b Path certificate | 3 | To do (T23) |
| **Committed total** | **20** | accepted 0 |
| LMS-19 Whitespace-only passwords rejected, **STRETCH** | 1 | To do (T4, T5b). Decision at the end of G1 |

Out of the sprint: LMS-24, LMS-21 (spare-capacity items, not pulled in), LMS-23, LMS-38, LMS-4a/4b, LMS-37.

**Cut order if short:** (1) LMS-19 (drop T4, T5b and its e2e part in T7); (2) only if LMS-5a is badly late, LMS-5b (T23 to T26). LMS-5b call is made at the end of G3.

## Rules for the board (Sprint 2 retro action items applied)
| Retro # | Rule on this board |
|---|---|
| 4 | **Stand-up after every group and after any interruption or resume.** The orchestrator re-runs the Scrum Master on resume. A group is not closed until the board is updated. |
| 5 | **PO accepts each story as it passes QA** (acceptance rows after T7, T10, T16, T22, T26), so the burndown moves during the sprint. |
| 7 | **Orchestrator re-runs `npm test` x3 and `npm run e2e` before trusting any "green".** Timing tests use the server's clock, not the client's. |
| 6 | **Verify relay messages in the artefact:** after a message to a running agent, check the file changed; resend if the agent had finished. Scrum Master checks at each group end. |
| 8 | **Mutation checks only in scratchpad copies** (`git archive` into the scratchpad), never in the working tree. |
| 9 | **UX review per UI task as it lands** (T6, T9, T15, T21, T25), before QA finalises the e2e. Findings go to `docs/design/sprint-3-ux-review.md`. |
| 10 | **Re-estimate when mid-sprint bugs are added** (LMS-16 went 3 to about 5 last sprint). Any added bug is logged under Scope changes with a new estimate and the PO decides what is cut. **When a usage limit stops an agent, record here which task it was on** (Interruptions log below). |
| Sprint 1 #5, #6 | Every instruction starts `Task Tn · owner · files`; the receiver stops if these do not match. Stray `server/server.js` processes are checked after each group. |
| Existing | Baseline test files (`api`, `users`, `enrollments`, `video-integrity`, `auth`, `sql-scope`) and existing e2e files are never edited to pass a new story. No work outside the sprint backlog without a PO decision (logged as scope change). Two agents never edit the same file in parallel. |

Retro action items 1 to 3 and 11 (CI conditions after the Sprint 2 PR, stakeholder clean-up, Sprint 2 doc leftovers, planning inputs) are tracked in the Sprint 2 retro check at the end of this file.

## Tasks
Status key: To do · In progress · Blocked · Done. Parallel group = G0 to G6 (see below). Full summaries, contracts and ACs are in `sprint-3-tasks.md`.
| # | Task | Owner agent | Files | Depends on | Group | Status |
|---|---|---|---|---|---|---|
| G0 | Sprint 2 CI conditions (retro item 1) | devops-engineer | CI evidence in `CHANGELOG.md`/`docs/ops/` | stakeholder opens Sprint 2 PR | G0 | To do (waiting on stakeholder) |
| T0 | QA test plans for all stories | qa-engineer | `docs/qa/LMS-18-test-plan.md`, `LMS-17-19-25-test-plan.md`, `LMS-22-test-plan.md`, `LMS-6-test-plan.md`, `LMS-5-test-plan.md` | none | G0 | In progress |
| T1 | LMS-18 cancel reset links in `PUT /api/users/:id` tx | backend-developer (A) | `server/server.js`, `test/reset-links.test.js` | none | G1 | In progress |
| T2 | LMS-17 length-only `passwordOk` on `POST /api/users` | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T1 | G1 | To do |
| T3 | LMS-25 role allow-list on POST and PUT | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T2 | G1 | To do |
| T4 | **LMS-19 STRETCH** whitespace rule, 4 routes | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T3 | G1 (only if on time) | To do |
| T5 | LMS-17/18/25 UI in `#uf` | frontend-developer | `public/app.js`, `public/styles.css` | UX spec; contract from design notes; browser check after T3 | G1 | In progress |
| T5b | **LMS-19 STRETCH** client `pwProblem` | frontend-developer | `public/app.js` | T5, T4 | G1 (only if on time) | To do |
| T6 | UX review T5 (+T5b) | ux-designer | `docs/design/sprint-3-ux-review.md` | T5 | G1 | To do |
| T7 | e2e LMS-17/25/18 (+19) | qa-engineer | `test/e2e/account-security.e2e.cjs` | T3, T5, T6 | G2 | To do |
| T8 | LMS-22 badge, alert, Set length | frontend-developer | `public/app.js`, `public/styles.css` | T5 (T5b if not cut) | G2 | To do |
| T9 | UX review T8 | ux-designer | `docs/design/sprint-3-ux-review.md` | T8, T6 | G2 | To do |
| T10 | e2e LMS-22 | qa-engineer | `test/e2e/no-length-badge.e2e.cjs` | T8, T9 | G3 | To do |
| T11 | LMS-6 `quiz-draw` module and unit tests | backend-developer (B) | `server/quiz-draw.js`, `test/quiz-draw.unit.test.js` | none | G1 | In progress |
| T12 | LMS-6 schema columns | backend-developer (B) | `server/db.js` | none | G1 | In progress |
| T13 | LMS-6 wire into quiz routes | backend-developer (A) | `server/server.js`, `test/quiz-draw.test.js` | T4 (or T3 if LMS-19 cut), T11, T12 | G2 | To do |
| T14 | LMS-6 UI (editor, learner, resume) | frontend-developer | `public/app.js`, `public/styles.css` | T8 | G3 | To do |
| T15 | UX review T14 | ux-designer | `docs/design/sprint-3-ux-review.md` | T14, T9 | G3 | To do |
| T16 | e2e LMS-6 | qa-engineer | `test/e2e/question-bank.e2e.cjs` | T13, T14, T15 | G4 | To do |
| T17 | LMS-5 path tables, re-entrant `tx` | backend-developer (B) | `server/db.js` | T12 | G2 | To do |
| T18 | LMS-5a `paths.js` and tests | backend-developer (B) | `server/paths.js`, `test/paths.test.js` | T17 | G2 | To do |
| T19 | LMS-5a mount, enrolment helper extraction | backend-developer (B) | `server/server.js`, `server/paths.js`, `test/paths.test.js` | T13, T18 | G3 | To do |
| T20 | LMS-5a UI (admin paths, path page, My/Team) | frontend-developer | `public/app.js`, `public/styles.css` | T14 | G4 | To do |
| T21 | UX review T20 | ux-designer | `docs/design/sprint-3-ux-review.md` | T20, T15 | G4 | To do |
| T22 | e2e LMS-5a | qa-engineer | `test/e2e/learning-paths.e2e.cjs` | T19, T20, T21 | G5 | To do |
| T23 | LMS-5b path certificates in same tx | backend-developer (B) | `server/paths.js`, `server/server.js`, `test/path-certificates.test.js` | T19 | G4 | To do |
| T24 | LMS-5b UI (certificate kinds, path variant) | frontend-developer | `public/app.js`, `public/styles.css` | T20 | G5 | To do |
| T25 | UX review T24 | ux-designer | `docs/design/sprint-3-ux-review.md` | T24, T21 | G5 | To do |
| T26 | e2e LMS-5b | qa-engineer | `test/e2e/path-certificates.e2e.cjs` | T23, T24, T25 | G6 | To do |
| T27 | README API sections | backend-developer (A) | `README.md` | T23 (and T4 if LMS-19) | G5 | To do |
| T28 | Tech-lead code review (per story, frozen snapshot) | tech-lead | `docs/scrum/sprints/sprint-3-review-tech.md` | per story, see tasks file | G1 to G6 | To do |
| T29 | CHANGELOG and ops runbook | devops-engineer | `CHANGELOG.md`, `docs/ops/runbook.md` | T27 | G6 | To do |

### PO acceptance rows (each as soon as the story passes QA)
| Story | Pts | After | Status |
|---|---|---|---|
| LMS-18, LMS-17, LMS-25 | 3 | T7 | To do |
| LMS-19 (stretch) | 1 | T4, T5b, T7 stretch part | To do (only if not cut) |
| LMS-22 | 1 | T10 | To do |
| LMS-6 | 5 | T16 | To do |
| LMS-5a | 8 | T22 | To do |
| LMS-5b | 3 | T26 | To do |

## Parallel groups and gates
| Group | Runs in parallel | Gate |
|---|---|---|
| G0 | devops CI conditions (needs stakeholder PR) · T0 | none |
| G1 | backend A: T1 → T2 → T3 → T4 (stretch) · backend B: T11, T12 · frontend: T5 → T5b (stretch) · then UX T6 | T3 + T5 + T6 done; orchestrator `npm test` x3 + e2e. **Stretch call here.** |
| G2 | QA T7 · frontend T8 → UX T9 · backend A T13 · backend B T17 → T18 | T13 green, T8 reviewed, stand-up |
| G3 | QA T10 · frontend T14 → UX T15 · backend B T19 | T19 green with `test/enrollments.test.js` unchanged. **LMS-5b call here.** |
| G4 | QA T16 · frontend T20 → UX T21 · backend B T23 | stand-up |
| G5 | QA T22 · frontend T24 → UX T25 · backend A T27 | stand-up |
| G6 | QA T26 · T28 final pass · T29 · PO acceptance of anything left | sprint review |

## File-overlap check (G1, done at planning 2026-12-22)
| File | G1 writer | Others in G1 | Result |
|---|---|---|---|
| `server/server.js` | backend A only (T1 → T2 → T3 → T4) | none | OK, serial |
| `test/reset-links.test.js`, `test/user-validation.test.js` | backend A only | none | OK |
| `server/db.js` | backend B only (T12) | none | OK |
| `server/quiz-draw.js`, `test/quiz-draw.unit.test.js` | backend B only (T11) | none | OK |
| `public/app.js`, `public/styles.css` | frontend only (T5 → T5b) | none | OK |
| `docs/qa/*` | QA only (T0) | none | OK |
| `docs/design/sprint-3-ux-review.md` | UX only (T6), after T5 | none | OK |
Later serial chains: `server.js` T1 → T2 → T3 → T4 → T13 → T19 → T23 → (T27 is README only); `db.js` T12 → T17; `app.js` T5 → T5b → T8 → T14 → T20 → T24. If only one backend agent is available, B's tasks run after A's, and the critical path becomes T1-T3 (T4) → T13 → T17-T19 → T23.

## Risks
1. **No buffer:** 20 committed against capacity 20 (velocity was 18, then 19). LMS-5a is 8 (PO had 5) and is the main uncertainty. Mitigation: LMS-19 is a stretch outside the 20; cut order above; LMS-5b call at the end of G3.
2. **Baseline route refactor:** T19 extracts the enrolment helper from `POST /api/enrollments`. Proof of no change: `test/enrollments.test.js` unedited and green, plus the T28 diff review.
3. **Same-transaction certificate issuance (5b):** a hook bug in `recomputeProgress` could break course completion. Covered by existing completion tests and the rollback mutation (scratchpad copy).
4. **Randomness and timing flakiness (LMS-6, resume deadlines):** seeded RNG, server clock only; x3 re-runs by the orchestrator.
5. **LMS-19 leakage:** T2 must not touch register, reset or `PUT`; T28 checks, so the stretch stays cuttable. If LMS-19 is cut, the register/reset non-string-password change does not ship.
6. **Serial `public/app.js` chain** (T5 to T24, six UI tasks plus stretch): frontend is the critical path and cannot be parallelised; one overrun delays UX reviews and e2e for later stories.
7. **Interruption risk:** the Sprint 2 usage-limit stop cost about 19 days and left a stale board. Mitigation: stand-up after each group, WIP commits, Interruptions log below.
8. **External dependencies outside the team:** Sprint 2 PR and PR #1 are the stakeholder's; G0 CI evidence (5 points of Sprint 2 still unburned) waits on them. Possible rebase if Sprint 2 is squash-merged.
9. **Scope pressure from Sprint 4 decisions:** the on-hold Google items and Sprint 4 groundwork must not leak into Sprint 3 (no scope creep without a PO decision).
10. **Hand-off hygiene:** two backend instances (A, B) share `server/server.js` over the sprint; a wrong-file edit would break the serial order. Dispatch headers are mandatory.

## Mid-sprint instructions sent (dispatch log)
| When | Task | Agent | Header matched board? |
|---|---|---|---|
| Day 1 | T0, T1, T11, T12, T5 started | qa-engineer, backend A, backend B, frontend | to be confirmed by orchestrator at first stand-up |

## Scope changes
None.

## Interruptions log (which task each agent was on when stopped)
None.

## Stand-up log
### Stand-up 1: day 1, 2026-12-22 (sprint start)
| Task | Status |
|---|---|
| T0 | In progress (QA) |
| T1 | In progress (backend A); T2, T3 queued behind it, T4 stretch |
| T11, T12 | In progress (backend B) |
| T5 | In progress (frontend); T5b stretch |
| All other tasks (T6 to T10, T13 to T29), G0 CI item | To do. G0 CI item waits on the stakeholder opening the Sprint 2 PR |
- **Done:** none. **Blocked:** none (G0 CI conditions waiting on the stakeholder, not on the team).
- **Risks today:** see Risks 1, 6 and 8. File overlap in G1 checked, no overlaps. No stray `server/server.js` process at start (checked).
- **Next checkpoint:** stand-up at the end of G1 (stretch call on LMS-19), orchestrator re-runs `npm test` x3 and `npm run e2e` first.

## Sprint 2 retro action items (status at sprint start)
| # | Action | Status |
|---|---|---|
| 1 | CI conditions, PR-event runs, burn 5 pts | Open, waits on the stakeholder's Sprint 2 PR (G0) |
| 2 | Close PR #1, delete `ci-failure-check` | Open, stakeholder |
| 3 | Sprint 2 docs leftovers (review m2 status; ADR-0004 LMS-20 note) | Open, tech-lead. Not checked by the Scrum Master yet |
| 4 to 10 | Process rules | Applied as board rules above |
| 11 | Planning inputs | Done: stakeholder decisions of 2026-12-22 recorded above |

## Review
(to be filled at sprint review: each story with status and PO verdict, plus the demo script of exact clicks or commands)

## Burndown
Committed points not yet accepted by the PO. Stretch LMS-19 is tracked separately and not counted in the 20.
| Day | Date | Remaining (of 20) | Stretch (LMS-19) | Note |
|---|---|---|---|---|
| 1 | 2026-12-22 | 20 | 1 (not started) | Sprint start, 0 accepted |
