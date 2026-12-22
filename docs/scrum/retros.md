# Retrospectives

## Sprint 0: project bootstrap
- **Went well:** core LMS delivered with courses, video tracking, assessments, appraisals and reports; 6 API tests green; browser smoke test clean.
- **To improve:** no CI, no container, no browser e2e tests in the repo, no health endpoint.
- **Action items:** DevOps adds CI + Docker (Sprint 1, devops-engineer) · QA moves the browser checks into `test/e2e` (Sprint 1, qa-engineer).

## Sprint 1: iteration 1 (2026-11-30)
**Outcome:** 15 of 18 committed points accepted (LMS-2, LMS-7, LMS-3); LMS-1 accepted with conditions (AC2/AC3 unverified), 18 once confirmed. `npm test` 45/45, `npm run e2e` 28/28. Review details: `docs/scrum/sprints/sprint-1.md`.

### Sprint 0 action items: status
| Action item | Owner | Status |
|---|---|---|
| DevOps adds CI + Docker | devops-engineer | **Built, not yet verified.** `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml` (`test` x2, `e2e`, `docker` jobs) exist and passed static review, but have never run: no Docker daemon here and no GitHub remote. Carried into Sprint 2 as the LMS-1 conditions (action item 1 below). |
| QA moves the browser checks into `test/e2e` | qa-engineer | **Done.** `test/e2e/` holds 28 Playwright tests (journeys, auth, notifications) run with `npm run e2e`, offline and on a temp DB. They already paid off: the journeys found BUG-1. |

### Went well
- **Parallel groups worked.** 12 tasks in 4 groups with zero same-file collisions; the file-ownership table and serialised handovers (`server.js` T1 → T6, `app.js` T7 → T9, `ci.yml` T3 → T8) held. The hidden T1/T2 coupling (R1) was spotted at planning and avoided.
- **Full scope delivered.** The drop candidate (LMS-3) was not needed.
- **Design before build.** 3 ADRs, a design note per story and UX specs ready before G1 meant almost no contract churn; the one stale spec line (R3) was flagged at planning and fixed before G2.
- **Quality gates found real problems.** The new e2e suite found BUG-1 (pre-existing appraisal draft leak) plus 2 related leaks; tech review found a real CI hole (M1 pipefail) and fixed m1/m2 on the spot; UX review found 5 Majors (2 pre-existing: unlabeled sign-in fields and a timezone off-by-one on due dates) and all were fixed before acceptance.
- **Honest acceptance.** The PO did not accept LMS-1 on unrun tests; points stay unburned until the evidence exists.
- **Offline-safe testing** (local video fixture + request interception) kept e2e independent of the blocked seed host.

### To improve
- **A "verified" claim was wrong.** devops reported the CI pipeline as failing on test failure, but the e2e step piped into `tee` without pipefail and would have gone green (M1). Claims were taken at face value.
- **Two of three DoD-critical checks could not run at all** (Docker build, a real CI run). We knew this at planning (R6) and still had no path to close it inside the sprint.
- **Reviews ran against a moving target.** The tech review was written while T11 was mid-flight, so M2 ("missing e2e file") was a timing artefact and the doc needed later status edits. UX review came only after G4, so 5 Majors landed at the very end.
- **Orchestration slip.** A risk instruction for T2 was sent to T1. Caught quickly, no damage, but nothing in the hand-off would have caught it automatically.
- **Environment hygiene.** An agent left a temp test server running after its checks.
- **Tooling.** The custom agents in `.claude/agents/` could not be loaded as subagent types, so each role ran as a general agent told to read its role file. It worked, but role isolation (tools, ownership) depended on the prompt, not on configuration.
- **Pre-existing debt surfaced late.** Accessibility (form labels) and date handling (UTC vs local) bugs were older than this sprint and only showed up because UX happened to review those screens.

### Action items
| # | Action | Owner | Due |
|---|---|---|---|
| 1 | Put the project in a git repository with a GitHub remote (stakeholder provides repo/runner), get the first CI run green for all jobs, run one deliberate red build, and record both in the CHANGELOG. This closes the LMS-1 conditions and the Sprint 0 CI/Docker item. | devops-engineer (stakeholder: repo access) | Sprint 2, first task |
| 2 | **Evidence rule for hand-offs:** any "verified", "fails on…" or "fixed" claim cites the exact command and its output (or the test name). For CI, a red-path check (a step that must fail) counts as evidence; reading the YAML does not. Added to the review checklist. | scrum-master (rule), tech-lead (checks in review) | Sprint 2 |
| 3 | **Review a frozen snapshot.** Tech and UX reviews start per story once its build tasks are Done, and each review doc records the snapshot it reviewed (time + `npm test`/`npm run e2e` counts). Finding status is updated only by the fixer, with the evidence from item 2. | tech-lead, ux-designer | Sprint 2 |
| 4 | **UX review earlier:** review each UI task (like T7, T9) as soon as it lands, not only after G4, so Majors are fixed inside the group. | ux-designer | Sprint 2 |
| 5 | **Dispatch check:** every task instruction starts with "Task Tn · owner agent · files"; the receiving agent stops and reports if the ID or files don't match its task. The sprint board lists every mid-sprint instruction sent. | scrum-master | Sprint 2 |
| 6 | **No leftover processes:** agents start temp servers only with a cleanup (`trap 'kill $PID' EXIT`) or through the e2e harness; the Scrum Master checks for stray `server/server.js` processes at the end of each group. | qa-engineer (pattern in `docs/qa/`), scrum-master (check) | Sprint 2 |
| 7 | **Make the custom agents loadable:** find out why `.claude/agents/*.md` were not available as subagent types (frontmatter, tools list, session reload) and fix or document it, so roles run with their configured tools. | devops-engineer | Sprint 2 |
| 8 | **Guard the classes of bug we found late:** add e2e checks that every form field on touched screens has an accessible name (`getByLabel`), and run the date-display tests with a non-UTC `timezoneId` (e.g. `America/Los_Angeles`). | qa-engineer | Sprint 2 |

## Sprint 2: iteration 2 (2026-12-01 to 2026-12-21)
**Outcome:** 19 points committed (15 planned plus LMS-20 and LMS-16 added after the spike). **14 burned now** (LMS-9, 8, 11, 10, 13, 20, 16), **19 once the CI conditions are met** (LMS-15, 14, 12 accepted with conditions). `npm test` 191/191 (x3), `npm run e2e` 62/62. CI runs 50821235870 and 50822549512 are green on all 4 jobs, but they are branch-push runs, not PR runs, so the conditions stay open. Details: `docs/scrum/sprints/sprint-2.md`.

### Sprint 1 action items: status
| # | Action item | Status |
|---|---|---|
| 1 | Repo + GitHub remote, first green CI, one red build | **Done** (LMS-1 accepted 2026-12-01). |
| 2 | Evidence rule for hand-offs | **Applied.** Hand-offs quoted commands and test names; the orchestrator's own re-runs still caught a flaky test the agent reported as green (see below). |
| 3 | Review a frozen snapshot | **Applied.** Tech reviews record snapshots `50aaef7` and `7315954` with counts; no timing artefacts like Sprint 1's M2. |
| 4 | UX review earlier | **Partly.** UX reviewed LMS-10/11 once T3 landed, but the LMS-16 UI was reviewed late, after its e2e; two Majors (M1, M2) were fixed before acceptance, not inside the group. |
| 5 | Dispatch headers | **Applied.** Every task started with `Task Tn · owner · files`; no wrong-agent instructions. |
| 6 | No leftover processes | **Fixed by BUG-5.** QA found and fixed an orphaned e2e server (parent PID 1) with proof; no stray `server/server.js` at close. |
| 7 | Make custom agents loadable | **Resolved.** It was a session/repo-attachment issue; once the repo was attached the agents load as subagent types. |
| 8 | `getByLabel` and non-UTC e2e | **Done.** `validation.e2e.cjs` uses `getByLabel` and a `America/Los_Angeles` context. |

### Went well
- **The spike found what Sprint 1 reviews missed.** LMS-13 and its backend peer review exposed a Critical pre-existing anti-skip bypass (burst heartbeats, LMS-20) and a duration-forgery bug (LMS-16). Both were fixed in the sprint.
- **Tests proven to fail on old code.** The new tests were shown failing on the pre-fix code, in scratchpad copies, not just passing on the new code.
- **Backend challenged the design.** The backend developer caught two flaws in the tech lead's design snippets (an `isIsoDate` `RangeError` and a migration collision crash) before they shipped.
- **Frozen-snapshot reviews worked** (retro item 3): reviews were stable and findings traceable to a commit.
- **Re-running beats trusting.** The orchestrator's re-runs caught a flaky test (LMS-20 AC4, a float compare against the client clock) that the agent report had called green. It was fixed in `7315954` and `npm test` ran 3 times green.
- **QA closed a hygiene gap with proof:** BUG-5 (orphaned e2e servers) was found, fixed and demonstrated.

### To improve
- **WIP commits captured a temporary file state.** The periodic hook-driven WIP commits snapshotted a file mid-check; backend had to warn. Mutation checks now run in scratchpad copies.
- **A relay message was lost.** A PO relay arrived after the PO had finished and had to be re-sent. Relay to a running agent is not guaranteed; verify the change in the artefact.
- **Interruption and idle time.** A usage-limit stop on 2026-12-02 interrupted 4 agents and the sprint sat about 19 days before resuming. Resumed agents continued from saved work, but momentum and context were lost.
- **The sprint board went stale.** `sprint-2.md` showed T9 to T14 "To do" long after they finished because the Scrum Master was not re-run mid-sprint (no stand-up on days 2 to 19).
- **All points burned on the last day.** Acceptance happened at the end, so the burndown is flat then a cliff; early acceptance per story would show real progress.
- **PR and branch hygiene.** PR #1 and branch `ci-failure-check` (Sprint 1) are still open because this environment cannot close or delete them. This is a stakeholder action.
- **CI-evidence stories cannot be fully accepted without a PR.** LMS-15, 14, 12 again ended "accepted with conditions" because the PR does not exist (the environment cannot create one). Branch-push runs do not satisfy the PO's conditions.
- **Estimate drift.** LMS-16 was committed at 3 and took about 5 (server, UI, UX note, e2e).

### Action items (for Sprint 3)
| # | Action | Owner | Due |
|---|---|---|---|
| 1 | **Close the CI conditions:** after the stakeholder opens the PR, record the PR-event run URLs for LMS-15 AC3, LMS-12 AC6, LMS-14 AC6 (two green runs, second with a cache hit) and the red-path run for LMS-14 AC5; burn the 5 points. Also record the first Dependabot PR after merge. | devops-engineer (stakeholder: open and merge the PR) | Sprint 3 start |
| 2 | **Stakeholder clean-up:** close PR #1, delete branch `ci-failure-check` and any throwaway red-path branch. | stakeholder (scrum-master reminds) | Sprint 3 start |
| 3 | **Finish Sprint 2 docs (DoD #6):** **Done:** `CHANGELOG.md` 1.2.0, README 400 messages and validation section, ops note for colliding untrimmed emails (`docs/ops/runbook.md` section 11). **Still open:** tech review m2 is still "Open" in `sprint-2-review-tech.md` (line 104; it is LMS-18), so set its status to match. ADR-0004 (c)/(d): review edits were applied by the tech lead (status line of the ADR), but the ADR has no explicit note that LMS-20 fixed the heartbeat grace, so the tech lead confirms or adds that line. | devops-engineer (done), tech-lead | Sprint 3 start |
| 4 | **Keep the board current:** run a stand-up after every group and after any interruption or resume; the orchestrator re-runs the Scrum Master on resume. | scrum-master, orchestrator | Sprint 3, every group |
| 5 | **Accept per story:** PO accepts each story as it passes QA instead of at the end, so the burndown moves during the sprint. | product-owner | Sprint 3 |
| 6 | **Verify relays in the artefact:** when a message goes to a running agent, confirm the file changed; resend if the agent has already finished. | orchestrator, scrum-master (check at each group end) | Sprint 3 |
| 7 | **Re-run rule:** the orchestrator re-runs `npm test` (x3 for anything touching timing) and `npm run e2e` before accepting an agent's "green". Add a timing-dependent test check (use the server's clock, not the client's) to the review checklist. | tech-lead (checklist), qa-engineer | Sprint 3 |
| 8 | **Mutation checks in scratchpad copies only**, never in the working tree, so WIP commits cannot capture a deliberate failure. Add the rule to the task rules. | scrum-master (rule), all agents | Sprint 3 |
| 9 | **UX review per UI task as it lands**, including late additions such as the LMS-16 UI; ux-designer reviews before QA e2e is finalised. | ux-designer | Sprint 3 |
| 10 | **Plan for interruption:** commit WIP often (kept), note in the board which task each agent was on when a limit stops it, and re-estimate when mid-sprint bugs are added (LMS-16 3 → about 5). | scrum-master, tech-lead | Sprint 3 |
| 11 | **Sprint 3 planning inputs:** the stakeholder answers the four ADR-0004 questions (privacy and third-party scripts, terms and Vimeo-first, duration source of truth, vendor-side failures) and the PO list of 5 decisions the stakeholder may overrule; then LMS-4a/4b can move to Ready. | stakeholder, product-owner | Sprint 3 planning |

## Sprint 3: iteration 3 (2026-12-22)
**Outcome:** **20 of 20 committed points accepted** (LMS-18, 17, 25, 22, 6, 5a, 5b) plus the stretch LMS-19 (1): planned scope **21**. LMS-42 (2) was brought forward from Sprint 4 and is reported separately. About 7 to 7.5 points of unplanned security hardening (Q1 quiz-settings validation, Q2 XSS-sink audit, Q3 server URL validation) were absorbed, so the real effort was about 30 points against a capacity of 20. `npm test` 315/315 (x3) and `npm run e2e` 132 green at `6dc487d`, after CI failed on the last day on a real app race (BUG-8, see below). Tech review (snapshot `6c38fc3`) 0 Blocker / 0 Major; UX 0 Blocker / 0 Major. Details: `docs/scrum/sprints/sprint-3.md`.

### Sprint 2 action items: status (evidence in `sprint-3.md`)
| # | Action item | Status |
|---|---|---|
| 1 | CI conditions on the PR run, burn 5 pts | **Open, stakeholder.** No PR-event run exists; branch-push runs prove `npm ci` and a cache miss then hit only. |
| 2 | Close PR #1, delete `ci-failure-check` | **Open, stakeholder** (the environment cannot do it). |
| 3 | Sprint 2 doc leftovers | **Done.** Review m2 is recorded as LMS-18 (accepted this sprint); ADR-0004 states that LMS-20 and LMS-16 closed the burst and duration flaws. |
| 4 | Stand-up after every group and after any resume | **Not applied.** The board stayed at the Day-1 stand-up until close, through two usage-limit stops. |
| 5 | PO accepts each story as it passes QA | **Applied.** Three acceptance rounds; the first came after the account-security stories, not at the end. |
| 6 | Verify relay messages in the artefact | **Partly.** The PO found the QA verdicts were not in the repo; QA wrote `docs/qa/sprint-3-verdicts.md`. |
| 7 | Orchestrator re-runs `npm test` x3 and e2e before trusting "green" | **Applied, with a gap.** The re-runs found the deliberate TODO test, but they ran on a working tree where the new e2e files were untracked, so CI first ran them on the last day and failed (BUG-8). |
| 8 | Mutation checks only in scratchpad copies | **Applied** (QA and the tech review both used scratchpad copies). |
| 9 | UX review per UI task as it lands | **Applied.** Majors M1 (T9) and M2/M3 (T15) were found and fixed before acceptance. |
| 10 | Re-estimate mid-sprint bugs; record interruptions | **Partly.** The PO re-estimated in the backlog, but the board's Scope changes and Interruptions logs were empty until close. |
| 11 | Sprint 3 planning inputs | **Done.** |

### Went well
- **All committed scope delivered, with the stretch.** 20 of 20, plus LMS-19; the cut order was never used.
- **Reviews found real, older defects and the team fixed them in the sprint.** The tech review's m2 became Q1 to Q3: validation gaps and two real stored-XSS holes already in the product (a `javascript:` URL in the PDF iframe and a thumbnail CSS `url()` breakout), now covered by a permanent `test/e2e/xss-sinks.e2e.cjs`.
- **Evidence was concrete and independent.** QA verdicts with named tests and mutation checks in scratchpad copies; a tech review on a frozen snapshot using probes; the PO read the named tests and counted them.
- **The orchestrator re-run rule worked** (Sprint 2 item 7): re-runs found the deliberate TODO and kept the counts honest (293, 295, 312).
- **UX review per task caught Majors early:** a route guard gap (a learner could open the builder by URL), unlabelled Add-question fields and a review that showed the right answer by colour only.
- **Design before build held.** ADR-0007 and design notes let the LMS-5a/5b chain land without contract churn; the shared enrolment helper was extracted with `test/enrollments.test.js` unedited and green.
- **Stakeholder decisions D1 to D7 were taken early** and the Sprint 4 groundwork (ADR-0006, 0008, 0009, the token-isolation spike, the risk register and the DPO draft) stayed documents only, with no Google-contacting code.

### To improve
- **Capacity had no buffer.** 20 committed against 20 meant the review-driven hardening (about 7 to 7.5 points) and LMS-42 (2) came on top. The real effort was about 30. It worked because the committed items finished, not because the plan allowed for it.
- **`public/app.js` was the serial critical path all sprint.** About 1,780 lines in one file (T5 to T24 plus Q2, BUG-7 and the minors) meant one frontend agent, one writer, and every UX review and e2e task queued behind it.
- **XSS sinks were found late.** The 22 unescaped or unsafe interpolations were caught by a tech-review minor, not by a check. A static guard against unescaped interpolation would have found them earlier.
- **The board went stale again.** No stand-up after any group; the Day-1 board was the only one until close. Interruptions, scope changes and the mid-sprint tasks (LMS-42, BUG-6, Q1 to Q3) were not on it. The PO's acceptance log, not the board, was the source of truth.
- **QA verdicts were not in the repo** until the PO asked (relay and artefact check, item 6).
- **Orphaned servers, twice.** Both came from agents starting servers with a bare `&` in scratch scripts, outside the harness that has the parent-death watchdog.
- **A wrong test looked like a flake.** QA found the first-word name rule; the time spent assuming non-determinism was wasted.
- **The e2e suite grew to about 130 tests** (from 62), run serially at `--test-concurrency=1`. Runtime is now a cost of every re-run.
- **Two usage-limit stops** interrupted agents. They resumed from saved work, but the board did not record where each agent was.
- **The new e2e files were untracked for most of the sprint, so CI first ran them on the last day.** The `e2e` job failed on `02c43a4` and `8bd882f` (130 of 131). A fresh clone passed 131/131 locally, so it looked environment-specific. Job logs need auth, so devops added a failure-only step emitting public `::error`/`::notice` annotations; the first annotation run named the test (path-certificates AC1/AC6, `Cannot set properties of null (setting 'innerHTML')`). QA reproduced it deterministically (a delayed response against a navigation) with the stack (`onCourseProgress`, `app.js:553`). It was a **real app race**, not a test flaw: a late response wrote into a view the user had left. Fixed with router render ids (BUG-8, 16 guarded places) and a deterministic regression test; tech-lead delta review 2 found 0 Blocker/Major; CI green on all 4 jobs at `6dc487d`, also under 4x CPU throttle. QA's DejaVu-only font stress run also exposed a 1 to 4 px overflow (sr-only cells in tables), fixed with `.table-wrap { position: relative }`. Lesson: untracked tests are unverified tests, and local "green" on a working tree is not CI.
- **External CI evidence is still outstanding** for Sprint 2 (and now Sprint 3), because the environment cannot open a PR.

### Action items (for Sprint 4)
| # | Action | Owner | Due |
|---|---|---|---|
| 1 | **Close the CI conditions:** after the stakeholder opens the Sprint 2 PR, record the PR-event run URLs (LMS-15 AC3, LMS-12 AC6, LMS-14 AC6) and the `chromium-nope` red-path run (LMS-14 AC5), burn the 5 points. Same for the Sprint 3 PR: all 4 jobs green, including `docker` for LMS-42 AC5. | devops-engineer (stakeholder opens and merges the PRs) | Sprint 4 start |
| 2 | **Stakeholder clean-up and decisions:** close PR #1, delete `ci-failure-check`; decide **D8** (LMS-47); designate the data-protection owner and the gate sign-off owner; send `docs/compliance/dpo-review-request.md`. Gates G1 to G10 stay NOT SIGNED OFF, so nothing Google-contacting is built. | stakeholder (scrum-master reminds at planning) | Sprint 4 planning |
| 3 | **Finish the Sprint 3 docs against the final code:** re-review the uncommitted delta (Q1 to Q3, BUG-7, T25 minors) since snapshot `6c38fc3`, and update `CHANGELOG.md` and the README (the CHANGELOG 1.3.0 text still shows the 295/117 counts and "pending final review" for LMS-6, 5a, 5b; Q1 to Q3 new 400 messages; LMS-42 runbook SQL). | tech-lead (review), devops-engineer (docs) | Before the Sprint 3 PR |
| 4 | **Add a 25 to 30 percent buffer for review-driven work** when planning: commit about 15 to 16 points of a 20 to 21 point capacity, and name the buffer in the plan. Use 20 to 21 as capacity, never the 30 points this sprint really took. | product-owner, tech-lead | Sprint 4 planning |
| 5 | **Split `public/app.js` into ES modules** (a refactor story, no behaviour change, proven by the full e2e suite): per-area modules (auth, courses, quizzes, paths, certificates, shared helpers). Estimate and place it in Sprint 4 or 5 so two frontend tasks can run in parallel. | tech-lead (design and estimate), frontend-developer | Sprint 4 or 5 (PO decides at planning) |
| 6 | **Static CI guard against unescaped interpolation:** a unit test (like the SQL guard in `test/sql-scope.test.js`) that scans `public/*.js` template literals and fails on an interpolation that is not `esc()`, a numeric id, or an allow-listed helper; plus URL sinks only through `safeUrl()` / `cssUrl()`. | tech-lead (rule), qa-engineer (test) | Sprint 4 |
| 7 | **XSS-sink audit as a Sprint-start task for new UI work:** each UI story's design note lists its new sinks; the frontend runs the audit checklist before UX review. `test/e2e/xss-sinks.e2e.cjs` is extended by each UI story. | tech-lead, frontend-developer | Sprint 4, every UI story |
| 8 | **Ban bare `&` server starts in scratch scripts:** use the e2e harness (parent-death watchdog) or `trap 'kill $PID' EXIT`. Add to the task rules and to `docs/qa/temp-servers.md`; the Scrum Master checks `pgrep -af server/server.js` at the end of each group. | scrum-master (rule), qa-engineer (doc), all agents | Sprint 4 |
| 9 | **Keep the board live:** a stand-up after every group and after every resume; the mid-sprint tasks, scope changes and interruptions are written on the board when they happen, not at close. The orchestrator re-runs the Scrum Master at each group end and on every resume. | scrum-master, orchestrator | Sprint 4, every group |
| 10 | **Write QA verdicts into the repo as each story passes** (`docs/qa/sprint-<N>-verdicts.md`), and have the PO cite them. | qa-engineer, product-owner | Sprint 4 |
| 11 | **E2E runtime:** measure the suite (about 130 tests, serial), then parallelise by file with separate temp DBs and ports (or shard in CI), keeping the orphan-server watchdog. Report the runtime in each verdict. | qa-engineer, devops-engineer | Sprint 4 |
| 12 | **Check a "flake" for a wrong test first:** before calling a failure non-deterministic, QA states the rule the test assumes and checks it against the code and spec. Add to the QA checklist. | qa-engineer | Sprint 4 |
| 13 | **Commit tests with the story, or at least push daily,** so CI runs them early. An untracked test file is an unverified test. | all agents; qa-engineer (commits e2e files with the verdict) | Sprint 4, every story |
| 14 | **Check `git status` for untracked test files at every stand-up and group end,** and before the orchestrator accepts a "green". | orchestrator, scrum-master | Sprint 4, every group |
| 15 | **Keep the failure-annotation CI step and the stack-in-page-errors e2e helper as standard tooling** (document them in `docs/ops/runbook.md` or `docs/qa/`). | devops-engineer, qa-engineer | Sprint 4 |
| 16 | **Add an opt-in throttled e2e run (`E2E_CPU_THROTTLE`) to the CI matrix or a nightly job,** so timing races like BUG-8 show up before the last day. | devops-engineer, qa-engineer | Sprint 4 |
| 17 | **Async DOM writes go through the render-id / `alive()` pattern.** Write a short frontend guideline and add it to the static guard idea (action item 6): a check that async view code uses `alive()` before touching the DOM. | tech-lead (guideline), frontend-developer, qa-engineer (guard) | Sprint 4 |
| 18 | **Run the e2e suite on a fresh clone before declaring "green locally"** (`git clone` into the scratchpad, `npm ci`, run). It is cheap and, here, narrowed the diagnosis. | qa-engineer, orchestrator | Sprint 4, before each PR |

### Sprint 4 inputs
- **Stakeholder decisions D1 to D7 (2026-12-22):** bulk video-link import, no YouTube Data API; a data-protection-owner review before any external embed; consent-controlled embed with no Google request before consent; a passed assessment for courses with third-party video; investigate HttpOnly/Secure/SameSite cookies; approve security headers; no Google-contacting code until all gates are signed.
- **Open gates:** G1 to G10 are all NOT SIGNED OFF, with no owner designated. Track S (LMS-39 headers and CSP, LMS-40 cookie spike, LMS-32 certificates need an assessment, and LMS-41 only if LMS-40 says go) and Track P (LMS-26, LMS-28/29; LMS-42 is already delivered) are approved in principle; the YouTube player, the Data API and production release stay on hold.
- **D8 (LMS-47)** pending: block, allow or allow-list staff-pasted external video and image URLs; it shapes the CSP in LMS-39.
- **Capacity 20 to 21**, with the buffer from action item 4. Sprint 4 should also carry the leftovers: LMS-21, 23, 24, 38, 45, 46, and the `app.js` split if the PO places it there.
