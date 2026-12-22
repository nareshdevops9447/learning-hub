# Sprint 3: iteration 3 (2026-12-22, started and closed the same calendar day; closed on the board)
**Goal:** Close the account-security gaps (LMS-18, 17, 25), make legacy video lessons without a length visible (LMS-22), and deliver the question bank (LMS-6) and learning paths with a path certificate (LMS-5a, 5b), with no dependency on YouTube or Vimeo.
**Capacity:** 20 pts · **Committed:** 20 pts (+ LMS-19, 1 pt, stretch, delivered)
**Outcome:** **20 of 20 committed accepted, stretch LMS-19 accepted: planned scope 21.** LMS-42 (2 pts) was brought forward from Sprint 4 and is reported separately. About 7 to 7.5 points of unplanned security hardening (Q1, Q2, Q3) were absorbed on top, so the real effort was about 30 points against a capacity of 20. Branch `sprint-3`, last commit `9aa18c0` plus uncommitted working-tree changes at close (see Evidence). **CI:** green on all 4 jobs at `6dc487d` after a last-day failure (incident I8). **Not closed against the sprint PR:** the Sprint 3 PR and its CI run (including the `docker` job for LMS-42 AC5) do not exist yet.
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
| Story | Pts | Status (PO verdict, 2026-12-22) |
|---|---|---|
| LMS-18 Reset links cancelled on admin password change | 1 | Accepted (round 1) |
| LMS-17 Password minimum on admin-created users | 1 | Accepted (round 1) |
| LMS-25 Role validation on user create/edit (AC5 declined, split to LMS-38) | 1 | Accepted (round 1) |
| LMS-22 "No length set" badge | 1 | Accepted (round 2) |
| LMS-6 Question bank and randomised quizzes | 5 | Accepted (round 3, after UX Majors M2 and M3 were fixed) |
| LMS-5a Learning paths: build, assign, track | 8 (tech-lead re-estimate; PO 5) | Accepted (round 3) |
| LMS-5b Path certificate | 3 | Accepted (round 3) |
| **Committed total** | **20** | **accepted 20** |
| LMS-19 Whitespace-only passwords rejected, STRETCH | 1 | Accepted (round 1, with a documented register-form deviation) |
| LMS-42 Self-hosted demo videos, no Google request (brought forward from Sprint 4 Track P, not committed) | 2 | Accepted (round 2). AC3 (runbook SQL for existing DBs) is documented; AC5 (`docker` CI job) needs the sprint PR run |
| BUG-6 Quiz submit returned 500 on a non-list answer | 0 (absorbed in LMS-6) | Closed (fixed, verified by QA) |
| BUG-7 Lesson editor duration probe loaded an unsanitised legacy `video_url` | 0 | Fixed (frontend); the TODO test now reports ok |
| Q1, Q2, Q3 unplanned security hardening (see Scope changes) | about 7 to 7.5 (not counted) | Done and verified; covered by the tech review delta and new tests |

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
Status key: To do · In progress · Blocked · Done. Rows A1 to A10 were added during the sprint (IDs assigned by the Scrum Master at close; owners and files inferred from the backlog, QA and review documents). Parallel group = G0 to G6 (see below). Full summaries, contracts and ACs are in `sprint-3-tasks.md`.
| # | Task | Owner agent | Files | Depends on | Group | Status |
|---|---|---|---|---|---|---|
| G0 | Sprint 2 CI conditions (retro item 1) | devops-engineer | CI evidence in `CHANGELOG.md`/`docs/ops/` | stakeholder opens Sprint 2 PR | G0 | Open: waits on the stakeholder opening the Sprint 2 PR (not a team task) |
| T0 | QA test plans for all stories | qa-engineer | `docs/qa/LMS-18-test-plan.md`, `LMS-17-19-25-test-plan.md`, `LMS-22-test-plan.md`, `LMS-6-test-plan.md`, `LMS-5-test-plan.md` | none | G0 | Done |
| T1 | LMS-18 cancel reset links in `PUT /api/users/:id` tx | backend-developer (A) | `server/server.js`, `test/reset-links.test.js` | none | G1 | Done |
| T2 | LMS-17 length-only `passwordOk` on `POST /api/users` | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T1 | G1 | Done |
| T3 | LMS-25 role allow-list on POST and PUT | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T2 | G1 | Done |
| T4 | **LMS-19 STRETCH** whitespace rule, 4 routes | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T3 | G1 (only if on time) | Done (stretch shipped) |
| T5 | LMS-17/18/25 UI in `#uf` | frontend-developer | `public/app.js`, `public/styles.css` | UX spec; contract from design notes; browser check after T3 | G1 | Done |
| T5b | **LMS-19 STRETCH** client `pwProblem` | frontend-developer | `public/app.js` | T5, T4 | G1 (only if on time) | To do |
| T6 | UX review T5 (+T5b) | ux-designer | `docs/design/sprint-3-ux-review.md` | T5 | G1 | Done |
| T7 | e2e LMS-17/25/18 (+19) | qa-engineer | `test/e2e/account-security.e2e.cjs` | T3, T5, T6 | G2 | Done |
| T8 | LMS-22 badge, alert, Set length | frontend-developer | `public/app.js`, `public/styles.css` | T5 (T5b if not cut) | G2 | Done |
| T9 | UX review T8 | ux-designer | `docs/design/sprint-3-ux-review.md` | T8, T6 | G2 | Done |
| T10 | e2e LMS-22 | qa-engineer | `test/e2e/no-length-badge.e2e.cjs` | T8, T9 | G3 | Done |
| T11 | LMS-6 `quiz-draw` module and unit tests | backend-developer (B) | `server/quiz-draw.js`, `test/quiz-draw.unit.test.js` | none | G1 | Done |
| T12 | LMS-6 schema columns | backend-developer (B) | `server/db.js` | none | G1 | Done |
| T13 | LMS-6 wire into quiz routes | backend-developer (A) | `server/server.js`, `test/quiz-draw.test.js` | T4 (or T3 if LMS-19 cut), T11, T12 | G2 | Done |
| T14 | LMS-6 UI (editor, learner, resume) | frontend-developer | `public/app.js`, `public/styles.css` | T8 | G3 | Done |
| T15 | UX review T14 | ux-designer | `docs/design/sprint-3-ux-review.md` | T14, T9 | G3 | Done |
| T16 | e2e LMS-6 | qa-engineer | `test/e2e/question-bank.e2e.cjs` | T13, T14, T15 | G4 | Done |
| T17 | LMS-5 path tables, re-entrant `tx` | backend-developer (B) | `server/db.js` | T12 | G2 | Done |
| T18 | LMS-5a `paths.js` and tests | backend-developer (B) | `server/paths.js`, `test/paths.test.js` | T17 | G2 | Done |
| T19 | LMS-5a mount, enrolment helper extraction | backend-developer (B) | `server/server.js`, `server/paths.js`, `test/paths.test.js` | T13, T18 | G3 | Done |
| T20 | LMS-5a UI (admin paths, path page, My/Team) | frontend-developer | `public/app.js`, `public/styles.css` | T14 | G4 | Done |
| T21 | UX review T20 | ux-designer | `docs/design/sprint-3-ux-review.md` | T20, T15 | G4 | Done |
| T22 | e2e LMS-5a | qa-engineer | `test/e2e/learning-paths.e2e.cjs` | T19, T20, T21 | G5 | Done |
| T23 | LMS-5b path certificates in same tx | backend-developer (B) | `server/paths.js`, `server/server.js`, `test/path-certificates.test.js` | T19 | G4 | Done |
| T24 | LMS-5b UI (certificate kinds, path variant) | frontend-developer | `public/app.js`, `public/styles.css` | T20 | G5 | Done |
| T25 | UX review T24 | ux-designer | `docs/design/sprint-3-ux-review.md` | T24, T21 | G5 | Done |
| T26 | e2e LMS-5b | qa-engineer | `test/e2e/path-certificates.e2e.cjs` | T23, T24, T25 | G6 | Done |
| T27 | README API sections | backend-developer (A) | `README.md` | T23 (and T4 if LMS-19) | G5 | Done |
| T28 | Tech-lead code review (per story, frozen snapshot) | tech-lead | `docs/scrum/sprints/sprint-3-review-tech.md` | per story, see tasks file | G1 to G6 | Done (snapshot `6c38fc3`: 0 Blocker, 0 Major, 3 Minor; m2 fixed afterwards by Q1/Q2) |
| T29 | CHANGELOG and ops runbook | devops-engineer | `CHANGELOG.md`, `docs/ops/runbook.md` | T27 | G6 | Done (CHANGELOG 1.3.0, runbook upgrade notes; final pass after Q1 to Q3 recorded at close, see Evidence) |
| A1 | LMS-42: same-origin demo clips, seed with no third-party host, network guard in the e2e harness | backend-developer, qa-engineer | `server/db.js`, demo clip files, `test/seed-hosts.test.js`, `test/e2e/no-external-hosts.e2e.cjs`, `test/e2e/helpers.cjs` | PO decision 2026-12-22 | mid-sprint | Done |
| A2 | BUG-6: validate quiz `answers` (400, attempt stays open) | backend-developer | `server/server.js`, `test/quiz-draw.test.js` | T13 (folded in) | mid-sprint | Done |
| A3 | Q1: quiz-settings validation (`pass_mark`, `max_attempts`, `time_limit_min`) plus legacy-row clean-up migration (from tech review m2) | backend-developer | `server/server.js`, `server/db.js`, `test/quiz-settings.test.js` (new, 7 tests) | T28 finding m2 | mid-sprint | Done |
| A4 | Q2: frontend escaping audit of 22 interpolations; fixes for the PDF iframe `javascript:` URL and thumbnail CSS `url()` breakout; permanent `test/e2e/xss-sinks.e2e.cjs` | frontend-developer, qa-engineer | `public/app.js`, `test/e2e/xss-sinks.e2e.cjs` (new) | T28 finding m2 | mid-sprint | Done |
| A5 | Q3: server-side URL validation (video, attachment, thumbnail: http(s) or a path starting with `/`) | backend-developer | `server/server.js`, `test/url-validation.test.js` (new, 10 tests) | A4 findings | mid-sprint | Done |
| A6 | BUG-7 fix: editor probe skips URLs that `safeUrl()` rejects | frontend-developer | `public/app.js` | A4 | mid-sprint | Done |
| A7 | T25 minors (certificate back link hidden when signed out, router focus fix, CSS rule) | frontend-developer | `public/app.js`, `public/styles.css` | T25 | mid-sprint | Done |
| A8 | Sprint 4 groundwork documents (no code, no Google contact): ADR-0006 provider architecture, ADR-0008 token isolation and cookie auth, ADR-0009 security headers, token-isolation spike, compliance risk register (the "B1/B7" groundwork items; these labels are not defined in the repo, mapped by the Scrum Master) | tech-lead | `docs/adr/0006-*`, `0008-*`, `0009-*`, `docs/spikes/token-isolation/`, `docs/compliance/video-embedding-risk-register.md` | stakeholder decisions D1 to D7 | mid-sprint | Done (documents only; gates stay NOT SIGNED OFF) |
| A9 | DPO review request draft | tech-lead | `docs/compliance/dpo-review-request.md` | A8 | mid-sprint | Done (draft; stakeholder designates the owner and sends it) |
| A10 | Write QA verdicts into the repo (the PO could not find them in round 1) | qa-engineer | `docs/qa/sprint-3-verdicts.md`, `docs/qa/bugs.md` | PO note | mid-sprint | Done |

### PO acceptance rows (each as soon as the story passes QA)
| Story | Pts | After | Status |
|---|---|---|---|
| LMS-18, LMS-17, LMS-25 | 3 | T7 | Accepted (round 1) |
| LMS-19 (stretch) | 1 | T4, T5b, T7 stretch part | Accepted (round 1) |
| LMS-22 | 1 | T10 | Accepted (round 2) |
| LMS-42 (brought forward) | 2 | A1 | Accepted (round 2) |
| LMS-6 | 5 | T16 | Accepted (round 3) |
| LMS-5a | 8 | T22 | Accepted (round 3) |
| LMS-5b | 3 | T26 | Accepted (round 3) |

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
| Day 1 | T0, T1, T11, T12, T5 started | qa-engineer, backend A, backend B, frontend | Not confirmed at the time (the board was not re-run mid-sprint); no wrong-agent instruction was reported |
| Day 1, mid-sprint | A1 to A10 (LMS-42, BUG-6, Q1 to Q3, BUG-7, T25 minors, Sprint 4 groundwork, DPO draft, verdicts file) | various | Rows were created at close from the commits and the backlog; they were not on the board when dispatched. This is a process gap (see retro) |

## Scope changes
| # | Change | Decided by | Points | Effect |
|---|---|---|---|---|
| SC1 | LMS-25 AC5 (`manager_id` check) declined, split to LMS-38 (Could) | PO, before the sprint | LMS-25 stays 1 | Committed total 20 |
| SC2 | LMS-19 made the stretch, outside the 20 | PO, before the sprint | 1 (stretch) | Delivered |
| SC3 | LMS-42 (self-hosted demo videos) brought forward from Sprint 4 Track P | PO with stakeholder approval (follows D3/D7: no Google contact in the demo) | 2, reported separately | Removed from Sprint 4 Track P (13 points left) |
| SC4 | BUG-6 folded into LMS-6 | PO | about 0.5, absorbed | LMS-6 stays 5 |
| SC5 | Q1 quiz-settings validation and legacy-row clean-up (from tech review m2) | PO and tech lead | about 2, unplanned | Absorbed |
| SC6 | Q2 XSS-sink audit: 22 interpolations, 2 real pre-existing holes (PDF iframe `javascript:` URL, thumbnail CSS `url()` breakout), permanent e2e | PO and tech lead | about 3, unplanned | Absorbed |
| SC7 | Q3 server URL validation (BUG-7 follow-up, `test/url-validation.test.js`) | PO and tech lead | about 2, unplanned | Absorbed |
| SC8 | Sprint 4 groundwork documents and DPO draft (ADR-0008, ADR-0009, ADR-0006 update, spike, risk register) | stakeholder decisions D1 to D7 (2026-12-22) | 0 (documents) | None on Sprint 3 scope |
Total unplanned security hardening (SC5 to SC7) about 7 to 7.5 points, not counted in velocity. Real effort about 30 points against capacity 20. The cut order was never needed.

## Interruptions log (which task each agent was on when stopped)
| When | What happened | Where each agent was | Handling |
|---|---|---|---|
| Stop 1, around T20 (LMS-5a UI) | Usage limit | Agents in flight on the G3/G4 work (LMS-6 UI and the LMS-5a build chain) were interrupted. The exact per-agent task was not recorded on the board at the time (this log was empty until close) | Agents resumed from saved work and WIP commits (`6b9428b`, `67fe874`); no work was lost |
| Stop 2, near the end | Usage limit | Agents in the final QA, hardening and documentation pass | Resumed from saved work; the final verdicts and CHANGELOG pass completed afterwards |
Both stops lasted far less than Sprint 2's 19 days: the sprint closed on the day it started.

## Incidents
| # | Incident | Impact | Handling |
|---|---|---|---|
| I1 | Two usage-limit stops (see above) | Delay only | Resumed from saved work |
| I2 | A "flake" that was a wrong test: QA found the first-word name rule (the test assumed a name format the app does not use) | Lost time chasing non-determinism | QA corrected the test; the product code was right |
| I3 | Orphaned servers found twice, both from agents starting a server with a bare `&` in scratch scripts | Stray `server/server.js` processes | Identified by DB path and parent PID, then killed; BUG-5's harness watchdog does not cover scripts that bypass the harness |
| I4 | An e2e "unaccounted test": the orchestrator's re-run showed a test that was neither pass nor fail | Looked like a missing result | It was a deliberate TODO (BUG-7), found by the orchestrator's re-run; now the TODO reports ok |
| I5 | The PO could not find QA verdicts in the repo (round 1 rested on the orchestrator's report) | Acceptance evidence was second-hand | QA wrote `docs/qa/sprint-3-verdicts.md`; later rounds cite it |
| I6 | The board stayed at Day 1 until close (no stand-up after any group) | Retro item 4 not applied | Refreshed at close; see Sprint 2 retro check |
| I7 | The tech review found stored-XSS and validation gaps already in the product (m2) | Q1 to Q3 added, about 7 to 7.5 points | Fixed in sprint, with tests |
| I8 | **End-of-sprint CI failure.** The GitHub `e2e` job failed on commits `02c43a4` and `8bd882f` (130 of 131 passed). The new e2e files (`learning-paths`, `path-certificates`, `xss-sinks`, and the `question-bank` changes) were first **committed** in `02c43a4`; they sat untracked in the working tree for most of the sprint, so CI never ran them until the last day. A fresh clone passed 131/131 locally, so it looked environment-specific. Job logs need auth, so devops added a failure-only step emitting public `::error`/`::notice` annotations (failing test names, totals, runner facts; commit `0c43327`). The first annotation run named the one failing test: path-certificates AC1/AC6, `pageerror: Cannot set properties of null (setting 'innerHTML')`. QA reproduced it deterministically (a delayed response against a navigation) and captured the stack (`onCourseProgress`, `public/app.js:553`). It was a **real app race**, not a test flaw: a late response wrote into a view the learner had already left. | CI red on the last day; a real defect, present since the progress view was written, was found only by CI | Fixed with router render ids and an `alive()` guard in 16 places (BUG-8, commit `6dc487d`) with a deterministic regression test; tech-lead delta review 2: 0 Blocker, 0 Major; CI green on all 4 jobs at `6dc487d`; the suite also passes under 4x CPU throttle |
| I9 | QA's stress run with DejaVu-only fonts exposed a 1 to 4 px horizontal overflow (sr-only cells in tables) | Layout bug only visible with narrow fallback fonts | Fixed with `.table-wrap { position: relative }` in the same commit |

## Stand-up log
### Stand-up 1: day 1, 2026-12-22 (sprint start)
| Task | Status |
|---|---|
| T0 | In progress (QA) |
| T1 | In progress (backend A); T2, T3 queued behind it, T4 stretch |
| T11, T12 | In progress (backend B) |
| T5 | In progress (frontend); T5b stretch |
| All other tasks | To do |
- **Done:** none. **Blocked:** none. No stray `server/server.js` at start.

### Closing stand-up: 2026-12-22 (final state; replaces the missing mid-sprint stand-ups)
- **Done:** T0 to T29 and A1 to A10. **All Sprint 3 stories and LMS-42 are accepted** (20 of 20 committed, stretch LMS-19, LMS-42 separate). **BUG-1 to BUG-8 are closed**: BUG-7 fixed and QA-verified; BUG-8 is the render race found by CI, fixed. Tech-lead reviews: snapshot `6c38fc3` 0 Blocker / 0 Major; delta `02c43a4` 0 / 0 (Minors n1, n2 fixed); delta 2 `6dc487d` 0 / 0 (1 Minor, logged as LMS-48). UX reviews T6, T9, T15, T21, T25: 0 Blocker, 0 Major. QA: `npm test` 315/315; `npm run e2e` 132/132, also 132/132 under `E2E_CPU_THROTTLE=4`, with no todo, skipped or cancelled. GitHub **branch-push** CI green on all 4 jobs at `6dc487d` (not a PR-event run).
- **Remaining conditions:** (1) DevOps final docs (CHANGELOG, README, runbook) in progress; (2) Sprint 2 CI conditions LMS-12, LMS-14, LMS-15 need pull-request-event runs (5 points); (3) the Sprint 3 PR run, including `docker` for LMS-42 AC5.
- **Blocked:** nothing for the team. **Stakeholder actions:** open and merge the Sprint 2 and Sprint 3 PRs, close PR #1, delete `ci-failure-check`, decide D8 (LMS-47), designate the data-protection owner and the gate sign-off owner, send the DPO request; gates G1 to G10 stay NOT SIGNED OFF. **Sprint 4 capacity: 20 to 21.**
- **Checks:** no stray `server/server.js` process at close (re-checked by the Scrum Master earlier; CI-fix commits `0c43327` and `6dc487d` landed afterwards).

## Sprint 2 retro action items: status at close (with evidence)
| # | Action | Status | Evidence |
|---|---|---|---|
| 1 | CI conditions, PR-event runs, burn 5 pts | **Open (stakeholder)** | `CHANGELOG.md` and `docs/adr/0004-*` still say PR runs are pending; no PR-event run is recorded. Branch-push runs (Sprint 2: 50821235870, 50822549512; Sprint 3: green at `6dc487d`) are not PR-event runs |
| 2 | Close PR #1, delete `ci-failure-check` | **Open (stakeholder)** | Branch `ci-failure-check` and PR #1 cannot be removed from this environment |
| 3 | Sprint 2 doc leftovers | **Done** | `sprint-2-review-tech.md` m2 now "Deferred, tracked as LMS-18" and LMS-18 is accepted; ADR-0004 lines 3, 10, 51, 52 state that LMS-20 and LMS-16 closed the burst and duration flaws |
| 4 | Stand-up after every group and after any resume | **Not applied** | This file had only the Day-1 stand-up until close; two usage-limit stops passed with no stand-up. Carried into Sprint 4 as a harder rule |
| 5 | PO accepts each story as it passes QA | **Applied** | Three acceptance rounds in `docs/scrum/backlog.md` (round 1 after T7, round 2 after T10, round 3 after T26) |
| 6 | Verify relay messages in the artefact | **Partly** | The PO's check found the QA verdicts were not in the repo (I5); fixed by `docs/qa/sprint-3-verdicts.md`. No other lost relay was reported |
| 7 | Orchestrator re-runs `npm test` x3 and e2e before trusting "green" | **Applied, with a gap** | The re-runs kept the counts honest (293, 295, 312, 315). But they ran on the working tree, where the new e2e files were untracked, so "green locally" hid what CI would run (I8). Fixed by new retro action items 13 and 14 |
| 8 | Mutation checks only in scratchpad copies | **Applied** | Verdicts record mutation checks for LMS-22, 5a, 5b, LMS-42 and the xss test; the tech review used `git archive` into the scratchpad |
| 9 | UX review per UI task as it lands | **Applied** | T6, T9, T15, T21, T25 in `docs/design/sprint-3-ux-review.md`; Major M1 (T9) and M2/M3 (T15) were found and fixed before acceptance |
| 10 | Re-estimate on mid-sprint bugs; record interruptions | **Partly** | PO re-estimates are in the backlog (LMS-5a 5 to 8, LMS-25 AC5 split, BUG-6 0.5) but this board's Scope changes and Interruptions logs were empty until close |
| 11 | Planning inputs | **Done** | Stakeholder decisions of 2026-12-22 recorded above |

## Review
**Date:** 2026-12-22 · **Branch:** `sprint-3` (final commit `6dc487d`) · **Final state:** all stories and LMS-42 accepted; BUG-1 to BUG-8 closed; tech reviews `6c38fc3`, `02c43a4`, `6dc487d` all 0 Blocker / 0 Major; `npm test` 315/315, e2e 132/132 (also under 4x CPU throttle); branch-push CI green on 4 jobs (not a PR run); Sprint 4 capacity 20 to 21. **PO acceptance:** `docs/scrum/backlog.md` (rounds 1 to 3). QA: `docs/qa/sprint-3-verdicts.md`. Tech: `docs/scrum/sprints/sprint-3-review-tech.md`. UX: `docs/design/sprint-3-ux-review.md`.

| Story | Pts | Verdict | Note |
|---|---|---|---|
| LMS-18 | 1 | Accepted | Reset links cancelled in the same transaction as the password change |
| LMS-17 | 1 | Accepted | Minimum 6 UTF-16 code units on `POST /api/users` |
| LMS-25 | 1 | Accepted | Role allow-list on POST and PUT; `manager_id` split to LMS-38 |
| LMS-22 | 1 | Accepted | Staff route guard added after UX M1 |
| LMS-6 | 5 | Accepted | After UX M2 (labels) and M3 (colour-only answer review) were fixed and verified |
| LMS-5a | 8 | Accepted | 404 for an unassigned path, per ADR-0007 |
| LMS-5b | 3 | Accepted | Path certificate `P` + 12 hex, issued in the completing transaction |
| LMS-19 (stretch) | 1 | Accepted | Accepted deviation: the register form blocks only whitespace-only passwords inline |
| LMS-42 (brought forward) | 2 | Accepted | AC5 needs the sprint PR's `docker` job |
| BUG-6 | 0 | Closed | Folded into LMS-6 |
| BUG-7 | 0 | Fixed | TODO test now reports ok |

**Velocity:** committed 20, accepted 20. With the stretch, planned scope 21 (compare with Sprint 1: 18, Sprint 2: 19, with 5 conditional). LMS-42 (2) is separate. Unplanned hardening about 7 to 7.5 points is not counted. Capacity for Sprint 4: 20 to 21, not 30.

### Evidence
| Check | Result |
|---|---|
| `npm test` | **315/315** at `6dc487d` (312 at the earlier close check; the added tests include the BUG-8 regression test). Orchestrator ran it three times |
| `npm run e2e` | **132 tests green** at `6dc487d` (131 locally on a fresh clone before the fix; CI had 130 of 131 passing on `02c43a4` and `8bd882f`). Also green under 4x CPU throttle |
| CI (branch push, not PR) | **Green on all 4 jobs at `6dc487d`** (`sprint-3` branch). Red on `02c43a4` and `8bd882f` until BUG-8 was fixed (I8). No PR-event run yet, so LMS-42 AC5 is still not proven by a PR run |
| Tech review (snapshot `6c38fc3`) | 0 Blocker, 0 Major, 3 Minor (m1 accepted, m2 fixed by Q1/Q2, m3 accepted), 5 Info. `npm test` 295 x5 and e2e 104 x2 on the snapshot |
| UX reviews | 0 Blocker, 0 Major at close (T9 M1 and T15 M2, M3 fixed and verified in T25) |
| Baseline | Baseline unit tests (LMS-7/8/9/10/11/16/20, `enrollments`) unedited since Sprint 2; the only edited e2e files follow from LMS-42 |
| Dependencies | `package.json`, lockfile, `.github`, `Dockerfile` unchanged: zero runtime dependencies |
| Stray processes | none at close |
| Commits after the first close | `02c43a4` (Q1 to Q3, BUG-7, QA e2e files, close docs), `8bd882f` (release 1.3.0), `0c43327` (CI failure annotations), `6dc487d` (BUG-8, `.table-wrap`, stacks in e2e page errors). The Q1 to Q3 delta was reviewed by the tech lead in delta reviews 1 and 2 (0 Blocker, 0 Major) |
| Open before the PR | Sprint 3 PR and its PR-event CI run (all 4 jobs green already on a branch push at `6dc487d`; `docker` for LMS-42 AC5); Sprint 2 CI conditions (G0); CHANGELOG/README final pass for Q1 to Q3 and BUG-8 |

### Stakeholder decisions log
| Date | Decision |
|---|---|
| 2026-12-22 | Sprint 3 proceeds as planned (account security, LMS-22, LMS-6, LMS-5a/5b). YouTube and Vimeo are not a dependency |
| 2026-12-22 | D1: approve bulk video-link import, defer the YouTube Data API |
| 2026-12-22 | D2: a formal review by the designated data-protection owner before any external embed goes live |
| 2026-12-22 | D3: consent-controlled embed, no Google request before consent |
| 2026-12-22 | D4: a passed assessment is required for courses containing third-party video |
| 2026-12-22 | D5: investigate HttpOnly, Secure, SameSite cookies |
| 2026-12-22 | D6: approve security headers and security testing |
| 2026-12-22 | D7: no Google-contacting code until all relevant gates are signed |
| 2026-12-22 | Bundle self-hosted demo videos approved (LMS-42) |
| Pending | **D8** (LMS-47): block, keep allowing, or allow-list staff-pasted external video/image URLs |
| Pending | Designate the data-protection owner and the gate sign-off owner; send `docs/compliance/dpo-review-request.md`; open the Sprint 2 and Sprint 3 PRs; close PR #1 |

### Demo script for the stakeholder
Setup (throwaway database; nothing persists in the repo):
```
cd /home/user/learning-hub && git checkout sprint-3
LMS_DB=/tmp/s3demo.db PORT=3999 npm start      # leave running; open http://localhost:3999
```
Accounts: `admin@lms.local` / `admin123`, `manager@lms.local` / `manager123`, `learner@lms.local` / `learner123`, Lina `lina@lms.local` / `learner123` (reports to the manager). Press Ctrl-C to stop the server when done.

1. **Question bank (LMS-6).** Sign in as admin. Course builder > "Effective Communication" > its quiz. Add questions until the pool has at least 6 (use "Add question"; each field has a label: Question, Type, Points, Explanation, and the options group). Set **Questions per attempt** to `4` and Save (the hint follows the number; 0 means all; 7 shows an inline error). Sign out, sign in as `learner@lms.local`, open the quiz: the intro shows "4 Questions per attempt", the attempt shows "Question 1 of 4". **Reload mid-attempt:** the page offers **Resume assessment** with the time left and the same questions in the same order; no attempt is used. Submit: the review lists only the drawn questions, with Correct/Incorrect in words.
2. **Learning path with keyboard-only reordering (LMS-5a).** As admin: Learning paths > New path. Title "Onboarding". Use "Add a course" with the keyboard (Tab to the field, Enter) to add two or three published courses. Reorder with Tab to a **Move up** / **Move down** button and Enter or Space; focus stays on the moved item and the status line announces it. Create. The page heading takes focus.
3. **Assign through the manager.** Sign in as `manager@lms.local` > Learning paths > Team paths (or the path page) > assign "Onboarding" to Lina Lee only (outsiders are not offered). Past due dates are accepted and shown as overdue.
4. **Path certificate (LMS-5b).** Sign in as `lina@lms.local` > My paths: complete every course in the path (text lessons by "Mark as complete"; videos by watching to 90%; quizzes by passing). The path card shows "Completed" and "Certificate ready". Open Certificates: the path certificate is listed first with the "Learning path" badge. Copy the code (starts with `P`).
5. **Public verify, signed out, lower-case code.** Sign out. Open `http://localhost:3999/#/certificate/<code in lower case>`: the certificate shows the name, the path title and the list of courses, with no sign-in. A wrong code shows "Certificate not found".
6. **"No length set" badge and Set length (LMS-22).** Make a legacy lesson: stop the server, run `node -e "new (require('node:sqlite').DatabaseSync)('/tmp/s3demo.db').exec('UPDATE lessons SET duration_sec=0 WHERE id=2')"`, restart. As admin open the course builder for "Workplace Safety Essentials": the badge **No length set**, the summary alert and the **Set length** button appear; press **Set length**, type `0:16`, Save: the badge disappears with no page reload. A learner or manager who types `#/admin/courses` is sent to the dashboard with "You don't have access to that page."
7. **Admin password change signs the user out and cancels a reset link (LMS-18).** As admin, People (Users) > Leo's row > **Create reset link** (copy the link). In a second browser, sign in as Leo. As admin edit Leo, type a new password: the form warns that Leo will be signed out and the button reads "Save and sign out Leo". Save. In Leo's browser the next action returns to the sign-in page; opening the old reset link shows "invalid or has expired"; the new password signs in.
8. **No request to Google.** Open DevTools > Network (preserve log), reload and play a lesson video: every request is to `localhost:3999` (the demo clips are same-origin files). The automated proof is `node --test --test-concurrency=1 test/e2e/no-external-hosts.e2e.cjs` and the harness guard that fails any unstubbed external host.
9. **URL validation (Q3) and the PDF `javascript:` fix (Q2).** With the server running, in a second terminal:
   ```
   TOKEN=$(curl -s localhost:3999/api/auth/login -H 'content-type: application/json' -d '{"email":"admin@lms.local","password":"admin123"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
   curl -s -i -X PUT localhost:3999/api/lessons/2 -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"video_url":"javascript:alert(1)"}' | head -1; echo
   curl -s -X PUT localhost:3999/api/lessons/2 -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"video_url":"javascript:alert(1)"}'
   ```
   Expected: `HTTP/1.1 400` and `{"error":"Video URL must be an http(s) address or a path starting with /"}`. Browser proof that an old stored `javascript:` PDF URL no longer renders: `node --test --test-concurrency=1 test/e2e/xss-sinks.e2e.cjs` (it writes hostile legacy rows straight into a temp DB and asserts no iframe with that URL, no script run, and a closed thumbnail `url()`). Unit proof: `node --test test/url-validation.test.js` (10 tests).

## Burndown
Points burn at PO acceptance. All three rounds happened on 2026-12-22 (retro item 5 applied, but the sprint ran one calendar day, so the line is coarse).
| Step | Round | Remaining (of 20) | Stretch / extra | Note |
|---|---|---|---|---|
| Start | 2026-12-22 | 20 | LMS-19 1 not started | Sprint start, 0 accepted |
| After T7 | PO round 1 | 17 | LMS-19 accepted | LMS-18, 17, 25 accepted (3 pts) |
| After T10 and A1 | PO round 2 | 16 | LMS-42 (2) accepted, separate | LMS-22 accepted (1 pt) |
| After T16 | PO round 3 | 11 | | LMS-6 accepted (5 pts) |
| After T22 and T26 | PO round 3 | 0 | | LMS-5a (8) and LMS-5b (3) accepted |
Final: 20 of 20 committed, +1 stretch, +2 brought forward. Unplanned hardening (about 7 to 7.5 pts) is absorbed and not on this line.
