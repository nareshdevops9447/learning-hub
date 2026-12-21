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
