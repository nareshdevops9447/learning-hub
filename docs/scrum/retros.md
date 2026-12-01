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
