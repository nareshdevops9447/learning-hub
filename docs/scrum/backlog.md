# Product Backlog: Learning Hub LMS
Owner: product-owner · Ordered by priority (top = next). Format and rules: `.claude/agents/product-owner.md`.

**Sprint 1 candidates (capacity 20, planned 18 points, estimates confirmed by tech lead at Sprint 1 planning):** LMS-1 (3), LMS-2 (5), LMS-7 (5), LMS-3 (5).
**Proposed Sprint 1 goal:** Make Learning Hub safe to release: every change is built, containerised and regression-tested automatically, accounts are protected by lockout and admin-issued password resets, and learners and managers are warned in-app before compliance training goes overdue.
If capacity runs short, LMS-3 is the scope to drop (it is last in order).

**Sprint 1 review (PO, 2026-11-30).** Evidence: `npm test` 45/45, `npm run e2e` 28/28 (journeys 11, auth 9, notifications 8), tech-lead review (0 Blocker; M1 and M2 closed), UX review (0 Blocker, all Majors fixed), QA "Ready for PO acceptance" for LMS-2, LMS-7 and LMS-3, BUG-1 fixed.
| Story | Verdict | Points burned |
|---|---|---|
| LMS-2 | Accepted | 5 |
| LMS-7 | Accepted | 5 |
| LMS-3 | Accepted | 5 |
| LMS-1 | Accepted (conditions met 2026-12-01, see LMS-1 condition check) | 3 |
**Sprint 1 velocity: 18/18 points** (all four stories Accepted; LMS-1's conditions were met on CI on 2026-12-01).
Sprint-close condition for all four (DoD #6): devops finalises the `CHANGELOG.md` 1.1.0 entry (drop "release candidate", remove the stale "notifications e2e in progress" known issue) and fixes the README image line (`node:22-alpine` → the pinned `node:22.23.5-alpine3.24`).

## Sprint 2 (hardening) · capacity 20 · committed 19 points · **velocity 14 burned, 19 after the CI conditions in the Sprint 2 review below**
**Sprint 2 goal (approved by the stakeholder, 2026-12-01):** Close the security and data-quality gaps found in Sprint 1 (sessions revoked on every password change, validated emails and due dates, fully parameterised SQL, automated dependency updates), keep the now-proven CI pipeline reliable and supported (Node 24-ready actions, no flaky browser install), and find out whether YouTube/Vimeo lessons can keep the anti-skip rule.

**Committed (in order):** LMS-9 (2), LMS-8 (1), LMS-11 (2), LMS-10 (3), LMS-15 (1), LMS-14 (2), LMS-12 (2), LMS-13 (2, timebox), LMS-20 (1, Critical bug added mid-sprint), LMS-16 (3, bug added mid-sprint) = **19 points**. Estimates were confirmed by the tech lead at planning: LMS-10 was raised from 2 to 3 and LMS-12 from 1 to 2, so the planned total was 15, not 13 (header corrected 2026-12-01, flagged by the scrum master). The LMS-20 and LMS-16 points are PO guesses until the tech lead confirms them.
- **Spare capacity:** 1 point. Sprint 3 features are **not** pulled in (stakeholder decision). Of the 5 spare points after planning, 4 went to two Must bugs in the video anti-skip rule, found by the LMS-13 spike and its backend peer review (added by the orchestrator on 2026-12-01). They are not new feature scope. **If the tech lead's estimates push the total above 20**, LMS-12 (2) moves to Sprint 3 first. It is the existing drop candidate, and nothing in Sprint 2 depends on it.
- **Order note:** LMS-15, LMS-14 and LMS-12 all edit `.github/workflows/ci.yml`, so they must run one after another in that order (rule: no parallel edits of the same file). Doing LMS-15 first keeps the first Dependabot PRs small. LMS-20 and LMS-16 both edit the progress route in `server/server.js`, so they run one after the other (LMS-20 first, because it is Critical and smaller). Neither may run in parallel with another task that edits `server/server.js`, and LMS-16's UI must not run in parallel with other `public/app.js` tasks.
- **Drop candidate** if capacity runs short: LMS-12 (it is last among the build items and nothing depends on it). LMS-20 and LMS-16 are Musts and are **not** drop candidates.
- **PO-side Ready:** every item has a persona, a benefit, Given/When/Then criteria and no open stakeholder questions. Design notes are in place for LMS-8 to LMS-15, and the UX notes for the two items with UI exist (`docs/design/LMS-10-email-validation.md`, `docs/design/LMS-11-due-date-validation.md`). Before their tasks start, the tech lead adds design notes to LMS-20 and LMS-16, and the UX designer adds a short UX note for LMS-16's Duration field and learner notice.

**Stakeholder decisions (2026-12-01):**
1. **Scope:** Sprint 2 is the hardening set above. Sprint 3 is features: LMS-4 (YouTube/Vimeo lessons, only if LMS-13 says go), LMS-6 (question bank), LMS-5 (learning paths). Together they finish the backlog.
2. **LMS-11:** due dates in the past are **allowed** when assigning, and they show as overdue straight away. Only malformed or impossible dates (not a real `YYYY-MM-DD`) are rejected with 400.
3. **Delivery:** one branch and one PR per sprint (Sprint 2: branch `sprint-2`).
4. **LMS-12:** the repo is `nareshdevops9447/learning-hub`, and the Dependabot config is a file in the repo (`.github/dependabot.yml`). A committed `package-lock.json` must not break the zero-runtime-dependency rule: `dependencies` stays empty, and `playwright` is the only devDependency.
5. **LMS-14/15:** CI is green on `main`. LMS-14's root cause (the Playwright install failure in one run) cannot be read from the logs without auth, so a mitigation (retry plus cache) is accepted instead of a root-cause fix.

**Questions for stakeholder (Sprint 3 planning).** These come from ADR-0004 (`docs/adr/0004-third-party-video-lessons.md`, LMS-13 spike). The team has **not** answered them. LMS-4a and LMS-4b stay "Ready pending stakeholder" until they are answered.
1. **Third-party scripts and privacy:** is it acceptable that Google or Vimeo scripts run in the app's origin, where they could read the learner's sign-in token, and that learner viewing data goes to those vendors? Is a consent or privacy notice needed?
2. **Terms of service, and Vimeo first:** who confirms YouTube and Vimeo terms compliance (legal or you)? If nobody can confirm the official YouTube IFrame API reference and Developer Policies before Sprint 3 planning, is it acceptable to ship Vimeo (LMS-4b) first and hold YouTube (LMS-4a)?
3. **Duration source of truth:** do you accept a staff-entered (editor pre-filled) duration as the source of truth for third-party lessons? If staff enter it wrongly, completion becomes too easy (too short) or needs more than one viewing (too long).
4. **Vendor-side failures:** do you accept that vendor-side problems (video removed, made private or region-blocked, or ads shown) can stop a learner completing the lesson until staff fix it?

## Sprint 2 review (PO, 2026-12-21, branch `sprint-2`, commit `f7b04df`)
Evidence (re-run by the orchestrator): `npm test` x3 = 191/191, `npm run e2e` = 62/62 with 0 todo, no stray servers. Tech-lead reviews: snapshot `50aaef7` 0 Blocker / 0 Major; T19 on `7315954` 0 Blocker and 1 Major (LMS-16 e2e missing), now closed by `test/e2e/video-integrity.e2e.cjs`; n1 to n4, m1, m3, m4 all Fixed (`docs/scrum/sprints/sprint-2-review-tech.md`; **m2 is still "Open" there, see LMS-18**). UX review (`docs/design/sprint-2-ux-review.md`): 0 Blocker, M1 and M2 fixed, m5 accepted, m8 and m9 open (now LMS-21, LMS-22). I read the named tests, not only the reports.

| Story | Verdict | Points | Evidence, by AC (named tests) |
|---|---|---|---|
| LMS-9 | Accepted | 2 | AC1 to AC5 and AC7: `test/users.test.js` "LMS-9 AC1" ... "AC7" (sessions, lock, own session kept, no-change values, 400 saves nothing, 404/403/401). AC6 (one transaction): tech lead confirmed `tx()` in review. |
| LMS-8 | Accepted | 1 | AC1 `test/sql-scope.test.js` "LMS-8 AC1" (plus the stricter m1 template-literal guard); AC2 to AC4 "LMS-8 AC2/AC3/AC4". |
| LMS-11 | Accepted | 2 | AC1 to AC5: `test/enrollments.test.js` "LMS-11 AC1/AC2" (each value x 3 roles), "AC2 ordering", "AC3", "AC4", "AC5" (notifications, report, dashboard). AC6 to AC7: `test/e2e/validation.e2e.cjs` "LMS-11 AC6", "AC7", "AC6/AC7 ... 375px light and dark", plus TZ and XSS tests. Bonus: BUG-3 fixed. |
| LMS-10 | Accepted | 3 | AC1 to AC5: `test/users.test.js` "LMS-10 AC1" to "AC5", the UNIQUE race, the `emailHint` guard and the migration test. AC6 and AC7: `test/e2e/validation.e2e.cjs` "LMS-10 AC6" (x5 variants) and "AC7 ... 375px light and dark". |
| LMS-15 | Accepted with conditions | 1 (burns when met) | Proven now: AC1 (versions, tech-lead table), AC2 (`test/ci-config.test.js` "LMS-15 AC2", mutation-tested), AC4 (matrix unchanged). **AC3 not provable until the PR run exists.** |
| LMS-14 | Accepted with conditions | 2 (burns when met) | Proven now: AC1 and AC4 (`ci-config.test.js` "LMS-14 AC1/AC4" x2, plus the bash simulation of the retry script), AC2 and AC3 (cache key test "LMS-14 AC2/AC3"). **AC5 and AC6 need CI runs.** |
| LMS-12 | Accepted with conditions | 2 (burns when met) | Proven now: AC1 to AC5 and AC7 (`ci-config.test.js` "LMS-12 AC1" to "AC4", "AC7"; lockfile integrity checked by the tech lead against the registry). **AC6 needs the PR run.** |
| LMS-13 | Accepted (spike, on its ADR) | 2 | AC1 to AC5: ADR-0004 exists (status Proposed), answers a to f, recommends Go with reduced scope, peer review done (`docs/adr/0004-review-backend.md`), no production code in the spike, LMS-4 split into 4a and 4b on 2026-12-01. ADR stays Proposed until the stakeholder answers the four questions. |
| LMS-20 | Accepted | 1 | `test/video-integrity.test.js` "LMS-20 AC1" to "AC5" (burst, any frequency, honest 1x and 2x, concurrent, failed beat); AC6 e2e: Sprint 1 anti-skip journey green plus `LMS-20: a forged burst of 100 heartbeats from the learner page ...` in `video-integrity.e2e.cjs`. |
| LMS-16 | Accepted | 3 committed (5 actual) | AC1 to AC7: `test/video-integrity.test.js` "LMS-16 AC1" to "AC7". AC8 to AC11: `test/e2e/video-integrity.e2e.cjs` "AC8" (x4), "AC9" (client, server, double-click), "AC10" (x3), "AC11 ... 375px light and dark", plus "BUG-4". AC12 met. Tech-lead Major M1 is closed. Demo seed is clean (0 of 4 video lessons without a duration). |
| BUG-3 | Accepted | n/a (bug found in sprint) | `test/enrollments.test.js` "BUG-3 ..." (`"45"`, `{}`, `null`, `[]`, `["x"]`, numeric string, `0`, `1.5`, `-4` x 3 roles, nothing written) and "T19 n1" (unknown and unsafe ids give 400, nothing written). |

**Velocity.** Committed 19. Accepted outright: 14 (LMS-9 2, LMS-8 1, LMS-11 2, LMS-10 3, LMS-13 2, LMS-20 1, LMS-16 3). Accepted with conditions: 5 (LMS-15 1, LMS-14 2, LMS-12 2). **Sprint 2 velocity: 14 burned now, 19 once the CI conditions are met** (LMS-16's extra effort, about 5 actual, is recorded but not re-planned).

**Conditions (same model as LMS-1).** Not rejected and not split: all code and tests exist, the gap is CI evidence that cannot exist before the sprint PR does.
1. **LMS-15 AC3:** the sprint PR's CI run has all 4 jobs green and its annotations contain no "Node.js 20 actions are deprecated" warning. Run URL in `CHANGELOG.md`.
2. **LMS-12 AC6:** the same run shows the `e2e` job green with `npm ci`. Run URL in `CHANGELOG.md`.
3. **LMS-14 AC6:** two consecutive green PR runs with the same Playwright version, the second showing "Cache restored from key". Both URLs in `CHANGELOG.md`.
4. **LMS-14 AC5:** one run on a throwaway branch with the browser name `chromium-nope` shows `attempt 1/3` to `3/3`, the job failing at the step named "Install Playwright browsers ...", and the upload step passing. Run URL in `CHANGELOG.md`; the stakeholder deletes the branch.
5. If any of these shows a real defect, the story goes back to Ready with a bug. The orchestrator also reads the newest commits' CI runs (not yet read) before the PR.
6. **Sprint-close condition for all stories (DoD #6):** `CHANGELOG.md` has no Sprint 2 entry yet. Devops adds the 1.2.0 entry (stories, the new 400 messages, the CI run URLs above, the `ci-retry.sh` script, the ops note for untrimmed colliding emails from tech review i2), and the README lists the new 400 messages. I accepted the stories on the same basis as Sprint 1 (docs closed at sprint close); if the entry is missing at close, the acceptance stands but the sprint is not closed.

**Stakeholder-approved decisions (2026-12-22).** Taken by the PO or the team during Sprint 2 (recorded 2026-12-21) and approved by the stakeholder on 2026-12-22. All four are retained as they are.
1. **LMS-16 fails closed (approved):** a video lesson with no staff-set length cannot be completed, until staff set a length. Learners can still watch, and resume works. Effect: any legacy video lesson with a 0 length blocks completion and certificates for that course until fixed (LMS-22 makes them visible). The demo seed is unaffected. Rationale: a fixed floor was rejected because it is wrong for short and long videos. Affects LMS-16, LMS-22.
2. **Completions gained through the old exploits are not revoked (approved)** (the heartbeat burst, the forged duration). Rationale: nothing records how they were earned, so they cannot be told apart. Past certificates stay valid. Affects LMS-20, LMS-16.
3. **A manager gets 400 (not 403) for an enrolment request that names a user id that does not exist (approved)** (`Unknown user id`, tech review n1). The 403 for a real user outside their team is unchanged. Rationale: a clear validation error; the small information difference (a manager can learn that an id does not exist) is accepted. Affects BUG-3 and the enrolment endpoints.
4. **Staff must set a duration on the next edit of a legacy video lesson (approved), even a title-only edit** (it returns 400 until they do). Rationale: closes the fail-closed gap in decision 1 at the point staff touch the lesson. Affects LMS-16, LMS-20 (duration is the base of the server cap), LMS-22.

Also unchanged: past due dates are accepted and shown overdue at once (decided 2026-12-01).

**ADR-0004 answers (stakeholder, 2026-12-22).** Question 3 (duration source of truth): **YES**. The staff-entered duration stays authoritative for LMS completion calculations. Questions 1, 2 and 4 are **not answered**; they are deferred to the Sprint 4 compliance review and LMS-4a and LMS-4b stay "Ready pending stakeholder". Delivery: the stakeholder opens and merges the Sprint 2 PR and handles PR #1 and the `ci-failure-check` branch. The CI conditions on LMS-12, LMS-14 and LMS-15 above still depend on the pull-request runs once the PR is open.

**Leftovers logged.** LMS-21 (toast behind dialog, UX m8), LMS-22 (No length set badge, UX m9), LMS-23 (due-date error wording, UX m5), LMS-24 (Add-user single POST assertion, BUG-2 follow-up), LMS-25 (role validation, tech review i5). Already logged: LMS-17, LMS-18 (this is tech review m2, still open: an admin password change does not cancel outstanding reset links), LMS-19. Not logged, no action: UX m7 (optional trim of `aria-describedby`), tech review i1, i3, i4 (accepted risks). The README mention of the new 400 messages is devops's (condition 6).

## Sprint 3 (PO plan, 2026-12-22; branch `sprint-3`; awaits stakeholder approval) · capacity 20 · **committed 20 points + 1 stretch (tech-lead estimates)**
**PO capacity decision (2026-12-22, after the tech lead's design; supersedes the "committed 18" figures below).** The tech lead's estimates total 22 (LMS-25 raised 1 to 2, LMS-5a raised 5 to 8). Past velocity was 18 (Sprint 1) and 19 (Sprint 2), so 22 is not realistic. Decisions:
1. **LMS-25 AC5 (`manager_id` check) is declined** (see LMS-25), so LMS-25 is **1 point** again and the total is **21**. The check is not part of the stakeholder's "role validation" and is split into LMS-38 (Could, later).
2. **LMS-19 (whitespace-only passwords, 1) becomes the stretch item.** It is the only item the stakeholder said to fold in "if it fits", it runs last in the serial user-route chain, and it is the cheapest cut. **Committed = 20:** LMS-18 (1), LMS-17 (1), LMS-25 (1), LMS-22 (1), LMS-6 (5), LMS-5a (8), LMS-5b (3). **Stretch = LMS-19 (1), done only if the user-route tasks finish early.** Expected total with the stretch is 21, one point above the best past velocity; that is an accepted risk, not a plan to burn 21.
3. **LMS-5b (path certificate) is stakeholder-named scope** ("Learning Paths, Certificates"). It is **not** demoted to a stretch. **Scope-cut order if the sprint runs short:** (a) LMS-19 first (already the stretch); (b) LMS-24 and LMS-21 stay out of the sprint entirely (no spare capacity, so the earlier "spare 2 points" fill is **cancelled**); (c) only if LMS-5a is badly late, **LMS-5b moves to Sprint 4 as the last cut** and the stakeholder is told at once. LMS-5a is never cut without LMS-5b. LMS-18, 17, 25 and 22 (stakeholder priorities 1 and 2) and LMS-6 are never cut.
4. **Assumption A6 is accepted** (see below). Tech-lead note recorded: **register and reset reject a non-string password such as the number `123456` with 400 (they used to coerce it) ONLY if LMS-19 is built.** LMS-17 is length-only and changes `POST /api/users` only. If LMS-19 is cut, register and reset behave as today. The UI always sends strings and no baseline test sends a non-string.

*Older text below this box was written before the tech-lead estimates; where it disagrees with the box (totals, spare capacity, LMS-19 as committed, LMS-5a 5 points, LMS-25 1 point with AC5), the box wins.*

### Sprint 3 acceptance log and PO decisions (2026-12-22)
**Accepted (per story, as each passes QA; retro action 5): LMS-18, LMS-17, LMS-25, LMS-19, with one remaining condition.**
Evidence: QA verdict "Ready for PO acceptance" for the four stories as reported by the orchestrator (QA bug log `docs/qa/bugs.md`; I could not find a separate verdict line in `docs/qa/`, so this rests on the orchestrator's report); orchestrator re-runs `npm test` 293/293 three times and the baseline test files are byte-identical to Sprint 2 (`git diff` against `1a2d951` empty); UX review T6 has 0 Blocker and 0 Major with its 5 minors fixed. I read the named tests rather than only the reports:
| Story | Pts | Verdict | Evidence by criterion (named tests) |
|---|---|---|---|
| LMS-18 | 1 | Accepted | AC1: `test/reset-links.test.js` "LMS-18 AC1" (cancel, new password works) and the used-links-kept test; AC2: "LMS-18 AC2" for each of absent, `""`, `null`; AC3: "LMS-18 AC3"; AC4: "LMS-18 AC4" fault-injection rollback (stronger than the review-only criterion); UI: `account-security.e2e.cjs` "LMS-18: saving signs the user out, cancels the reset link, and shows the exact toast" and the warning tests at 375px light/dark. |
| LMS-17 | 1 | Accepted | AC1 and AC3: `test/user-validation.test.js` "AC1: POST /api/users with password ..." and "AC3: password ... keeps the required message"; AC2: "AC2: a password of exactly 6 characters ..."; AC4: e2e "LMS-17 AC4" (client error with no request; real server 400 inline), plus the Edit-user and 6-character UI tests. |
| LMS-25 | 1 | Accepted | AC1: "AC1: POST ... with role" and "PUT ... saves no field of the body"; AC2: "every valid role is accepted" and the 403 test; AC3 and the added AC4: "POST returns the first failing check in order" and "PUT returns the password error before the role error"; UI: e2e "LMS-25 ..." (labels, inline error on the select, 375px). `manager_id` (old AC5) is not built, as decided (LMS-38). |
| LMS-19 | 1 | Accepted | AC1: "AC1: a whitespace-only password ... is refused on all four routes and nothing is saved" and the non-string test; AC2: "surrounding spaces are kept exactly as sent on all four routes"; AC3: e2e "LMS-19 AC3" for register and reset (link stays usable) and Add/Edit user. |
Points: LMS-18, 17, 25 burn 3 of the committed 20; **LMS-19 (the 1-point stretch) is delivered**, so it counts toward velocity.
**Accepted deviation (LMS-19 AC3, register form only):** the register form blocks only a whitespace-only password inline; a short non-blank password is sent to the server and shown in the form-level alert. Reason: a baseline test (`test/e2e/validation.e2e.cjs` lines 271 to 275) relies on that behaviour and may not be edited. Server rules are unaffected. Documented here; no change to the story.
**Remaining condition (not a rejection):** the tech-lead final review T28 (Definition of Done #3) at sprint end has no open Blocker or Major finding for these four stories. Until then they are "Accepted" per story and the sprint is not closed. Also still needed: README and `CHANGELOG.md` entries for the new 400 messages (DoD #6, devops at sprint close).

**PO decisions on QA's ambiguities (these amend the stories; the stories' wording below is the original, this list wins)**
| # | Question | Decision | Code or UX change? |
|---|---|---|---|
| 1 | Passwords counted in UTF-16 code units (`"😀😀😀"` passes 6) | **Accept and document.** "Characters" means JavaScript string length; no strength rules (A8). | None; README note (devops). |
| 2 | `PUT /api/users/:id` ignores `email` (LMS-25 AC4 wording names email) | **Intended.** Email can only be set on `POST`; `PUT` neither validates nor saves it (the Edit form shows it disabled). LMS-25 AC4's order "required, email, password, role" applies to `POST`; on `PUT` it is password, then role. | None; wording clarified here. |
| 3 | 404 vs validation order on `PUT`/`DELETE` | **404 first** for every `PUT`/`DELETE`/`assign` route that names an id (LMS-9, LMS-25, LMS-5a paths): an unknown id never reveals validation rules. | None (already built that way). |
| 4 | User `name` is presence-only (`"   "`, `123` pass) | **Accept for Sprint 3; defer.** Logged as LMS-45 (Could, 1): reject a non-string or blank name on create and edit. | None now. |
| 5 | Very long passwords up to the 2 MB body limit | **Defer** (no data harm, no 500, bounded time per QA). Logged as LMS-46 (Should, 1): cap a password at 1024 UTF-16 code units on all four routes with 400 `Password must be at most 1024 characters`; first in line for Sprint 4 Track S or any spare capacity. Sprint 3 is full. | None now. |
| 6 | Unassigned learner opens a path page: ADR-0007 says 404, UX says 403 | **Follow the ADR: 404 `Path not found`.** Ids must not leak. The UI shows a not-available state for that 404. | **UX:** `ux-designer` edits `docs/design/LMS-5-learning-paths.md`: replace the 403 row and copy with the 404 copy `This path doesn't exist or isn't assigned to you.` (the "no longer exists" copy is not used). **Frontend:** `frontend-developer`, `public/app.js` path page, shows that copy on 404; one e2e line (QA, `test/e2e/` paths file). |
| 7 | Error text for an unpublished course in a path | **The server's ADR string is the text:** `Only published courses can be added: 7` (shown as is). The UX example "Course 7 is not published" is wrong. | **UX:** `ux-designer` corrects the example in `docs/design/LMS-5-learning-paths.md`. No code. |
| 8 | LMS-5a AC5 "left out of the list" vs staff seeing Draft | **"Left out" applies to learners and managers only.** Staff still see the course in the builder, marked Draft; the average of a path counts published courses only for everyone. | None (already built per QA plan). |
| 9 | Path progress rounding at .5 | **Round half up** (33.5 gives 34), to a whole percent (LMS-5a AC4 stays 0 to 100). | None if already built; QA's test pins it. |
| 10 | Deleting a user and path certificates | **Intended:** deleting a user cascades their path certificates exactly as it cascades course certificates; a deleted learner's certificate stops verifying. Documented in LMS-5b (README, devops). | None. |
| 11 | LMS-6 message for a quiz with no questions (`Questions per attempt must be between 1 and 0 (or 0 for all)`) | **Accept as is.** It is an API-only message (the UI shows `Add questions first.`); the exact `MSG(n)` string stays fixed so the pinned tests hold. | None. |
| 12 | LMS-6 AC5 ("at least 2 different sets in 20 attempts") is weak; `draw_count = n` with `shuffle = 0` keeps quiz order | **Accept.** Uniformity is proven by the seeded unit tests and the mutation check; the order rule is A3. | None. |
| 13 | LMS-22: does a learner see the badge in the course outline? | **No.** The badge is builder-only; the learner already has the LMS-16 notice on the lesson. | Confirm only: frontend checks `itemMeta()` does not leak the badge (QA has a test). |
| 14 | LMS-5 inactive users can be assigned a path | **Accept** (same as `POST /api/enrollments`). | None. |
| 15 | LMS-22 non-integer legacy `duration_sec` shows no badge | **Accept** (consistent with the server rule; legacy values only). | None. |
**Small tasks to dispatch from these decisions:** (a) `ux-designer`, `docs/design/LMS-5-learning-paths.md` only: items 6 and 7; (b) `frontend-developer`, `public/app.js` (path page 404 state): item 6, must follow the one-writer rule on `app.js`; (c) `qa-engineer`, the paths e2e file: one assertion for the 404 copy; (d) `devops-engineer`, README and `CHANGELOG.md`: items 1, 2 and 10 as notes. No new server code is required by these decisions.

**BUG-6 decision (quiz submit returns 500 when an answer is not an array): FIX IN SPRINT 3, folded into LMS-6; capacity impact none.** It is Minor and crafted-request only, but it sits in the same route that LMS-6 AC4 already changes (`POST /api/attempts/:id/submit`), the fix is a few lines, and QA's regression test is already planned in `test/quiz-draw.test.js`. Rule: `answers` must be a plain object whose values are arrays of integers; a non-array value (string, object, number) returns 400 `Answers must be lists of option numbers`, nothing is graded, and the attempt stays open (a `null` or missing answer for a question still means "no answer"). Owner: `backend-developer`, `server/server.js` (the submit route), inside the LMS-6 task; the tech lead absorbs the effort in the LMS-6 estimate of 5 and tells me if it needs more than 0.5 point, in which case LMS-19's delivered point covers it and the commitment of 20 stays. LMS-6 acceptance requires BUG-6 closed with that test.

### Sprint 3 acceptance log, round 2 (PO, 2026-12-22)
Evidence: `docs/qa/sprint-3-verdicts.md` (QA verdicts dated 2026-12-22), orchestrator re-runs (`npm test` 293 then 295, three times, green), baseline tests unedited since Sprint 2. I read the named tests and checked the code: `server/` and `public/` contain no `googleapis` string.
| Item | Verdict | Evidence by criterion |
|---|---|---|
| LMS-22 (1) | **Accepted** | `test/e2e/no-length-badge.e2e.cjs`, 7 tests: AC1 ("zero and null lengths show the badge and Set length; 4:30 and 1:04:30 show the length; text and PDF never", plus the singular summary and instructors); AC2 ("saving 4:30 removes the badge without a page reload"); AC3 ("badge contrast is at least 4.5:1, and nothing scrolls sideways at 375px, in light and dark"; learner/manager typing the builder URL are redirected; the learner outline shows no badge); AC4 uses lengths of 0 and NULL in the temp DB. UX T9: 0 Blocker; Major M1 (learners could open the builder by URL) fixed by the staff route guard and covered; minors fixed; mutation-checked by QA. Condition: tech-lead review T28. |
| LMS-42 (2) | **Accepted** | AC1: `test/seed-hosts.test.js` "no seeded text field in any content table holds an absolute http(s) or protocol-relative URL". AC2: "every seeded video lesson points at a same-origin clip that exists and is long enough" and "served with HTTP Range (206)". AC4: `test/e2e/no-external-hosts.e2e.cjs` (2 tests, request log with no non-local host) plus the harness network guard that fails any unstubbed external request and names the host; the Google interception is gone; mutation-checked (Google URL put back fails the test). Existing journeys and `video-integrity.e2e.cjs` stay green. **Open, not blocking acceptance:** AC3 (the README and the runbook SQL for updating existing databases; devops) and AC5 (the `docker` CI job on the sprint PR shows the clips are copied). |
| LMS-6 (5) | **NOT accepted yet** | QA verdict is Ready (14 + 9 API/unit tests, 10 e2e tests), but UX T15 has open Majors M2 (Add-question form labels) and M3 (the review shows the correct answer by colour only) and Minor m1; the frontend is fixing them. **Condition for acceptance:** the UX designer (or I, from the code and e2e) verifies M2, M3 and m1 fixed, QA re-runs `question-bank.e2e.cjs` and the quiz journey, and the orchestrator re-runs `npm test` x3. A review that shows the right answer by colour only fails DoD #5 (and WCAG 1.4.1), so I will not waive it. |
| BUG-6 | **Closed** | Fixed by the backend and verified by QA on 2026-12-22 (`test/quiz-draw.test.js`, "malformed answers never give a 500"; `docs/qa/bugs.md`). It was folded into LMS-6, so no points. |
**Accounting of LMS-42's 2 points.** The work was done and accepted in Sprint 3 with the stakeholder's approval, so it **counts as delivered in Sprint 3** and is **removed from Sprint 4 Track P** (Track P is then 13 points, the whole approved-in-principle total about 26). It was **not** in the committed 20, so the Sprint 3 report shows it separately: committed 20 + stretch LMS-19 (1) + brought-forward LMS-42 (2). Velocity for planning stays "committed scope only" so that the unplanned 3 points do not inflate the number used for Sprint 4 capacity. Burned so far in Sprint 3: LMS-18, 17, 25, 22 (4 committed), LMS-19 (1), LMS-42 (2); still open: LMS-6 (5), LMS-5a (8), LMS-5b (3).

### Sprint 3 acceptance log, round 3 and velocity (PO, 2026-12-22)
Evidence: QA verdicts in `docs/qa/sprint-3-verdicts.md`; UX reviews `docs/design/sprint-3-ux-review.md` (LMS-6 Majors M2, M3 and Minor m1 verified FIXED in T25; T21 and T25 have no Blocker or Major); tech-lead final review `docs/scrum/sprints/sprint-3-review-tech.md` (snapshot `6c38fc3`: 0 Blocker, 0 Major, 3 Minor, so **DoD #3 is met**, which also clears the T28 condition on LMS-18, 17, 25, 19, 22 and 42); orchestrator re-runs: `npm test` 295 then 312, three times, green; baseline unit tests unedited since Sprint 2; e2e green except one deliberate TODO (BUG-7). I counted the named tests: `test/paths.test.js` 24, `test/path-certificates.test.js` 10, `test/e2e/path-certificates.e2e.cjs` 6, matching the QA report.
| Story | Verdict | Evidence by criterion |
|---|---|---|
| LMS-6 (5) | **Accepted** | AC1 to AC7 and AC10: `test/quiz-draw.test.js` (14 tests, includes the migration and BUG-6) and `test/quiz-draw.unit.test.js` (9 tests, seeded RNG so the distribution and "different sets" checks are not flaky). AC8 and AC9: `test/e2e/question-bank.e2e.cjs` (12 tests: labelled field and hint, inline client and real server 400, one PUT on double-click, "Question i of 5", review of only the drawn questions with Correct/Incorrect in words, Resume assessment after a reload with the same questions and no attempt used, 375px light and dark, and the UX re-verification of the Majors). Existing quiz journey green. Mutation-checked by QA. |
| LMS-5a (8) | **Accepted** | AC1 to AC6 (including 403 for non-staff, the manager team rule, idempotent assignment, A6 due-date cases, round half up, drafts hidden for learners and managers): `test/paths.test.js` (24 tests); `test/enrollments.test.js` unedited and green. AC7: `test/e2e/learning-paths.e2e.cjs` (13 tests: keyboard-only build with Move up/down and focus, inline errors, delete keeps enrolments, assignment, manager team limits, learner progress 0 to 33%, the 404 copy decided on 2026-12-22, route guard, XSS as text, 375px light and dark). Mutation-checked by QA. AC8 met. |
| LMS-5b (3) | **Accepted** | AC1 to AC5 and AC8 (issued once in the completion transaction, with a rollback test; list with `kind`; public verify; unpublished or removed courses; issued at assignment if all complete): `test/path-certificates.test.js` (10 tests). AC6 and AC7: `test/e2e/path-certificates.e2e.cjs` (6 tests: issuance in the browser, list with the "Learning path" badge, certificate view and public verify, the stored snapshot after renaming and deleting, `esc()` on titles, 375px light and dark); the course-certificate journey stays green. Mutation-checked by QA. AC9 is a note, not a test. |
**All Sprint 3 stories are now accepted:** LMS-18, 17, 25, 19, 22, 6, 5a, 5b, plus the brought-forward LMS-42.

**Sprint 3 velocity summary (stated honestly)**
- **Committed 20 points: 20 accepted** (LMS-18 1, LMS-17 1, LMS-25 1, LMS-22 1, LMS-6 5, LMS-5a 8, LMS-5b 3).
- **Stretch LMS-19 (1): accepted.** Planned-scope total **21**. This is the number to compare with Sprint 1 (18) and Sprint 2 (19).
- **LMS-42 (2): accepted**, brought forward from Sprint 4 Track P with the stakeholder's approval; reported **separately**, not part of the planning velocity.
- **Unplanned work added during the sprint, not counted in velocity** (PO estimates of the effort, the tech lead confirms): BUG-6 about 0.5 (folded into LMS-6 and absorbed); review minor m2 grew into three hardening tasks: **Q1** quiz-settings validation plus legacy-row clean-up (`test/quiz-settings.test.js`, 7 tests; about 2), **Q2** frontend escaping audit of 22 interpolations, which found two real older holes (a `javascript:` URL in the PDF iframe and a thumbnail CSS breakout), plus the permanent `test/e2e/xss-sinks.e2e.cjs` (about 3), and **Q3** server-side URL validation (`test/url-validation.test.js`, 10 tests; about 2). About **7 to 7.5 points of unplanned security hardening**. Reason: the tech-lead review found stored-XSS and validation gaps that were already in the product; fixing them was worth more than the margin, and they match the stakeholder's "security first" principle. Because the planned items still finished, the sprint absorbed them, but the total effort was about 30 points against a capacity of 20, so **use 20 to 21, not 30, as the capacity for Sprint 4.**
- **Defect, now CLOSED (fixed and verified by QA; see the correction below):** **BUG-7** (Minor, was open, frontend): the lesson editor's duration probe loads an unsanitised legacy `video_url` (`javascript:` or `data:` rows). Defence in depth only (Q3 now rejects such URLs on write and the XSS test tracks it as a TODO); the frontend is fixing it. It does not block acceptance. Close it when the TODO test turns green.
- **Remaining conditions before the sprint is closed:** (1) devops final `CHANGELOG.md` and README pass (new 400 messages, LMS-42 migration SQL in the runbook, notes from the PO decisions); (2) the **Sprint 2 CI conditions** on LMS-12, LMS-14 and LMS-15 (5 points that burn only when the PR runs exist) are still pending the stakeholder's Sprint 2 PR; (3) the **Sprint 3 pull request's CI run** with all four jobs green, including the `docker` job for LMS-42 (AC5). BUG-7 is closed (fixed and verified by QA); it is no longer a condition.

### Sprint 3 post-acceptance stabilisation and final status (PO, 2026-12-22, branch `sprint-3`, HEAD `6dc487d`)
**Final status: all Sprint 3 stories are accepted** (LMS-18, 17, 25, 19, 22, 6, 5a, 5b, and the brought-forward LMS-42). **GitHub CI is green on all 4 jobs for the Sprint 3 head `6dc487d`.** Remaining conditions are unchanged: (1) devops final `CHANGELOG.md` and README pass; (2) the Sprint 2 CI conditions on LMS-12, LMS-14 and LMS-15 still need **pull-request-event** runs; (3) the Sprint 3 pull request's own CI run. **BUG-7 is closed** (fixed in the frontend: `prefill()` and `probeDuration()` refuse unsafe URLs; verified by QA, with `test/e2e/xss-sinks.e2e.cjs` strict and mutation-checked).
**Post-acceptance work, recorded as unplanned stabilisation (my estimate about 2 to 3 points; NOT planned velocity, and Sprint 4 capacity stays 20 to 21):**
- **BUG-8 (closed).** Found by the GitHub `e2e` job: a late "Mark as complete" response could write into a view the learner had already left, giving the page error `Cannot set properties of null (setting 'innerHTML')`. Fixed with router render ids; QA added a regression test; tech-lead delta review 2 has 0 Blocker and 0 Major; CI is green on `6dc487d`. Severity Minor, no data harm.
- **Path page sideways scroll (closed):** a 2px overflow fixed with `.table-wrap { position: relative }`.
- **CI tooling:** failure annotations in the CI run, and e2e stack-trace and throttle helpers so that timing failures on the slower GitHub runner show their cause.

### Original proposed plan (kept for history) · committed 18 points
**Proposed Sprint 3 goal:** Close the remaining account-security gaps (no stale reset links, no weak or whitespace-only passwords, no invalid roles), make missing video lengths visible to staff, and give instructors and admins randomised quizzes plus learning paths with a path certificate, without weakening any existing security or data-integrity rule.

**Committed, in the stakeholder's priority order (estimates are PO guesses until the tech lead confirms):**
| # | Item | Pts | Stakeholder priority | Priority |
|---|---|---|---|---|
| 1 | LMS-18 reset links cancelled by an admin password change | 1 | 1 account security | Should |
| 2 | LMS-17 password minimum on admin-created accounts | 1 | 1 account security | Should |
| 3 | LMS-25 role validation on user create and edit | 1 | 1 account security | Should |
| 4 | LMS-19 whitespace-only passwords rejected (same four routes as 17/18; folded in) | 1 | 1 account security | Could, promoted |
| 5 | LMS-22 "No length set" badge in the course builder | 1 | 2 | Should |
| 6 | LMS-6 question bank and randomised quizzes | 5 | 3 | Could |
| 7 | LMS-5a learning paths: build, assign, track progress | 5 | 4 | Could |
| 8 | LMS-5b learning paths: path certificate | 3 | 4 | Could |
Total **18**. Of these, items 1 to 5 are 5 points and 6 to 8 are 13.
- **Spare capacity: 2 points.** Fill, in this order, only if the tech lead's estimates leave room: LMS-24 (1, test-only, owner qa) then LMS-21 (1). **LMS-23 is not pulled in** (it changes a 400 message that the stakeholder sees in the API contract; it waits for a calmer sprint). Stakeholder rule: fill with LMS-24, LMS-21, LMS-23 only if there is room, in that order.
- **Drop candidates, in this order, if the sprint runs short:** LMS-24/LMS-21 (if pulled in), then LMS-5b (3; LMS-5a still delivers path progress alone), then LMS-5a. LMS-18, 17, 25, 19 and 22 are the stakeholder's top priorities and are not drop candidates. If LMS-5a is dropped, LMS-5b goes with it.
- **Baseline constraint (stakeholder, 2026-12-22):** the existing security and data-integrity work is the baseline and **must not be weakened**: LMS-8 (bound SQL), LMS-9 (sessions revoked on password change), LMS-10 (email validation), LMS-11 (due-date validation), LMS-16 (video completion uses only the staff duration, fail closed), LMS-20 (no heartbeat burst), and LMS-7 (lockout, reset). Their tests (`test/sql-scope.test.js`, `test/users.test.js`, `test/enrollments.test.js`, `test/video-integrity.test.js`, `test/auth.test.js`, and the e2e files) stay green and are never edited to make a new story pass. Any change to an existing assertion needs the tech lead's written reason in review and the PO's agreement. New routes also follow the baseline: server-side authorisation, bound parameters, `esc()` on output, quiz answers never sent to learners, video completion server-capped.
- **Retro action items applied to this plan (Sprint 2 retro):** (4) the scrum master runs a stand-up after every group; (5) **PO accepts each story as it passes QA**, not at the end, so the burndown moves; (7) the orchestrator re-runs `npm test` x3 (timing-touching code) and `npm run e2e` before accepting an agent's "green", and timing tests use the server's clock; (8) mutation checks only in scratchpad copies; (9) the UX designer reviews each UI task as it lands, before QA finalises e2e, so LMS-22, LMS-17 UI, LMS-19 UI, LMS-6 and LMS-5 UI each get a review inside their group; (10) commit WIP often and re-estimate when bugs are added. Retro item 1 (the Sprint 2 CI conditions on LMS-12/14/15, 5 points) and item 3 (tech review m2 status, the ADR-0004 note) are **not Sprint 3 story points**: devops and the tech lead do them at the start of the sprint, once the stakeholder has opened the Sprint 2 PR.

**Order and file-overlap notes**
- **Serial, in this order: LMS-18, LMS-17, LMS-25, LMS-19.** All four edit the user and auth routes in `server/server.js` (`PUT /api/users/:id`, `POST /api/users`, `POST /api/auth/register`, `POST /api/auth/reset`) and share `test/users.test.js` and `test/auth.test.js`. LMS-18 first (one transaction already exists in `PUT`), then LMS-17 and LMS-25 (both on `POST /api/users`; LMS-25 also on `PUT`), then LMS-19 last because it adds a check to all four routes. Validation order when several things are wrong (decided here, so QA can automate it): required fields, then email (LMS-10), then password (LMS-17, LMS-19), then role (LMS-25); every check runs before any write.
- **UI tasks serial on `public/app.js`:** LMS-17 (Add-user password error) and LMS-19 (register form and reset page) first, then LMS-22, then LMS-6, then LMS-5a, then LMS-5b. None of them may run in parallel with another `public/app.js` task (Sprint 2 rule).
- **LMS-22 is independent** of the user routes (it is UI plus an e2e): it can run in parallel with the server-side work of LMS-18/17/25/19 as long as the `app.js` rule above holds (LMS-17's UI task must finish first, or be scheduled before LMS-22).
- **LMS-6 and LMS-5a/5b can run in parallel only on the server side, and only if the new code goes into their own modules** (like `server/notifications.js`): for example `server/quiz-draw.js` and `server/paths.js`, with one wiring line each in `server/server.js`. Both need schema changes in `server/db.js`, so the **migrations are written one after the other** (the tech lead assigns the order; LMS-6 first, it is smaller). LMS-6 also edits the existing quiz routes in `server/server.js`, so it cannot overlap the LMS-18/17/25/19 server tasks. LMS-5b needs LMS-5a done (and edits `recomputeProgress`, so it cannot overlap LMS-6 if LMS-6 touches that function; it should not).
- Each of LMS-6, LMS-5a and LMS-5b needs a UX spec in `docs/design/` and, for LMS-5a, an ADR for the path schema before its build starts (Definition of Ready).

**Definition of Ready check (PO, 2026-12-22)**
| Item | Persona, benefit | G/W/T | Open stakeholder question | Result |
|---|---|---|---|---|
| LMS-18 | yes | 4 criteria | none | Ready |
| LMS-17 | yes | 4 criteria | none | Ready |
| LMS-25 | yes | 3 criteria (tightened below: also applies to the validation order) | none | Ready |
| LMS-19 | yes | 3 criteria | none | Ready |
| LMS-22 | yes | 4 criteria | none | Ready |
| LMS-6 | yes | 10 criteria, re-read 2026-12-22 | none (assumptions A1 to A3) | Ready after the UX note |
| LMS-5a | yes | 8 criteria, AC4 tightened 2026-12-22 | none (assumptions A4 to A6) | Ready after the UX spec and ADR |
| LMS-5b | yes | 7 criteria, AC8 added 2026-12-22 | none (assumption A7) | Ready after LMS-5a |
Estimates of 8 or less hold. The tech lead confirms every estimate at `/sprint-planning`.

**Assumptions the PO made (stakeholder may overrule; none blocks the sprint)**
- **A1. "Question Bank" (LMS-6) means a pool inside one quiz:** each attempt draws N random questions from that quiz's own questions. A bank shared across quizzes is **not** in Sprint 3 and is logged as LMS-37 (Could, Sprint 5 outline). Reason: it needs a new entity and an editor, and the stakeholder's wording ("Question Bank (LMS-6)") points at the story as written.
- **A2. An unfinished attempt is resumed, not redrawn:** `POST /api/quizzes/:id/start` returns the open attempt with its stored draw (LMS-6 AC7). The tech lead checks what `start` does today and the attempt count rules do not change.
- **A3. Draw rule:** uniform, without replacement, per attempt. With `shuffle = 0` the drawn questions keep their quiz order; with `shuffle = 1` they are also shuffled. A quiz with no questions only accepts `draw_count = 0`.
- **A4. "Learning Paths and Certificates" = path progress plus a path certificate** (LMS-5a and LMS-5b). Path progress is the average of its published courses' progress; a path completes when all of its published courses are complete.
- **A5. Visibility of path progress to managers and staff** was vague in LMS-5a AC4; it is now `GET /api/paths/:id/assignments` (see AC4 below). No new page is required beyond the Paths screen.
- **A6. Assigning a path never removes or reduces anything (ACCEPTED by the PO, 2026-12-22):** enrolments and progress are only added to. A path assigned **without** a `due_date` **keeps** any due date already set on an existing course enrolment; a path assigned **with** a `due_date` sets it on every course, as in LMS-5a AC3. This differs from `POST /api/enrollments`, which overwrites an existing due date with NULL when none is sent; that route is unchanged. Rationale: a path assignment is a bulk action over several courses, and silently erasing a compliance deadline a manager set earlier is the worse failure; a manager who wants a date cleared can still do it per course through `POST /api/enrollments`. Tests must cover both cases and the unchanged enrollments behaviour.
- **A7. If a learner already completed every course of a path when the path is assigned, the path certificate is issued at assignment** (LMS-5b AC8). Reason: otherwise the learner could never earn it, because no further completion happens. A learner who has no assignment never receives a path certificate, even if they finished the same courses.
- **A8. Account-security minimums stay at 6 characters** (no strength rules, LMS-7 decision), and existing short passwords are not forced to change.
- **A9. "Role validation" (LMS-25) rejects with 400 and does not change the last-admin behaviour** (a lock-out guard is out of scope).

**Stakeholder decisions recorded 2026-12-22 (Sprint 2 close and Sprint 3 to 5 direction)**
1. **Sprint 2 behaviour changes retained** (already recorded in "Stakeholder-approved decisions (2026-12-22)" above): fail-closed video completion with duration required on next edit, no revocation of past completions, 400 for an unknown user id on enrolment. The stakeholder opens, reviews and merges the Sprint 2 PR and deals with PR #1 and `ci-failure-check`. The reset-link finding is LMS-18; the ADR-0004 note that the burst fix (LMS-20) is implemented is a tech-lead task.
2. **Sprint 3 proceeds now, with no dependency on YouTube or Vimeo.** Priorities in order: (1) account security (LMS-18, LMS-17, LMS-25, with LMS-19 folded in); (2) the "No length set" badge (LMS-22); (3) Question Bank (LMS-6); (4) Learning Paths and Certificates (LMS-5a, LMS-5b). Existing security and data-integrity improvements stay in the baseline (constraint above).
3. **Sprint 4:** video-provider architecture, YouTube playlist import, automatic lesson creation and learner progress tracking, **subject to compliance approval**. The team first documents the implementation and the outstanding compliance and security risks for the stakeholder's review: `docs/adr/0006-video-provider-architecture.md` and `docs/compliance/video-embedding-risk-register.md` (written by the tech lead; this backlog references them and does not duplicate them). No Sprint 4 build starts before that review.
4. **Sprint 5:** advanced learning analytics, reporting and additional video-provider support (outline only, below).
5. **YouTube preferences:** public videos only, through the official embedded player; staff paste a public playlist URL when creating a course; the LMS imports the videos and creates one lesson per video; staff edit title, description and duration; learners open each video as a lesson; the LMS tracks lesson and course progress, shows it on the dashboard and resumes; course completion and certificates stay controlled by the LMS. The LMS is the source of truth for enrolments, progress, assessments and certificates; YouTube only delivers video. The **staff-entered duration stays authoritative** (also ADR-0004 question 3, answered YES on 2026-12-22).
6. **Compliance and security requirements** (copied into the Sprint 4 items below): Privacy-Enhanced Mode and the official embed; never download, modify or rehost; never expose LMS tokens or credentials to a third party; assess GDPR, cookies, tracking and consent before any embedded content loads; never bypass a video whose embedding is disabled; handle ads, removed videos and regional restrictions; review the YouTube developer policies (including incentivised viewing); **no certificate merely because a video finished playing**.
7. **Architecture preference:** a reusable video-provider architecture, YouTube first, other providers later without redesign; keep the first version simple and avoid unnecessary YouTube API dependencies.

**Open questions before Sprint 4 starts (the team has not answered these; they are for the stakeholder)**
1. **Compliance approval owner:** who signs off the risk register (legal, privacy or the stakeholder), and in what form is the approval recorded?
2. **Playlist import and API dependency:** may the LMS use the YouTube Data API (an API key, quota and the API Services terms) to read a playlist, or must it avoid it? The tech lead's options are in ADR-0006. Without the API, staff may have to paste individual video links.
3. **Certificate policy:** see LMS-32. Today a course certificate is issued when progress reaches 100%, and a video lesson counts as complete once 90% of the staff-set length is credited. Is that acceptable for YouTube lessons, or must a certificate require a passed assessment?
4. **Consent approach:** how does the learner agree before YouTube loads (a click-to-load placeholder per video, a one-time notice remembered per user, or an organisation-wide notice), and who owns the privacy notice text? Also: is the existing ADR-0004 questions 1, 2 and 4 (third-party scripts, terms of service, vendor-side failures) answered by the compliance review?

## Sprint 3 candidates (draft of 2026-12-21; superseded by the Sprint 3 plan above, kept for history)
Scope decision of 2026-12-01: Sprint 3 is features (LMS-4, LMS-6, LMS-5). Capacity assumed 20 (Sprint 1 velocity 18, Sprint 2 19).
1. **LMS-18** (1, Should): cancel outstanding reset links on an admin password change. Security, tiny, already Ready. Do first.
2. **LMS-17** (1, Should): password minimum on admin create. Same area (`POST /api/users`), so run it right after LMS-18, with **LMS-25** (1, Should, role validation) in the same file area.
3. **LMS-22** (1, Should): the "No length set" badge, so staff can find lessons blocked by the LMS-16 decision.
4. **LMS-6** (5, Could): question bank, now Ready.
5. **LMS-5a** (5, Could): learning paths, then **LMS-5b** (3, Could) path certificate if capacity allows. Both are now Ready (LMS-5a needs a UX spec and an ADR first).
6. **LMS-4b then LMS-4a** (3 + 5, Should): **blocked on the four ADR-0004 stakeholder questions.** If they are answered, they should go first in value terms and displace LMS-5a/5b. If YouTube terms cannot be confirmed, only LMS-4b ships first (with the shared parts moved into it; the tech lead re-estimates).
7. Small, only if room: LMS-24 (1), LMS-21 (1), LMS-19 (1, Could), LMS-23 (1, Could).
A possible fill without LMS-4: LMS-18 + LMS-17 + LMS-25 + LMS-22 (4) + LMS-6 (5) + LMS-5a (5) + LMS-5b (3) + LMS-24 (1) + LMS-21 (1) = 19.
**Proposed Sprint 3 goal (if LMS-4 is blocked):** Close the remaining account-security gaps, make missing video lengths visible to staff, and give instructors and admins two new ways to build training: randomised quizzes and learning paths with a certificate.
**Proposed Sprint 3 goal (if LMS-4 is unblocked):** Let instructors use Vimeo (and, once its terms are confirmed, YouTube) lessons that still require real watching, while closing the remaining account-security gaps.

### LMS-1: Health endpoint, Docker image and CI pipeline
- **Type:** Tech debt · **Priority:** Must · **Estimate:** 3 · **Status:** Accepted (Done; conditions met 2026-12-01, was "Accepted with conditions" at the Sprint 1 review on 2026-11-30)
- **As an** admin **I want** the LMS to run in a container with automated tests on every change **so that** releases are repeatable and safe.
- **Acceptance criteria**
  1. Given the server is running, When `GET /api/health` is called without auth, Then it returns 200 `{ "status": "ok", "db": "ok" }`.
  2. Given the repo, When `docker compose up` runs, Then the app is reachable on port 3000 and data and uploads persist in volumes across restarts.
  3. Given a push or pull request, When CI runs, Then `npm test` runs on Node 22 and the build fails on any test failure.
- **Notes / out of scope:** Sprint 0 retro action item (devops-engineer). CI should also run `npm run e2e` once LMS-2 lands (can be added in the same sprint). No deployment/release pipeline.
- **PO review (Sprint 1, 2026-11-30):**
  - AC1 **met**: `test/health.test.js` covers 200 without auth, ignored bad token, other methods 404, and 503 without a stack log.
  - AC2 **not verified**: there is no Docker daemon here. The automated check exists (CI `docker` job: build, `up --wait`, health, register a user + upload a file, `down` without `-v`, `up`, verify both persisted) and the tech lead reviewed the image and compose files statically. A test that has never run is not evidence, so AC2 is not accepted yet.
  - AC3 **not verified**: `ci.yml` is correct on review (matrix 22.x and lts/*, `npm test`, pipefail fixed in M1), but it has never run, and the project is not yet a git repository with a GitHub remote.
  - **Decision:** not rejected and not split, because all the work is built and the remaining gap is evidence, not code. Points do not burn until the conditions are met.
  - **Conditions for Done:** (1) the first GitHub Actions run on the default branch is green for all three jobs (`test` x2, `e2e`, `docker`); (2) one deliberate red build (a failing test on a throwaway branch) shows CI fails, per the LMS-1 test plan AC3 (neg); (3) the README image line matches the pinned Dockerfile tag; (4) the CHANGELOG known-issue line is updated with the result. If (1) or (2) fails, the story goes back to Ready for Sprint 2 with a bug for the failing job.
- **PO condition check (2026-12-01): Accepted, Done, 3 points burned.** Evidence was checked by the orchestrator through the GitHub API, and I cross-checked the repo files.
  - (1) **Met.** First run on `main`, [46660659376](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660659376) (commit `a2812b7`): all 4 jobs succeeded (`npm test` on Node 22.x, `npm test` on Node lts/*, `e2e`, `docker compose` with health and volume persistence; the user and the uploaded file survive `down`/`up`). This proves AC2 and AC3 (green path). A second run on `main`, 46661727634 (commit `9c86bea`), was also 4/4 green.
  - (2) **Met.** On the throwaway branch `ci-failure-check`, run [46660815256](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256): both `npm test` jobs failed, so CI fails the build on a test failure (AC3 negative case).
  - (3) **Met.** README line 110 now names `node:22.23.5-alpine3.24`, which matches line 6 of the `Dockerfile`.
  - (4) **Met.** The CHANGELOG known-issue section lists the run and job URLs, and "release candidate" is gone.
  - Follow-ups: in the red-path run, the `e2e` job also failed at `npx playwright install --with-deps chromium`, before any test ran (cause unconfirmed, probably transient). This is logged as LMS-14. The actions' Node 20 runtime is deprecated, logged as LMS-15. The stakeholder will delete the remote `ci-failure-check` branch, because this environment got HTTP 403. Neither follow-up blocks acceptance: the green runs on `main` pass every job.
- **Design notes (tech-lead):**
  - **Endpoint** `GET /api/health`: no auth. Runs `db.prepare('SELECT 1 AS ok').get()`. Success returns 200 `{ "status": "ok", "db": "ok" }`. If the query throws, return 503 `{ "status": "error", "db": "error" }` and do not log a stack per probe. Register it in `server/server.js` before the auth routes. `Cache-Control: no-store` is already set by `send()`.
  - **Schema:** none.
  - **Container** (new files `Dockerfile`, `.dockerignore`, `docker-compose.yml`):
    - Base `node:22-alpine`. Copy `package.json`, `server/` and `public/` only. **No `npm install`**: there are zero runtime dependencies, so devDependencies (Playwright, ADR-0001) can never reach the image.
    - Run as the non-root `node` user. `ENV LMS_DB=/app/data/data.db PORT=3000`. `mkdir -p /app/data /app/uploads && chown node:node` both **in the image**, so that named volumes inherit the ownership. Without this the server cannot write to them, because `server.js` creates `uploads/` under the app root (`/app/uploads`).
    - `HEALTHCHECK` uses `node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`, which avoids relying on busybox wget.
    - `CMD ["node","--disable-warning=ExperimentalWarning","server/server.js"]`.
    - Compose: service `lms` with `ports: "3000:3000"` and named volumes `lms-data:/app/data` and `lms-uploads:/app/uploads`. An optional Caddy service goes under a `profiles: [https]` key, so the default `up` stays simple.
    - `.dockerignore`: `node_modules`, `data.db*`, `uploads/*` (keep `.gitkeep`), `.git`, `test/`, `docs/`, `.claude/`.
  - **CI** (`.github/workflows/ci.yml`): on `push` and `pull_request`.
    - Job `test`: matrix Node `22.x` and `lts/*`, `actions/setup-node`, `npm test`. No install step is needed.
    - Job `e2e`, added in a later task once `npm run e2e` exists: Node 22, `npm install --no-audit --no-fund`, `npx playwright install --with-deps chromium`, `npm run e2e`, and upload the traces/screenshots directory on failure.
    - Optional job `docker`: `docker build .`, then run the container and curl `/api/health`. This proves AC2 on CI, since it cannot be proven locally.
  - **Where code goes:** `server/server.js` (1 route), `test/health.test.js` (new; do not edit `test/api.test.js`), and the devops files above. `docs/ops/runbook.md` covers deploy, rollback, backup/restore and volumes.
  - **Risks:**
    - The Docker daemon is not running in the dev sandbox. The `docker` and `docker compose` v5 CLIs exist, so devops can run `docker compose config -q` for syntax but cannot build or run the image. AC2 must therefore be verified on CI or by the stakeholder.
    - Exposing `/api/health` without auth is fine because it reveals nothing beyond "up".

### LMS-2: Browser end-to-end regression suite
- **Type:** Tech debt · **Priority:** Must · **Estimate:** 5 (raised from 3 by tech lead: the seed videos are on an external host that is blocked in this environment and in offline CI, so the video anti-skip journey needs a local fixture and request interception) · **Status:** Accepted (Sprint 1 review, 2026-11-30)
- **As a** team **we want** automated browser tests of the key journeys **so that** UI regressions are caught before release.
- **Acceptance criteria**
  1. Given `npm run e2e`, Then Playwright covers login per role, enrol, complete a text lesson, the video anti-skip check, passing a quiz, viewing the certificate, the manager report, and the appraisal flow.
  2. Given any page error during the run, Then the suite fails.
  3. Given the suite runs, Then it starts its own server on a temp DB (`LMS_DB` in a temp dir, non-default `PORT`) and never touches `data.db`.
- **PO review (Sprint 1, 2026-11-30):** Accepted. AC1: all 8 journeys in `test/e2e/journeys.e2e.cjs` (login per role, enrol, text lesson, video anti-skip both halves, quiz, certificate incl. public verify, manager report, appraisal flow). AC2: every test ends with `assertNoPageErrors`, and a meta-test proves the collector catches errors. AC3: first and last tests prove the temp DB, non-default port and untouched `data.db`. 28/28 green in the full run; CI `e2e` job fails on failure (M1 fixed). Bonus value: the suite found BUG-1 (fixed). Note: CI-side green run is covered by LMS-1's condition.
- **Notes / out of scope:** Sprint 0 retro action item (qa-engineer). Assumption: Playwright is a **devDependency** only, so the zero-runtime-dependency rule still holds; tech lead decides whether this needs an ADR. Should land early in the sprint: LMS-7 and LMS-3 have UI and their DoD requires e2e coverage in `test/e2e/`.
- **Design notes (tech-lead):** see **ADR-0001** (Playwright as a devDependency).
  - **package.json:**
    - Add `"devDependencies": { "playwright": "1.63.0" }`. Pin it exactly, matching the version pre-installed globally here.
    - Add script `"e2e": "node --test --test-concurrency=1 test/e2e/*.e2e.cjs"`. `npm test` keeps its glob `test/*.test.js`, so e2e files are never picked up by `npm test`.
    - **Do not run `npm install` or `playwright install` locally.** `require('playwright')` already resolves through the global `NODE_PATH`, and the browsers are in `/opt/pw-browsers` (`PLAYWRIGHT_BROWSERS_PATH`).
  - **Files must be CommonJS `.cjs`:** the package is `"type": "module"`, and ESM `import` ignores `NODE_PATH`, so `require()` from `.cjs` is what makes the global install resolvable.
    - `test/e2e/helpers.cjs`:
      - `startServer()` picks a free port (`net.createServer().listen(0)`), makes a `fs.mkdtempSync` dir, and spawns `node server/server.js` with `{ PORT, LMS_DB: <tmp>/e2e.db }`.
      - It waits until `GET /api/health` returns 200. Until LMS-1's route lands, it falls back to any HTTP response from `/api/me`.
      - It returns `{ base, stop }`, and `stop()` kills the child and removes the tmp dir.
      - `newPage(browser)` attaches `page.on('pageerror')` and `page.on('console', m => m.type()==='error')` collectors. Every test ends by asserting that both are empty (AC2).
      - `login(page, email, pw)` fills `[name=email]` and `[name=password]`. **Select by form field names and roles, not by visible copy**, because LMS-7 changes the login page copy in this sprint.
    - `test/e2e/journeys.e2e.cjs` holds the 8 journeys from AC1. Use `node:test` (`describe`/`test`), with one browser per file (`chromium.launch()`), `trace: 'off'`, and `before`/`after` hooks for the server.
  - **Video anti-skip journey:**
    - Seed videos point to `commondatastorage.googleapis.com`, which **returns 403 through this sandbox's proxy**. Intercept `https://commondatastorage.googleapis.com/**` with `page.route` and fulfil it from a committed fixture `test/e2e/fixtures/sample.mp4`. Generate it once with the system `ffmpeg` (`/usr/bin/ffmpeg`): 16 s, 160x120, 10 fps, H.264 (Chromium here reports `canPlayType('video/mp4')` = probably), size under 100 KB.
    - Seed lesson durations are 15 s, so the fixture must be at least 15 s.
    - The test asserts two things:
      1. Seeking to the end (`video.currentTime = duration`) followed by a heartbeat does **not** complete the lesson.
      2. Real playback does complete it (`playbackRate = 2` is allowed by the server cap of 2.05x, so it takes about 7 s).
    - Also route-abort any other external host, so the suite is offline-safe.
  - **Schema / API:** none. The suite never touches `data.db` or the repo `uploads/` (AC3), so it does not upload files.
  - **Risks:**
    - Flaky video timing. Use `expect`-style polling on the API (`GET /api/courses/:id`) rather than fixed sleeps.
    - The UI changes in G2 and G3 (LMS-7 and LMS-3 edit `public/app.js`). The journeys are the regression net, so rerun them after each UI group.
    - CI runner time is about 1 to 2 minutes.

### LMS-7: Account lockout and admin-issued password reset
- **Type:** Story · **Priority:** Must · **Estimate:** 5 (confirmed by tech lead) · **Status:** Accepted (Sprint 1 review, 2026-11-30)
- **As a** user **I want** my account locked after repeated failed logins, and a way to regain access when I forget my password **so that** my account is protected against password guessing and I am not stuck when I forget it.
- **As an** admin **I want** to issue a one-time reset link and unlock accounts **so that** I can restore access without knowing or choosing the user's password.
- **Acceptance criteria**
  *Lockout*
  1. Given an active user with 0 failed attempts, When `POST /api/auth/login` is called 5 times in a row with the correct email and a wrong password, Then attempts 1–5 each return 401 `Invalid email or password`, and the account is now locked for 15 minutes.
  2. Given a locked account, When `POST /api/auth/login` is called with the **correct** password, Then it returns 423 with message `Account locked. Try again later or ask your administrator to reset your password.` and no session token is created.
  3. Given a user with 1–4 failed attempts, When they log in with the correct password, Then it returns 200 with a token and their failed-attempt count is reset to 0.
  4. Given a locked account whose 15-minute lock has expired (tests may set the lock expiry in the past directly in the DB), When the user logs in with the correct password, Then it returns 200 and the failed-attempt count is 0.
  5. Given a login with an email that does not exist, When it is called any number of times, Then it always returns 401 `Invalid email or password` (never 423) and nothing is stored.
  6. Given an admin, When `POST /api/users/:id/unlock` is called, Then it returns 200, the user's lock and failed-attempt count are cleared, and the user can log in immediately. Given a non-admin, Then the same call returns 403.
  7. Given an admin, When `GET /api/users` is called, Then each user includes `locked: true|false`.
  *Admin-issued reset link*
  8. Given an admin, When `POST /api/users/:id/reset-link` is called, Then it returns 201 `{ "url": "<origin>/#/reset/<token>", "expires_at": "<ISO datetime 24h from now>" }`, where the token is at least 32 random bytes hex-encoded.
  9. Given an instructor, manager or learner, When they call `POST /api/users/:id/reset-link`, Then it returns 403. Given an unknown user id, Then an admin gets 404.
  10. Given a second reset link is issued for the same user, Then the earlier unused link no longer works (only the newest link is valid).
  11. Given a valid unused token, When `POST /api/auth/reset` is called without auth with `{ "token", "password" }` and a password of 6+ characters, Then it returns 200, the new password works for login, the old password returns 401, the user's lock and failed-attempt count are cleared, and **all** of that user's existing sessions are revoked (an old bearer token now gets 401 on `GET /api/me`).
  12. Given a token that is already used, expired (tests may set expiry in the past in the DB), or unknown, When `POST /api/auth/reset` is called, Then it returns 400 `Invalid or expired reset link` and no password changes.
  13. Given a valid token and a password shorter than 6 characters, When `POST /api/auth/reset` is called, Then it returns 400 `Password must be at least 6 characters` and the token stays usable.
  14. Given the database, Then reset tokens are stored only as a hash (SHA-256), never in plain text.
  *UI*
  15. Given an admin on the Users page, When they click "Create reset link" for a user, Then a dialog shows the link with a Copy button and its expiry; locked users show a "Locked" badge and an "Unlock" button.
  16. Given anyone opens `/#/reset/<token>`, When they enter a new password twice (matching, 6+ chars) and submit, Then they see a success message and a link to log in; mismatched passwords show an inline error without calling the API; an invalid/expired link shows `This reset link is invalid or has expired. Ask your administrator for a new one.`
  17. Given the login page, Then it shows the text "Forgot your password? Ask your administrator for a reset link.", and a 423 response is shown as the lock message from criterion 2.
- **Notes / out of scope:**
  - Decision (stakeholder pre-approved): there is **no email server**, so self-service "email me a link" is out of scope. The admin generates the link and hands it to the user out-of-band (chat, in person). Email delivery can be a later story.
  - Assumptions: lockout threshold 5 **consecutive** failures, lock duration 15 minutes, link valid 24 hours, single use. A locked account returns 423 even with the right password; this tells an attacker that the email exists, which we accept for an internal LMS (unknown emails stay 401, crit. 5).
  - Builds on existing code: `POST /api/auth/login` and `PUT /api/users/:id` in `server/server.js` (admins can already overwrite a password; that stays). New columns/table go in idempotent migrations in `server/db.js`.
  - Inactive users (`active = 0`) still cannot log in after a reset; reactivation is unchanged.
  - Out of scope: user-chosen self-service reset, password-strength rules beyond 6 chars, audit log, CAPTCHA, IP-based rate limiting.
  - UX spec: `docs/design/LMS-7-lockout-password-reset.md`. Design: ADR-0003.
- **PO review (Sprint 1, 2026-11-30):** Accepted. AC1–AC14: one named test each in `test/auth.test.js` (plus the double-submit race, the reset pre-check, inactive users and idempotent migrations). AC15–AC17: `test/e2e/auth.e2e.cjs` (9 tests: hint, 423 via the UI, Locked/Unlock, non-admins see no actions, link → copy → reset → sign in, malformed token, signed-in edge case, 375px light/dark, HTML-name escaping). Tech review clean on lockout and tokens; UX Majors M2 (sign-in labels) fixed. Follow-ups outside this story's scope: LMS-9 (admin password overwrite), LMS-10 (email validation).
- **Design notes (tech-lead):** see **ADR-0003** (lockout and reset-token design).
  - **Migrations** (in `server/db.js`, after the main `db.exec` and before `seed()`). SQLite has no `ADD COLUMN IF NOT EXISTS`, so add a helper:
    ```js
    function addColumn(table, column, ddl) {
      if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    }
    addColumn('users', 'failed_logins', 'failed_logins INTEGER NOT NULL DEFAULT 0');
    addColumn('users', 'locked_until', 'locked_until TEXT');          -- SQLite UTC 'YYYY-MM-DD HH:MM:SS', NULL = not locked
    db.exec(`CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,                                 -- sha256(token) hex; plaintext never stored (AC14)
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,                                        -- datetime('now','+24 hours')
      used_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id);`);
    ```
    Store every timestamp in SQLite `datetime('now')` format and compare in SQL, the same way `sessions.expires_at` works. Convert to ISO only in API output, using `sqlTime()`: `new Date(sqlTime(x)).toISOString()`. Constants: `MAX_FAILED_LOGINS = 5`, `LOCK_MINUTES = 15`, `RESET_TTL_HOURS = 24`.
  - **`POST /api/auth/login`** (changed; no auth). Body `{ email, password }`.
    1. `u = SELECT * FROM users WHERE email = ? AND active = 1`. If there is no row, return **401** `Invalid email or password` and write nothing (AC5; inactive users behave the same way).
    2. If `u.locked_until > datetime('now')`, return **423** `{ "error": "Account locked. Try again later or ask your administrator to reset your password.", "locked_until": "<ISO 8601 UTC>" }`. Do not verify the password, do not increment the counter and do not extend the lock (AC2). The 423 is returned whatever password was sent.
       - `locked_until` was agreed with the UX spec so the UI can show the minutes remaining. It discloses nothing beyond what the 423 already does. Build it with `send(res, 423, {...})`, not `fail()`, because `fail` only carries a message.
    3. If `locked_until` is set but in the past, treat the account as fresh: `UPDATE users SET failed_logins = 0, locked_until = NULL` before step 4 (AC4).
    4. If the password is wrong, run this single atomic statement, which is safe under concurrent requests, and then return **401** `Invalid email or password`. The 5th failure also returns 401 (AC1):
       `UPDATE users SET failed_logins = failed_logins + 1, locked_until = CASE WHEN failed_logins + 1 >= 5 THEN datetime('now','+15 minutes') ELSE NULL END WHERE id = ?`
    5. If the password is right, `UPDATE users SET failed_logins = 0, locked_until = NULL` and return **200** `{ token, user }` (AC3).
    - Extend `publicUser()` to also strip `failed_logins` and `locked_until`, and use it in `authenticate()`, so `/api/me` and the login response never leak them.
  - **`GET /api/users`** (changed): add `(u.locked_until IS NOT NULL AND u.locked_until > datetime('now')) AS locked` and `u.locked_until` to the select.
    - Map `locked` to a boolean.
    - Response items gain `"locked": true|false` (AC7) and `"locked_until": "<ISO>"|null`. Return `null` when the user is not currently locked; this is used for the badge tooltip in the UX spec.
    - Do not expose `failed_logins`.
  - **`POST /api/users/:id/unlock`**: `roles('admin')`, empty body.
    - Unknown id returns 404 `User not found`. A non-admin gets 403 (from `roles`).
    - `UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?` returns **200** `{ "ok": true }`. It is idempotent (AC6).
  - **`POST /api/users/:id/reset-link`**: `roles('admin')`, empty body.
    - Unknown id returns 404. Instructor, manager or learner gets 403 (AC9).
    - In `tx()`:
      1. `DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL`, so only the newest link is valid (AC10).
      2. `token = crypto.randomBytes(32).toString('hex')` (64 hex chars).
      3. `INSERT (user_id, token_hash = sha256hex(token), created_by = req.user.id, expires_at = datetime('now','+24 hours'))`.
    - Response **201** `{ "url": "<origin>/#/reset/<token>", "expires_at": "2026-12-01T10:00:00.000Z" }` (AC8).
    - `<origin>` is `process.env.PUBLIC_URL` (trailing `/` stripped) if set, otherwise `` `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}` ``. Document `PUBLIC_URL` in the README.
    - Issuing a link for an inactive user is allowed. A reset does not reactivate the user (see Notes).
  - **`POST /api/auth/reset/check`** (token pre-check; no auth). Body `{ token }`.
    - Returns **200** `{ "valid": true, "email_hint": "l•••@lms.local", "expires_at": "<ISO>" }`, or **400** `{ "error": "Invalid or expired reset link" }` for any unknown, used, expired or malformed token. It is read-only and never consumes the token.
    - The reset page calls it on load and shows the invalid state (UX spec 3.4) straight away.
    - `email_hint` is the first character of the local part, then `•••`, then `@` and the domain. Only someone holding a valid 256-bit token sees it, and that person could reset the password anyway, so it reveals nothing new.
    - *Changed from the orchestrator and UX request (`GET /api/auth/reset/:token`, 410/404):*
      1. **POST with the token in the body, not GET with the token in the path.** The path of a GET is written to reverse-proxy access logs (the Caddy/nginx setup in the runbook), which would leave a live 24-hour credential in plain text in log files. That undoes AC14 (hash-only storage).
      2. **A single 400 rather than 410/404.** This keeps the uniform behaviour of AC12 and UX spec §3.4 / line 206 ("expired, used and unknown share one message on purpose"), and avoids a used-vs-never-existed oracle.
    - Frontend token format check: use exactly `/^[0-9a-f]{64}$/` (lowercase, as issued), not `{64,}`. Anything else goes straight to the invalid state.
  - **`POST /api/auth/reset`**: no auth. Body `{ token, password }`.
    1. If `String(token)` does not match `/^[0-9a-f]{64}$/`, or there is no row `WHERE token_hash = sha256hex(token) AND used_at IS NULL AND expires_at > datetime('now')`, return **400** `Invalid or expired reset link` (AC12).
    2. If `String(password).length < 6`, return **400** `Password must be at least 6 characters`. The token is untouched (AC13).
    3. In `tx()`:
       - `UPDATE password_resets SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL`. If `changes !== 1`, return 400 `Invalid or expired reset link`. This protects against a double-submit race.
       - `UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?`.
       - `DELETE FROM sessions WHERE user_id = ?` (AC11).
    4. Return **200** `{ "ok": true }`. Do not auto-login; the user signs in with the new password.
    - The frontend `api()` helper does not log out on 401 or 400 for `/api/auth/*`, so the reset page error handling works as is.
  - **UI** (in `public/app.js`, plus `public/styles.css` if the UX spec needs a dialog style). Follow `docs/design/` (ux-designer).
    - `renderLogin`: add the static "Forgot your password? Ask your administrator for a reset link." line. 423 errors already render `err.message` in `#err`.
    - New route `on('/reset/:token', fn, { public: true, bare: true })`. It works whether or not a user is logged in. It has two password inputs, does a client-side match and length check before calling the API, and shows success with a `#/login` link. Show the invalid-link copy on 400 `Invalid or expired reset link`.
    - `/people` (admin only):
      - Show a "Locked" badge (`badge bad`) and an "Unlock" button when `u.locked` is true.
      - Add a "Create reset link" button that opens a dialog with a read-only input, a Copy button (`navigator.clipboard.writeText`, falling back to selecting the input text) and the expiry from `fmtDate`/`toLocaleString`.
      - All values go through `esc()`.
  - **Tests:**
    - `test/auth.test.js` (new) covers AC1 to AC14. It may `import { db } from '../server/db.js'` after setting `LMS_DB` (same module instance as the server) to backdate `locked_until` and `expires_at`, and to assert that `token_hash` is 64 hex characters and never equals the plaintext token.
    - Use **fresh users created via `POST /api/users`** for lockout tests, so the seeded accounts are never locked.
    - `test/e2e/auth.e2e.cjs` covers AC15 to AC17.
  - **Risks:**
    1. **Lockout DoS:** anyone who knows an email can lock it for 15 minutes. This is accepted (see Notes); the admin can unlock.
    2. **Host-header injection** into the reset URL. Only the admin sees the URL. Recommend setting `PUBLIC_URL` in production (runbook).
    3. `PUT /api/users/:id` password overwrite does **not** revoke sessions today. This is out of scope; logged as follow-up candidate.
    4. Timing: unknown emails skip scrypt, so response time reveals whether an email exists. This is accepted, consistent with the 423 disclosure.
    5. The existing `test/api.test.js` does 1 bad login for `learner@`, which is well under the threshold.

### LMS-3: Due-date reminders and overdue notifications
- **Type:** Story · **Priority:** Should · **Estimate:** 5 (confirmed by tech lead) · **Status:** Accepted (Sprint 1 review, 2026-11-30)
- **As a** learner **I want** in-app notifications when an assigned course is due within 3 days or is overdue **so that** I finish compliance training on time.
- **As a** manager **I want** to be told when someone in my team has an overdue course **so that** I can follow up before it becomes a compliance issue.
- **Acceptance criteria**
  1. Given a learner with an incomplete enrollment whose `due_date` is today, tomorrow, or up to 3 days from today, When they call `GET /api/notifications`, Then the response contains an item `{ "type": "due_soon", "course_id", "course_title", "due_date" }` for it.
  2. Given a learner with an incomplete enrollment whose `due_date` is before today, Then `GET /api/notifications` contains `{ "type": "overdue", "course_id", "course_title", "due_date" }` for it (a course due today is `due_soon`, not `overdue`, matching the existing overdue rule `due_date < date('now')`).
  3. Given enrollments that are completed, have no due date, or are due in 4+ days, Then they produce no notification.
  4. Given a manager whose direct report (`users.manager_id` = manager) has an incomplete overdue enrollment, When the manager calls `GET /api/notifications`, Then it contains `{ "type": "team_overdue", "user_id", "user_name", "course_id", "course_title", "due_date" }`. Overdue courses of users who are not their direct reports, or of inactive users, never appear.
  5. Given the response, Then it has the shape `{ "count": <number of items>, "items": [...] }`, items sorted by `due_date` ascending, and each user only ever receives their own and (for managers) their direct reports' items. Unauthenticated calls get 401.
  6. Given a learner completes the course (progress reaches 100%), When notifications are fetched again, Then that course's `due_soon`/`overdue` items and the manager's matching `team_overdue` item are gone.
  7. Given a logged-in user with `count > 0`, When any page loads or the route changes, Then the header shows a bell with a badge showing the count (`9+` above 9); with `count = 0` the bell shows no badge.
  8. Given the user clicks the bell, Then a panel lists each item with course title, due date and status text ("Due in N days" / "Due today" / "Overdue" / "<name>: overdue"); clicking a learner item opens the course, clicking a `team_overdue` item opens that learner's transcript. With no items it shows "You're all caught up".
- **Notes / out of scope:**
  - Assumption: notifications are **computed at request time** from `enrollments` (no notifications table, no scheduler, no push). This makes "cleared on completion" automatic. "Today" is the server's UTC date, consistent with the existing overdue calculation.
  - Assumption: only direct reports count for managers (no skip-level). Admins/instructors get only their own learner items.
  - Out of scope: email/push delivery (no email server), mark-as-read / dismiss, per-user notification settings, configurable "3 days" window.
  - Builds on existing due-date/overdue logic in `server/server.js` (dashboard and transcript queries); reuse rather than duplicate.
  - UX spec: `docs/design/LMS-3-due-date-notifications.md`. Design: ADR-0002.
- **PO review (Sprint 1, 2026-11-30):** Accepted. AC1–AC6: `test/notifications.test.js` (unit and HTTP, including non-report, inactive report, unpublished course, 401, and completion clearing both learner and manager items). AC7–AC8: `test/e2e/notifications.e2e.cjs` (8 tests: badge = count, `9+`, no badge at 0, panel text and links, manager items to transcript, empty state, 375px topbar bell, completion clears after route change, failing request leaves the page usable). Tech-review M2 (missing e2e) is closed by that file. UX M5 (due dates a day early west of UTC) fixed, so cards and the bell agree. Follow-up: LMS-11 (due_date validation).
- **Design notes (tech-lead):** see **ADR-0002** (computed, not stored, notifications).
  - **Schema:** none. Optional index `CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id)` is not needed at current scale. `UNIQUE(user_id, course_id)` already indexes `user_id` first.
  - **Code:** new module `server/notifications.js` exporting `getNotifications(user)`. It imports `db` from `./db.js` and returns `{ count, items }`. Only the route wiring goes in `server/server.js`: `route('GET', '/api/notifications', auth, (req, res) => send(res, 200, getNotifications(req.user)))`. Keeping the logic out of `server.js` lets it be built in parallel with LMS-7.
  - **`GET /api/notifications`**: auth is any logged-in user. Unauthenticated calls get 401 from `authenticate` (AC5).
    - Response 200:
      ```json
      { "count": 3, "items": [
        { "type": "overdue",      "course_id": 1, "course_title": "…", "due_date": "2026-11-20" },
        { "type": "team_overdue", "user_id": 5, "user_name": "Lina Lee", "course_id": 1, "course_title": "…", "due_date": "2026-11-25" },
        { "type": "due_soon",     "course_id": 2, "course_title": "…", "due_date": "2026-12-02" } ] }
      ```
    - Own items, for every role:
      ```sql
      SELECT CASE WHEN date(e.due_date) < date('now') THEN 'overdue' ELSE 'due_soon' END AS type,
             c.id AS course_id, c.title AS course_title, e.due_date
      FROM enrollments e JOIN courses c ON c.id = e.course_id
      WHERE e.user_id = ? AND e.completed_at IS NULL AND e.due_date IS NOT NULL AND e.due_date <> ''
        AND c.published = 1 AND date(e.due_date) <= date('now', '+3 days')
      ```
      This matches AC1 to AC3. "Today" is `date('now')` (UTC), consistent with the dashboard rule `due_date < date('now')`.
    - Team items, **only when `user.role === 'manager'`**. Admins and instructors get only their own items:
      ```sql
      SELECT 'team_overdue' AS type, u.id AS user_id, u.name AS user_name, c.id AS course_id, c.title AS course_title, e.due_date
      FROM enrollments e JOIN users u ON u.id = e.user_id JOIN courses c ON c.id = e.course_id
      WHERE u.manager_id = ? AND u.active = 1 AND e.completed_at IS NULL AND e.due_date IS NOT NULL AND e.due_date <> ''
        AND c.published = 1 AND date(e.due_date) < date('now')
      ```
      This matches AC4. Always pass `user.id` as a bound parameter; never concatenate it as the dashboard does.
    - Merge the two lists and sort with a deterministic tiebreak, done in JS: `due_date` ASC, then `type`, then `course_title`, then `user_name`. `count = items.length` (AC5).
    - Completion clears items automatically, because `completed_at` is set by `recomputeProgress` at 100% (AC6).
    - Decision: courses with `published = 0` are excluded, because a learner cannot open them. Unpublishing a course silently hides its reminders, which is acceptable.
  - **UI** (`public/app.js`, `public/styles.css`; follow the UX spec in `docs/design/`):
    - In `shell()`, render a bell button with `aria-label` "Notifications", `aria-expanded`, and a badge (`count > 9 ? '9+' : count`, hidden when 0). Place it in **both** the sidebar and the mobile `.topbar`, which shows at 860px or less, or in one shared header element visible in both layouts.
    - After `shell()` renders on every route, call `api('/api/notifications')` without blocking the view. Ignore errors silently, because the 401 path already logs out (AC7).
    - The panel lists items with these status texts:
      - "Due today", "Due in N days" (N = whole UTC-day difference), "Overdue", "<name>: overdue".
      - Learner items link `#/course/:course_id`, and `team_overdue` items link `#/people/:user_id` (AC8).
      - Empty state: "You're all caught up".
    - Close the panel on Escape, on outside click and on route change. All text goes through `esc()`.
  - **Tests:**
    - `test/notifications.test.js` (new). Insert enrollments with relative due dates via `POST /api/enrollments` as admin, using `new Date(Date.now() + n*864e5).toISOString().slice(0,10)` for n = -1, 0, 1, 3 and 4, plus null and a completed one.
    - Cover a manager's direct report vs a non-report vs an inactive report, a 401, and that completion via the API removes the items.
    - Keep dates in UTC to avoid midnight flakiness: compute the dates from the server's date, not the local date.
    - `test/e2e/notifications.e2e.cjs` covers AC7 and AC8 at 375px.
  - **Risks:**
    1. `due_date` is free text from `POST /api/enrollments` (not validated). `date(x)` returns NULL for garbage, which yields no item. Follow-up: validate `YYYY-MM-DD` on assignment.
    2. The fetch on every route change is cheap: two indexed queries.
    3. UTC "today" vs the user's local date can be off by one near midnight. This is accepted per the Notes.

### LMS-9: Admin password change revokes the user's sessions and clears the lock
- **Type:** Story · **Priority:** Must · **Estimate:** 2 (confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As an** admin **I want** a password I set for a user to sign out every existing session of that user **so that** changing the password of a compromised account actually locks the attacker out.
- **Acceptance criteria**
  1. Given a user with two active sessions (two logins), When an admin calls `PUT /api/users/:id` with `{ "password": "<6+ chars>" }`, Then it returns 200, **both** old bearer tokens get 401 on `GET /api/me`, the new password logs in (200), and the old password gets 401.
  2. Given a user who is locked (5 failed logins) or has 1–4 failed attempts, When an admin sets a new password, Then `GET /api/users` shows `locked: false` for that user, the failed-attempt count in the DB is 0, and the user can log in at once with the new password (200, not 423).
  3. Given an admin with two sessions (A and B), When they change their **own** password with session A, Then session A still gets 200 on `GET /api/me` and session B gets 401.
  4. Given `PUT /api/users/:id` without `password`, or with `password` set to `""` or `null` (e.g. a name or role change), Then no session is revoked (the user's token still gets 200 on `GET /api/me`), the password is unchanged, and the lock and failed-attempt count are unchanged.
  5. Given `PUT /api/users/:id` with a non-empty `password` shorter than 6 characters, Then it returns 400 `Password must be at least 6 characters`, and nothing in the request is saved: other fields in the same body, the password, the sessions and the lock all stay as they were.
  6. Given the password change, the session revocation and the lock clear, Then they happen in one transaction: if any part fails, none of it is applied (the tech lead confirms this in review; no fault-injection test is required).
  7. Given an unknown user id, Then an admin gets 404 `User not found`. Given a non-admin, Then the call returns 403 (unchanged behaviour, covered by a test).
- **Notes / out of scope:** Source: Sprint 1 tech review m4, ADR-0003 risk 3. Same transaction pattern as `POST /api/auth/reset`. AC5 adds the same 6-character rule that register and reset already use; today `PUT` accepts any length. Tests go in `test/auth.test.js` or a new `test/users.test.js` (tech lead decides), using fresh users created with `POST /api/users`, never the seeded accounts. API only: the Edit user form needs no change, but its existing e2e journeys must stay green. Out of scope: revoking sessions on role change or deactivation (deactivation is already enforced on every request), and a self-service "change my password" screen.
- **Design notes (tech-lead):** estimate 2 confirmed. One route in `server/server.js`; no schema change.
  - **`PUT /api/users/:id`** (`roles('admin')`, unchanged 403/401). Rewrite the handler body:
    ```js
    const b = await readJson(req);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(p.id) || fail(404, 'User not found');
    const setPw = !(b.password == null || b.password === '');            // AC4: absent, null, "" = no change
    if (setPw && (typeof b.password !== 'string' || b.password.length < 6)) fail(400, 'Password must be at least 6 characters'); // AC5, before any write
    const hash = setPw ? hashPassword(b.password) : null;                // scrypt outside the transaction
    tx(() => {                                                           // AC6: one transaction
      db.prepare(`UPDATE users SET name=?, role=?, ... WHERE id=?`).run(...);  // unchanged statement
      if (setPw) {
        db.prepare('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').run(hash, u.id); // AC2
        db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(u.id, req.token);                              // AC1, AC3
      }
    });
    send(res, 200, { ok: true });
    ```
    `token <> req.token` keeps only the caller's own session; for another user it matches nothing, so all their sessions go (AC1). Same pattern as `POST /api/auth/reset`.
  - **Error contract:** 400 `Password must be at least 6 characters` (non-empty, non-string or < 6 chars; nothing saved), 404 `User not found`, 403 `Forbidden`, 401 unauthenticated.
  - **Tests:** new `test/users.test.js` (shared with LMS-10 API tests, same owner), fresh users via `POST /api/users`. AC1-AC5 and AC7 as listed; AC2 reads `failed_logins` from the DB; AC5 sends `{ name: 'X', password: '12345' }` and asserts the name, hash, sessions and lock are unchanged. AC6 is checked in review.
  - **Risk:** none new. The Edit user form sends `password` only when filled; existing e2e journeys must stay green.

### LMS-8: Bind the manager scope as a SQL parameter in the dashboard and course report
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 1 (confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As a** team **we want** every SQL statement to use bound parameters **so that** the engineering rule in `CLAUDE.md` holds everywhere and nobody copies an unsafe pattern.
- **Acceptance criteria**
  1. Given `server/*.js`, When an automated test reads the source, Then there is no SQL built by concatenating a value: no match for `/'\s*\+\s*Number\(/` and no `manager_id = ' +`. The two known cases (the dashboard manager scope at `server/server.js:256` and the course-report manager scope at `:580`, tech review m3) use `?` with `req.user.id` bound. Interpolating code constants (such as table and column names in `addColumn`) is allowed.
  2. Given a manager with one direct report and one learner who is not their report, both enrolled in the same course, When the manager calls `GET /api/dashboard`, Then the team figures include the report and not the non-report.
  3. Given the same data, When the manager calls `GET /api/reports/courses/:id`, Then `learners` contains the report and not the non-report.
  4. Given an admin or instructor, When they call the same two routes, Then they still see all learners (unchanged behaviour). Existing tests stay green.
- **Notes / out of scope:** Source: Sprint 1 tech review m3. Same fix pattern as m1 in `GET /api/users`. No behaviour change and no UI change. Out of scope: a general SQL linter.
- **Design notes (tech-lead):** estimate 1 confirmed. `server/server.js` only; no behaviour change.
  - `GET /api/dashboard` (`:256`): `const mgr = u.role === 'manager';` then `FROM users u LEFT JOIN enrollments e ON e.user_id = u.id ${mgr ? 'WHERE u.manager_id = ?' : ''} ${mgr ? 'AND' : 'WHERE'} u.role = 'learner' ...` and `.all(...(mgr ? [u.id] : []))`. Only code constants are interpolated (same pattern as `GET /api/users`).
  - `GET /api/reports/courses/:id` (`:580`): `${mgr ? 'AND u.manager_id = ?' : ''}` and `.all(course.id, ...(mgr ? [req.user.id] : []))`.
  - **Tests:** new `test/sql-scope.test.js`. (1) Static: read every `server/*.js` with `fs` and assert no match for `/'\s*\+\s*Number\(/` and `/manager_id = '\s*\+/` (AC1). (2) Create a manager, one report, one non-report via `POST /api/users`, enrol both in one course as admin; manager's `GET /api/dashboard` `team` and `GET /api/reports/courses/:id` `learners` contain the report only (AC2, AC3); admin sees both (AC4).

### LMS-11: Validate due dates when assigning courses
- **Type:** Story · **Priority:** Should · **Estimate:** 2 (confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21; UX note: `docs/design/LMS-11-due-date-validation.md`)
- **As a** manager **I want** an invalid due date rejected when I assign training **so that** reminders and overdue reports never silently miss an assignment.
- **Acceptance criteria**
  1. Given `POST /api/enrollments` with a `due_date` that is not a real calendar date in exactly `YYYY-MM-DD` format, When it is called by an admin, instructor or manager, Then it returns 400 `Due date must be a valid date (YYYY-MM-DD)`. Each of these must be rejected: `2026-13-01`, `2026-02-30`, `2027-02-29`, `2026-1-5`, `2026/12/01`, `01-12-2026`, `2026-12-01T00:00`, ` 2026-12-01` (leading space), `next friday`, the number `20261201`, `true`, an array and an object.
  2. Given a rejected `due_date`, Then **no** enrollment is created or changed for **any** of the `user_ids` in the request, including existing enrollments whose `due_date` would otherwise have been overwritten.
  3. Given a valid date such as `2028-02-29` (leap day) or `2026-12-31`, Then it returns 200 and the enrollment's `due_date` is stored exactly as sent.
  4. Given `due_date` omitted, `null` or `""`, Then it returns 200 and the enrollment has no due date (unchanged behaviour). Re-assigning an existing enrollment with an empty date clears its due date (unchanged behaviour).
  5. Given a valid date **in the past** (stakeholder decision 2026-12-01), Then it returns 200, the learner's `GET /api/notifications` immediately contains an `overdue` item for that course, and the course report shows the learner as overdue.
  6. Given the "Assign learners" form on the course report page, Then the due-date field is a native date input with a programmatically linked label (`getByLabel('Due date (optional)')` finds it), and the form is still usable at 375px in light and dark mode.
  7. Given the API returns 400 for the due date (an e2e test may force this with request interception, because Chromium's date input cannot produce an invalid value), Then the message `Due date must be a valid date (YYYY-MM-DD)` appears inline under the field, the input gets `aria-invalid="true"` and `aria-describedby` pointing at the message, focus moves to the input, no "Assigned" toast is shown, and the learner selection is kept.
- **Notes / out of scope:** Source: LMS-3 design risk 1 (a free-text `due_date` yields no notification). Existing code: `POST /api/enrollments` in `server/server.js` and `#assignForm` in `public/app.js` (it is already a date input, but its label is not linked; see retro action item 8). Validate before the transaction, and reuse the inline-error pattern from the LMS-7 reset page. Out of scope: cleaning invalid dates already stored (QA checks whether any exist in the demo seed and reports it at review), a minimum or maximum year, and editing a due date from the transcript page.
- **Design notes (tech-lead):** estimate 2 confirmed. No schema change (`enrollments.due_date` stays `TEXT`).
  - **API** (`server/server.js`, `POST /api/enrollments`): validate straight after `readJson`, before `getCourse`, the manager check and `tx()` (AC2: nothing written on 400).
    ```js
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    const isIsoDate = (s) => typeof s === 'string' && DATE_RE.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
    // in the route:
    const due = due_date === undefined || due_date === null || due_date === '' ? null : due_date;
    if (due !== null && !isIsoDate(due)) fail(400, 'Due date must be a valid date (YYYY-MM-DD)');
    ... st.run(uid, course_id, req.user.id, due)   // replaces `due_date || null`
    ```
    The round-trip rejects `2026-02-30`, `2027-02-29`, `2026-13-01`; the strict regex rejects padding, separators, time, spaces; `typeof` rejects numbers, booleans (including `false`), arrays and objects. Past dates are accepted (stakeholder decision 2); the notifications SQL already flags them overdue (AC5).
  - **UI** (`public/app.js`, `#assignForm`, per `docs/design/LMS-11-due-date-validation.md`): `id`/`for` pairs `assignUsers`, `assignDue`; `<div class="field-error" id="assignDueErr">`. Wrap the submit in `try/catch`: on `err.status === 400 && err.message === 'Due date must be a valid date (YYYY-MM-DD)'` set the inline error (`aria-invalid`, `aria-describedby`, focus), no toast, no `router()` (selection kept). Other errors: `toast(err.message)`. Lift the reset page's `setErr` into a shared top-level helper `setFieldError(input, errId, msg)` and reuse it for LMS-10.
  - **Tests:** API: new `test/enrollments.test.js` (every AC1 value, each with an existing enrollment whose due date must stay unchanged; AC3-AC5 incl. `GET /api/notifications` overdue item). E2E: `test/e2e/validation.e2e.cjs` (AC6, AC7 with `page.route` forcing a 400; 375px; `timezoneId: 'America/Los_Angeles'` per retro item 8).
  - **Risk:** existing rows with garbage dates stay (out of scope); QA reports the demo-seed count with `SELECT COUNT(*) FROM enrollments WHERE due_date IS NOT NULL AND due_date <> '' AND date(due_date) IS NOT due_date`.

### LMS-10: Validate email format on registration and user create/edit
- **Type:** Story · **Priority:** Should · **Estimate:** 3 (raised from the PO guess of 2 by tech lead: two forms, a shared client helper, a trim migration and e2e) · **Status:** Accepted (Sprint 2 review, 2026-12-21; UX note: `docs/design/LMS-10-email-validation.md`)
- **As an** admin **I want** invalid email addresses rejected **so that** every account can sign in, and reset hints and future email delivery work.
- **Acceptance criteria**
  *Rule: after trimming, an email is valid if it is at most 254 characters long and matches `^[^\s@]+@[^\s@]+\.[^\s@]+$` (exactly one `@`, a non-empty local part, and a domain with at least one dot and no spaces).*
  1. Given `POST /api/auth/register` or `POST /api/users` (admin) with an invalid email, Then it returns 400 `Enter a valid email address` and no user is created. Each of these must be rejected: `ana`, `@lms.local`, `ana@`, `ana@lms`, `ana @lms.local`, `ana@lms .local`, `a@b@lms.local`, a 255-character address, the number `5`, and an array. A missing or empty email keeps today's "required" message.
  2. Given a valid email with upper-case letters and/or surrounding spaces (e.g. `"  Ana.Silva+x@LMS.Local "`), Then the user is created with the email stored as `ana.silva+x@lms.local`, and the response and `GET /api/users` show that value.
  3. Given an account whose email is stored in lower case, When `POST /api/auth/login` is called with any letter case and surrounding spaces (e.g. ` LEARNER@LMS.LOCAL `), Then login succeeds. Lockout (LMS-7) counts these attempts against the same account.
  4. Given a live database that already holds a mixed-case email (a test may insert one straight into the DB), Then that user can still log in with any letter case, and registering or creating the same address in another case returns 409 (`Email already registered` / `Email already exists`). The tech lead decides the mechanism (a case-insensitive comparison or an idempotent migration in `server/db.js`) and records it in the design note.
  5. Given registering or creating an email that differs from an existing one only in case or spaces, Then it returns 409 and no user is created.
  6. Given the register form or the admin "Add user" form with an invalid email, When the user submits, Then no API call is made, the message `Enter a valid email address` appears inline under the email field, the field gets `aria-invalid="true"` and `aria-describedby` pointing at the message, and focus moves to the field. The form uses `novalidate`, so the browser's own bubble does not replace the inline message. A 400 from the API is shown the same way.
  7. Given both forms with the error showing, Then they work at 375px in light and dark mode, and the email field can be found with `getByLabel('Email')`.
- **Notes / out of scope:** Source: Sprint 1 tech review m8 (`emailHint` assumes `@`). The seeded accounts are already valid and lower case. Existing code: `POST /api/auth/register`, `POST /api/users` and `POST /api/auth/login` in `server/server.js`; `renderLogin` and the People user form in `public/app.js`. The inline-error pattern comes from the LMS-7 reset page. **`PUT /api/users/:id` is out of scope:** it cannot change an email today, and the Edit form shows the email as disabled, so there is nothing to validate. Also out of scope: changing an email after creation, checking that the mailbox exists, and internationalised (IDN) domains.
- **Design notes (tech-lead):** estimate **raised to 3** (two forms, shared client helper, a data migration and an e2e file, on top of the API rule).
  - **Mechanism decision (AC4):** `users.email` is already `TEXT NOT NULL UNIQUE COLLATE NOCASE` (since the first commit), so every `WHERE email = ?` is already case-insensitive (ASCII) and the UNIQUE index already makes case-only duplicates **impossible** in any existing DB. So: **no lower-casing migration** (mixed-case legacy rows keep working through NOCASE, AC4) and normalise only on write. The one gap is surrounding spaces (the API never trimmed), so add one idempotent, collision-safe migration in `server/db.js`:
    ```sql
    UPDATE users SET email = trim(email)
    WHERE email <> trim(email)
      AND NOT EXISTS (SELECT 1 FROM users o WHERE o.id <> users.id AND o.email = trim(users.email));
    ```
    Rows that would collide are left untouched (no UNIQUE error at startup); log their count with `console.warn` (count only, no addresses). Re-running is a no-op.
  - **API** (`server/server.js`): one helper next to the auth routes:
    ```js
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const INVALID_EMAIL = 'Enter a valid email address';
    /** Trimmed, ASCII-lower-cased address, or fail(400). Call after the "required" check. */
    function normEmail(v) {
      if (typeof v !== 'string') fail(400, INVALID_EMAIL);           // 5, [], {}
      const e = v.trim().replace(/[A-Z]+/g, s => s.toLowerCase());  // ASCII only = same folding as NOCASE
      if (e.length > 254 || !EMAIL_RE.test(e)) fail(400, INVALID_EMAIL);
      return e;
    }
    ```
    - `POST /api/auth/register` and `POST /api/users`: keep the existing "required" check but treat a string that trims to `''` as missing (today's messages unchanged), then `const email = normEmail(b.email)`; use `email` in the duplicate check (`SELECT 1 FROM users WHERE email = ?`, 409 unchanged texts) and the `INSERT`. Also catch a UNIQUE constraint error on the insert as 409, so a race returns 409, not 500.
    - `POST /api/auth/login`: look up with `typeof email === 'string' ? email.trim() : ''` (NOCASE handles case). No format check on login (a legacy address must still sign in). Lockout counts against the same row (AC3).
    - `emailHint` (m8): guard `at < 1` (return `'•••'`) for legacy rows without `@`.
  - **Error contract:** 400 `Enter a valid email address`; 400 required messages unchanged; 409 `Email already registered` / `Email already exists`.
  - **UI** (`public/app.js`, per `docs/design/LMS-10-email-validation.md`): `novalidate` on the register form and `#uf`; same regex + 254 limit client-side on the trimmed value; `#authEmailErr` / `#ufEmailErr` through `setFieldError` (see LMS-11); a 400 with `INVALID_EMAIL` is shown the same way. Login form unchanged. All output through `esc()`.
  - **Tests:** API in `test/users.test.js`: every AC1 value, AC2 stored value in response and `GET /api/users`, AC3 login with ` LEARNER@LMS.LOCAL ` plus a lockout count across cases, AC4 by inserting `Mixed@Case.Test` straight into the DB, AC5 duplicates by case and spaces, and the migration (insert `' pad@x.test'`, re-run `db.js` in a child process on the same `LMS_DB`, as the LMS-7 idempotency test in `test/auth.test.js` does, assert trimmed; a colliding pair is left alone and startup does not throw). E2E in `test/e2e/validation.e2e.cjs` (AC6, AC7 at 375px light/dark).
  - **Risk:** non-ASCII local parts fold differently in JS and SQLite, so normalisation is ASCII-only on purpose (IDN is out of scope).

### LMS-15: Move GitHub Actions to Node 24-compatible versions
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 1 (confirmed by tech lead) · **Status:** Accepted with conditions (Sprint 2 review, 2026-12-21): AC1, AC2 and AC4 proven now; AC3 needs the sprint PR's CI run. Points burn when the condition is met.
- **As an** admin **I want** the CI workflow to use action versions that run on a supported runtime **so that** CI does not break when GitHub removes the deprecated Node 20 action runtime.
- **Acceptance criteria**
  1. Given `.github/workflows/ci.yml`, Then every `uses:` action (today `actions/checkout`, `actions/setup-node` and `actions/upload-artifact`, plus `actions/cache` if LMS-14 adds it) is pinned to a major version whose `action.yml` declares `runs.using: node24`. Devops records each action's minimum major, and the source checked, in the design note.
  2. Given that list, When `npm test` runs, Then an automated test reads `ci.yml` and fails if any `uses:` line names a listed action below its minimum major, or names an action that is not on the list.
  3. Given the sprint PR (branch `sprint-2`), When CI runs on it, Then all 4 jobs (`npm test` on 22.x and lts/*, `e2e`, `docker compose`) succeed, and the run's annotations contain no "Node.js 20 actions are deprecated" warning. The run URL is recorded in `CHANGELOG.md`.
  4. Given the `test` matrix, Then it still tests the app on Node `22.x` and `lts/*`, and the `e2e` job still uses Node `22.x`. This story changes the runtime of the actions only, not the Node version the app is tested on.
- **Notes / out of scope:** Source: the deprecation warning on the LMS-1 runs (2026-12-01). AC3 uses the PR run, not a `main` run, because delivery is one PR per sprint; the first run on `main` after the merge is recorded as well when it happens. Overlaps with LMS-12: Dependabot `github-actions` updates keep the actions current after this one-off bump. Edit order on `ci.yml`: LMS-15, then LMS-14, then LMS-12. Out of scope: pinning actions to commit SHAs (possible later hardening).
- **Design notes (tech-lead):** estimate 1 confirmed. `.github/workflows/ci.yml` + a guard test.
  - **Versions (verified 2026-12-01** by fetching `action.yml` at each major tag from `raw.githubusercontent.com/actions/<name>/<tag>/action.yml` and reading `runs.using`; `api.github.com` returned 403 through the sandbox proxy, so release lists were not used):
    | Action | v4 | v5 | v6 | v7 | Minimum (node24) | Pin |
    |---|---|---|---|---|---|---|
    | `actions/checkout` | node20 | node24 | node24 | node24 | v5 | **`@v6`** |
    | `actions/setup-node` | node20 | node24 | node24 | node24 | v5 | **`@v6`** |
    | `actions/upload-artifact` | node20 | node20 | node24 | node24 | **v6** | **`@v6`** |
    | `actions/cache` (LMS-14) | node20 | node24 | node24 | (none) | v5 | **`@v5`** |
    Pin one major behind the newest (v7 of checkout/setup-node/upload-artifact and v6 of cache are fresh ESM rewrites; the v7 checkout adds a fork-PR guard only relevant to `pull_request_target`, which we do not use). Dependabot (LMS-12) proposes the newer majors as normal PRs. setup-node v5+ auto-caches only when `package.json` has `packageManager`/`devEngines.packageManager`, which we do not set, so no behaviour change.
  - Matrix untouched: `test` stays `22.x` + `lts/*`, `e2e` stays `22.x` (AC4).
  - **Test (AC2):** new `test/ci-config.test.js` (devops-owned; LMS-12 extends it). Parse every `uses:` line with a regex `/uses:\s*([\w.-]+\/[\w.-]+)@v(\d+)/`; a table `{ 'actions/checkout': 5, 'actions/setup-node': 5, 'actions/upload-artifact': 6, 'actions/cache': 5 }`; fail on an unknown action or a lower major. Red-path evidence (retro item 2): temporarily set one `@v4`, show the failing test output, revert.
  - **AC3** needs the sprint PR run (no "Node.js 20 actions are deprecated" annotation); URL into `CHANGELOG.md`.

### LMS-14: Make the Playwright browser install step in CI reliable
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 2 (confirmed by tech lead) · **Status:** Accepted with conditions (Sprint 2 review, 2026-12-21): AC1 to AC4 proven now; AC5 (red path) and AC6 (two green PR runs, cache hit) need CI. Points burn when the conditions are met.
- **As a** team **we want** the CI `e2e` job to fail only when a test fails, not when the browser download or apt install fails **so that** a red build always means a real regression, and nobody learns to ignore red builds.
- **Acceptance criteria**
  1. Given the `e2e` job, When the browser install command fails, Then it is attempted **3 times in total** (2 retries), with a wait of at least 10 seconds between attempts, and each attempt is logged as `attempt N/3`. A later attempt that succeeds lets the job carry on.
  2. Given the Chromium binaries for the pinned Playwright version are already cached, When the `e2e` job runs, Then `actions/cache` restores the browser directory (`~/.cache/ms-playwright`). The cache key is built from `runner.os` and the exact Playwright version (from `package.json`, or the lockfile hash once LMS-12 lands). The log shows a cache hit, the browser download is skipped, and only the OS packages are installed (`npx playwright install-deps chromium`, also retried as in AC1).
  3. Given the Playwright version changes, Then the cache key changes and the browsers are downloaded fresh (checked in review from the key expression).
  4. Given the install fails on all 3 attempts, Then the job fails at a step whose name contains "Install Playwright browsers", no e2e tests run, and the "Upload e2e output on failure" step finishes without an error even though the output files are missing.
  5. **Red-path evidence (retro action item 2):** on a throwaway branch where the install command is forced to fail (for example an invalid browser name), one CI run shows the 3 logged attempts, the job failing at the named step from AC4, and the upload step passing. The run URL is recorded in `CHANGELOG.md`, and the stakeholder deletes the branch afterwards.
  6. **Green-path evidence:** two consecutive CI runs on the sprint PR (branch `sprint-2`) with the same Playwright version both have a green `e2e` job, and the second run shows the cache hit from AC2. Both run URLs are recorded in `CHANGELOG.md`.
- **Notes / out of scope:** Source: LMS-1 red-path run [46660815256](https://github.com/nareshdevops9447/learning-hub/actions/runs/46660815256), where `e2e` failed at the install step before any test ran. **Stakeholder decision (2026-12-01):** the root cause cannot be read from the logs without auth, so this mitigation is accepted without a root-cause analysis. If a later run shows a real, repeatable defect, raise a Bug. Uses no third-party retry action: a shell loop is enough and keeps the action list small (LMS-15 AC2). Edit order on `ci.yml`: after LMS-15, before LMS-12. Out of scope: a prebuilt Playwright container image, and retrying failed **tests** (`retries` hides real flakiness).
- **Design notes (tech-lead):** estimate 2 confirmed. `.github/workflows/ci.yml` `e2e` job only (after LMS-15).
  - Steps after `npm install` (LMS-12 later swaps in `npm ci`):
    1. `id: pw` step: `echo "version=$(node -p "require('./package.json').devDependencies.playwright")" >> "$GITHUB_OUTPUT"`.
    2. `actions/cache@v5`, `id: pw-cache`, `path: ~/.cache/ms-playwright`, `key: ${{ runner.os }}-playwright-${{ steps.pw.outputs.version }}` (version-based, so AC3 holds and unrelated lockfile changes do not bust the cache; keep this key after LMS-12).
    3. `name: Install Playwright browsers (Chromium + OS deps)`, `if: steps.pw-cache.outputs.cache-hit != 'true'` → `retry npx playwright install --with-deps chromium`.
    4. `name: Install Playwright browsers (OS deps only, cache hit)`, `if: steps.pw-cache.outputs.cache-hit == 'true'` → `retry npx playwright install-deps chromium`.
    Shell retry (no third-party action), inline in both steps:
    ```bash
    retry() { for i in 1 2 3; do echo "attempt $i/3: $*"; if "$@"; then return 0; fi; if [ "$i" -lt 3 ]; then sleep 15; fi; done; echo "::error::failed after 3 attempts: $*"; return 1; }
    ```
    `if "$@"` keeps `-e` from aborting on the first failure; the step fails on the final `return 1` (AC4).
  - The upload step keeps `if: failure()` + `if-no-files-found: ignore` (AC4).
  - **Evidence:** red path on a throwaway branch with `chromium-nope` as the browser name (AC5); two green PR runs, the second with "Cache restored from key" (AC6). URLs into `CHANGELOG.md`. Reading the YAML is not evidence (retro item 2).
  - **Risk:** `install-deps` uses `sudo apt-get`; fine on `ubuntu-latest`. The cache holds only browsers, never `node_modules`.

### LMS-12: Automated dependency updates (Dependabot) and a committed lockfile
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 2 (raised from the PO guess of 1 by tech lead: lockfile, Dependabot config, CI switch, a five-file guard test and an ADR-0001 amendment) · **Status:** Accepted with conditions (Sprint 2 review, 2026-12-21): AC1 to AC5 and AC7 proven now; AC6 needs the sprint PR's CI run. Points burn when the condition is met.
- **As an** admin **I want** the base image, the test tooling and the CI actions kept up to date automatically **so that** security fixes reach us without anyone remembering to check.
- **Acceptance criteria**
  1. Given `.github/dependabot.yml` (version 2), Then it has three `updates` entries, each with `directory: "/"` and `schedule.interval: weekly`: `docker` (the `node:22.23.5-alpine3.24` base image in `Dockerfile`), `npm` (the `playwright` devDependency) and `github-actions` (the actions in `ci.yml`).
  2. Given the `docker` entry, Then semver-major updates of the `node` image are ignored, so Dependabot keeps the image on the Node 22 line. Moving the app to a new Node major is a product decision, not an automatic bump.
  3. Given `package-lock.json` is committed, Then `package.json` has no `dependencies` (the key is absent or `{}`), `playwright` is its only devDependency, pinned exactly, and the lockfile's root package (`packages[""]`) matches: no `dependencies`, and `devDependencies` is exactly `{ "playwright": "<same pin>" }`.
  4. Given the CI `e2e` job, Then it installs with `npm ci` instead of `npm install`, and the `test` and `docker` jobs still install nothing. The `Dockerfile` still does not run `npm install` or `npm ci`, and does not copy `package-lock.json` into a step that installs anything.
  5. Given AC1 to AC4, When `npm test` runs, Then an automated test checks them by reading `.github/dependabot.yml`, `package.json`, `package-lock.json`, `.github/workflows/ci.yml` and `Dockerfile` (plain text and JSON parsing, no new dependency).
  6. Given the sprint PR (branch `sprint-2`), When CI runs on it, Then all 4 jobs succeed with `npm ci` in the `e2e` job. The run URL is recorded in `CHANGELOG.md`.
  7. Given `ci.yml`, Then its `pull_request` trigger has no branch, path or actor filter that would skip Dependabot PRs (checked in review), so Dependabot PRs run every CI job like any other PR.
- **Notes / out of scope:** Source: Sprint 1 tech review m9 and ADR-0001 item 7. **Stakeholder constraints (2026-12-01):** the repo is `nareshdevops9447/learning-hub`, the config is a file in the repo, and the lockfile must not break the zero-runtime-dependency rule. Dependabot only reads its config from the default branch, so the first Dependabot PR can appear only after the Sprint 2 PR is merged to `main`. That is **not** an acceptance condition for this sprint: devops records the first Dependabot run or PR in `CHANGELOG.md` when it happens. Edit order on `ci.yml`: last, after LMS-15 and LMS-14. Out of scope: auto-merge, Dependabot security-only mode, grouping rules, and pinning actions to SHAs.
- **Design notes (tech-lead):** estimate **raised to 2** (lockfile + Dependabot config + CI switch + a five-file guard test + ADR-0001 amendment).
  - **Lockfile, verified in the tech-lead scratchpad on 2026-12-01** (Node 22.23.5, npm 10.9.9, registry `registry.npmjs.org` reachable): `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` wrote a `lockfileVersion: 3` file with exactly `""`, `node_modules/playwright` and `node_modules/playwright-core` (both 1.63.0, `resolved` on registry.npmjs.org, sha512 `integrity`), and **created no `node_modules`** and ran no install scripts, so ADR-0001 item 6 (no installs in the sandbox) still holds. `npm ci --dry-run --ignore-scripts` then reported `add playwright 1.63.0` with no sync error. Devops runs the same command in the repo root, checks `packages[""]` has no `dependencies` and `devDependencies == { playwright: "1.63.0" }`, and commits `package-lock.json`. Never run a plain `npm install` here.
  - **CI:** `e2e` job `npm install --no-audit --no-fund` → `npm ci --no-audit --no-fund`; update the stale comment. `test`/`docker` jobs install nothing. The `pull_request:` trigger stays filter-free (AC7). LMS-14 cache key stays version-based.
  - **`.github/dependabot.yml`:** `version: 2`; three entries with `directory: "/"`, `schedule.interval: weekly`: `docker` (with `ignore: [{ dependency-name: "node", update-types: ["version-update:semver-major"] }]`), `npm`, `github-actions`.
  - **Dockerfile:** unchanged (copies only `package.json`; `.dockerignore` unaffected).
  - **Test (AC5):** extend `test/ci-config.test.js`: parse `package.json`/`package-lock.json` with `JSON.parse`; read `dependabot.yml`, `ci.yml` and `Dockerfile` as text (line regexes, no YAML library): three `package-ecosystem` values, three `interval: weekly`, the node semver-major ignore, `npm ci` in `ci.yml` and no `npm install`, no `npm (install|ci)` in `Dockerfile`.
  - **ADR:** tech-lead amends ADR-0001 (items 5 and 7 superseded: lockfile committed, CI uses `npm ci`). No new ADR.

### LMS-13: Spike: can YouTube/Vimeo lessons keep the server-capped anti-skip rule?
- **Type:** Spike · **Priority:** Should · **Estimate:** 2 (timebox, not a size estimate; confirmed by tech lead) · **Status:** Accepted (Sprint 2 review, 2026-12-21, on ADR-0004; see the Sprint 2 review)
- **As a** team **we want** to know whether third-party player events can feed the existing server-capped progress heartbeat **so that** LMS-4 can be made Ready, re-scoped, or dropped on evidence rather than guesswork.
- **Acceptance criteria**
  1. Given the timebox (2 points of tech-lead effort; nobody works past it), Then the tech lead commits an ADR at `docs/adr/0004-third-party-video-lessons.md` with status **Proposed**, in the same format as ADR-0001 to ADR-0003.
  2. Given the ADR, Then it answers each of these with a sourced answer (a link to the vendor's docs, or the result of a throwaway prototype), or explicitly says "unknown" and why:
     a. Which events and getters the YouTube IFrame Player API and the Vimeo Player SDK expose for current time, duration, playback rate and play/pause/seek, and how often they can be polled.
     b. Whether the existing heartbeat (`watched_delta` capped at `elapsed * 2.05 + 1`, the 90% completion rule, and resume from `position`) can be fed from those events **without any server change**, and if not, the smallest server change.
     c. Which ways around the anti-skip rule are new compared with uploaded videos (for example the vendor's own speed menu, or seeking in the vendor UI), and whether the server cap still stops them.
     d. What duration the server trusts for a third-party lesson (instructor-entered `duration_sec`, the player's value, or both), and the risk of each.
     e. What must be allowed in the network and any CSP (script and frame origins), privacy-friendly embed options (`youtube-nocookie.com`, Vimeo `dnt`), and which URL forms LMS-4 should accept and reject.
     f. How e2e can test it offline (stubbed player script and iframe through `page.route`, as the Sprint 1 video fixture does), without reaching the vendors from CI.
  3. Given the findings, Then the ADR ends with a **recommendation: Go, Go with reduced scope (saying what is cut), or No-go**, plus a revised LMS-4 estimate in points and the main risks. If the timebox runs out before a question is answered, the recommendation must say so and default to "No-go until a follow-up spike", stating what that spike would answer.
  4. Given the spike, Then no production code changes: `server/`, `public/`, `package.json` and `ci.yml` are untouched by this item. Any prototype stays in the tech lead's scratchpad, or is committed under `docs/adr/` only as a short snippet inside the ADR.
  5. Given the ADR before sprint review, Then the PO updates LMS-4 **in the same sprint**: Go means Given/When/Then criteria and status Ready, ready for Sprint 3 planning; reduced scope means criteria for the kept part, with the cut parts recorded as Won't in LMS-4's notes or as a new item; No-go means LMS-4 is marked Won't, with the reason and the ADR link. Any product trade-off the ADR raises (for example accepting a weaker anti-skip guarantee for YouTube) goes to the stakeholder as an open question, not decided by the team.
- **Notes / out of scope:** Unblocks LMS-4 for Sprint 3. Acceptance for a spike: DoD items 1, 2 and 5 (tests, e2e, UX) do not apply because there is no product code. DoD #3 applies as a peer review of the ADR (the scrum master picks a reviewer other than the author, for example the backend developer). DoD #6 is the ADR itself, plus a one-line `CHANGELOG.md` entry. The PO accepts it when AC1 to AC5 are met, whatever the recommendation is: a well-argued No-go is a successful spike. Out of scope: building LMS-4, other video hosts (Wistia, Loom, and so on), and live streams.
- **Design notes (tech-lead):** timebox 2 confirmed. **Author: tech-lead** (AC1). **Reviewer: backend-developer** (owns the heartbeat cap in `POST /api/lessons/:id/progress` and `recomputeProgress`); frontend-developer is an optional second reader for the player-integration part.
  - Output: `docs/adr/0004-third-party-video-lessons.md` only, status Proposed. Prototype (stubbed `YT.Player` / `Vimeo.Player` fed through `page.route`) stays in the tech-lead scratchpad.
  - **Environment risk:** vendor docs hosts may be blocked by the sandbox proxy, like `api.github.com` today. Any question that cannot be sourced is answered "unknown" with the reason, as AC2 allows, and counts against the recommendation (AC3 default No-go).
  - Can run fully in parallel with all build tasks (touches no shared file).
- **PO update for AC5 (2026-12-01):** ADR-0004 recommends "Go with reduced scope". LMS-4 is now split into LMS-4a (YouTube, 5) and LMS-4b (Vimeo, 3), with criteria for both and the cut parts recorded as Won't in LMS-4's notes. The four product trade-offs are listed under "Questions for stakeholder (Sprint 3 planning)" in the Sprint 2 header and have not been decided by the team. The duration bug the spike found is logged as LMS-16. The heartbeat burst bypass found by the backend peer review (`docs/adr/0004-review-backend.md`) is logged as LMS-20. The ADR's "the server cap holds" claim is true only after LMS-20 is fixed, and the tech lead should correct ADR-0004 (c) and (d) as that review asks. Spike acceptance itself (AC1 to AC5, plus the ADR peer review) is done at the sprint review.

### LMS-20: Rapid heartbeats bypass the anti-skip cap (the 1-second grace is added per request)
- **Type:** Bug · **Priority:** Must · **Severity:** Critical · **Estimate:** 1 (tech lead confirmed, T19) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As an** admin / L&D **I want** video watch credit limited by real elapsed time however often the client reports **so that** a completion and its certificate always mean that the learner really played the video.
- **Bug:** this has existed since Sprint 0 and affects every uploaded video today. `POST /api/lessons/:id/progress` credits `min(watched_delta, elapsed × 2.05 + 1)` **per request**, so the 1 s grace is added again on every beat. Backend reproduction (`docs/adr/0004-review-backend.md`): 538 rapid heartbeats completed a 600 s lesson in **1.27 s** of real time (540.6 s credited, where the cap should allow about 3.6 s). The LMS-13 prototype missed it because it sent only one forged beat.
- **Acceptance criteria**
  1. Given a learner who opened a video lesson with `duration_sec = 600`, When they send 200 heartbeats back to back, each with `watched_delta: 10`, and in total about 2 s after opening, Then the total credited `watched_seconds` is at most `2.05 × (real seconds since opening) + 0.1` (about 4.2 s), and the lesson does not complete.
  2. Given any sequence of heartbeats, Then the total credit since the lesson was opened is never more than 2.05 × the real elapsed time since `GET /api/lessons/:id`, whatever the beat frequency. There is no per-request grace.
  3. Given an honest client sending a heartbeat every 10 s (tests simulate elapsed time by moving `last_report_at` back, as the existing tests do) with `watched_delta` equal to 10 s of playback at 1x, and of 20 s at 2x, Then each beat is credited in full and the lesson completes once 90% of `duration_sec` is credited.
  4. Given two heartbeats for the same learner and lesson sent concurrently (`Promise.all`), Then together they are credited no more than one beat would be for the same elapsed time. There must be no `await` between reading `lesson_progress` and writing it (tech lead confirms in review).
  5. Given a heartbeat that fails (for example 401 or 500), Then `last_report_at` does not move, so the next successful beat can still claim the elapsed time.
  6. Given the existing suites, Then `npm test` and `npm run e2e` stay green, including the Sprint 1 anti-skip journey (seeking to the end does not complete, real playback at `playbackRate = 2` does).
- **Notes / out of scope:** Fix proposed in the backend review: `delta = clamp(watched_delta, 0, elapsed × 2.05)`. At 2x with 10 s beats the honest headroom is about 0.25 s. Rare network jitter can under-credit a beat, which is the safe direction (the client re-adds pending time). Same route as LMS-16, so the two items run one after the other, never in parallel. **Completions already gained through this exploit cannot be identified afterwards:** nothing records the beat rate. Revoking or auditing past completions and certificates is out of scope (recorded 2026-12-01). Out of scope: rate-limiting heartbeats by IP or user, and proving that a human watched (no server can).

### LMS-16: Video completion must use only the staff-set duration (forged `duration` completes or blocks lessons)
- **Type:** Bug · **Priority:** Must · **Severity:** Major · **Estimate:** 3 committed, about 5 actual (tech lead T19 i5: server validation, UI, UX note and e2e; velocity records 3, no re-plan) · **Status:** Accepted (Sprint 2 review, 2026-12-21)
- **As an** admin / L&D **I want** video completion to depend only on a duration that staff control **so that** compliance completions and certificates mean that the learner actually watched the video.
- **As an** instructor **I want** to see and correct a video's duration when I save a lesson **so that** my learners can complete it.
- **Bug:** found by the LMS-13 spike (ADR-0004 c) and widened by the backend review (`docs/adr/0004-review-backend.md`). The progress route uses `max(client duration, lessons.duration_sec, lesson_progress.duration)` and, when `duration_sec = 0`, writes the client value back into `lessons.duration_sec` for everyone. A forged **small** duration (`1`) lets every learner complete the lesson at once. A forged **huge** duration (`1e9`) means nobody can ever complete it. It affects uploaded videos today (the editor saves 0 when `probeDuration` fails) and is a prerequisite for LMS-4a and LMS-4b.
- **Decision for lessons with `duration_sec = 0` (PO, 2026-12-01, agreed with the backend review): fail closed.** Heartbeats are still accepted, so resume and capped watch time are kept, but the lesson cannot complete until staff set a duration. *Rejected:* a fixed floor (any floor is either too short for long videos or impossible for short clips) and a 4xx on every beat (toast spam and lost resume data).
- **Acceptance criteria**
  *Server: trusted duration*
  1. Given a video lesson with `duration_sec = 100`, When a learner sends heartbeats with any client `duration` (`1`, `0.5`, `"5"`, `-1`, `1e9`, or none), Then the `duration` in the response is exactly 100, `lesson_progress.duration` is stored as 100, and the lesson completes when, and only when, credited `watched_seconds` reaches 90.
  2. Given any video lesson, When any heartbeat is sent, Then `lessons.duration_sec` is unchanged. A heartbeat never writes to `lessons`, so a second learner's outcome is never affected (covers both the forged-1 and the forged-1e9 cases).
  3. Given a video lesson with `duration_sec = 0` that a learner has opened, When they send `{ "position": 30, "duration": 1, "watched_delta": 1 }` (the ADR-0004 reproduction), Then the response is 200 with `"completed": false`, `"just_completed": false` and `"duration_required": true`. `last_position` is stored (30), capped watch time is added to `watched_seconds`, and course progress is unchanged. For a lesson with `duration_sec > 0`, `duration_required` is `false` or absent.
  4. Given a learner on a `duration_sec = 0` lesson with at least 54 s credited, When staff set `duration_sec` to 60 and the learner sends one more heartbeat, Then the lesson completes (`"just_completed": true`). With less than 54 s credited, it does not.
  *Server: write validation*
  5. Given staff call `POST /api/modules/:id/lessons` or `PUT /api/lessons/:id`, When the resulting lesson has `type = 'video'` and `duration_sec` is missing, `0`, negative, not an integer (`12.5`, `"60"`, `null`) or above `86400`, Then it returns 400 `Video lessons need a duration (duration_sec > 0)` and nothing is saved. Integers from `1` to `86400` are accepted. This includes a `PUT` that changes only the title of a legacy video lesson with `duration_sec = 0`: staff must set the duration on their next edit.
  6. Given a text lesson (or other non-video type), Then `duration_sec` may be `0` or omitted, and any value sent must be a non-negative integer. Otherwise the request returns 400 with the same message.
  7. Given a learner, Then both lesson routes still return 403 (unchanged).
  *UI*
  8. Given the course editor for a video lesson, Then a visible, required, labelled **Duration** field is shown (`getByLabel` finds it; the UX note sets seconds or mm:ss). When the video URL changes or an upload finishes, it is pre-filled from the video probe. If the probe fails, the field stays empty for the instructor to type a value. The saved `duration_sec` equals the field's value.
  9. Given the API returns 400 `Video lessons need a duration (duration_sec > 0)`, Then the message appears inline under the Duration field (`aria-invalid="true"`, `aria-describedby`, focus on the field), following the LMS-10/LMS-11 pattern, and no success toast is shown.
  10. Given a learner opens a video lesson with `duration_sec = 0`, or a heartbeat returns `duration_required: true`, Then a non-blocking notice reads `This video can't be marked complete until your instructor sets its length.` The video still plays and no error toast is shown.
  11. Given the editor and the learner notice, Then both work at 375px in light and dark mode.
  12. Given the suites, Then `npm test` covers AC1 to AC7, `test/e2e/` covers AC8 to AC11, and the Sprint 1 anti-skip journey stays green. Existing tests and fixtures that create video lessons without a duration are updated to send one.
- **Notes / out of scope:**
  - No schema change and no migration. Seed videos already have non-zero durations. `b.duration` is still accepted in the heartbeat body for compatibility but ignored. Tests use fresh lessons created by staff through the API, and may set `duration_sec` / backdate `last_report_at` in the DB.
  - **Existing data:** values written back by this bug cannot be told apart from staff values. At review QA reports the demo-seed count of video lessons with `duration_sec = 0`, `< 5` or `> 86400`, and the PO decides on any clean-up. **Completions gained through the exploit cannot be identified afterwards** (recorded 2026-12-01). Revoking or recomputing them is out of scope.
  - LMS-4a/4b build on the Duration field from this item (pre-filled from the vendor player instead of the probe).
  - Runs after or before LMS-20, never in parallel (same route). UI work is in `public/app.js`, so it must not run in parallel with LMS-10/LMS-11 UI tasks.
  - Out of scope: a "missing duration" report for staff, back-filling durations, and the transcript `watched_pct` for lessons without a duration.

### LMS-4: YouTube / Vimeo lessons with progress tracking
- **Type:** Story · **Priority:** Should · **Estimate:** 8 in total (revised from 5 by ADR-0004), tracked as LMS-4a (5) + LMS-4b (3) · **Status:** Split on 2026-12-01 into LMS-4a and LMS-4b; **superseded on 2026-12-22 by the Sprint 4 items LMS-26 to LMS-33** (video-provider architecture, YouTube provider, playlist import, lesson creation, progress, compliance gate). No work is tracked on this item; it stays as the parent record.
- **As an** instructor **I want** to use YouTube or Vimeo links as lesson videos **so that** I don't have to upload large files.
- **Original acceptance criteria (superseded by LMS-4a and LMS-4b):**
  1. Given a YouTube URL in a video lesson, When a learner plays it, Then progress, resume and the 90% anti-skip rule work exactly as they do for uploaded videos.
  2. Given an unsupported URL, When the instructor saves, Then they see a clear validation error.
- **Notes / out of scope:**
  - Sprint 3 candidate (stakeholder scope decision, 2026-12-01). The LMS-13 spike (ADR-0004, `docs/adr/0004-third-party-video-lessons.md`) recommends **Go with reduced scope**. Third-party lessons reuse the unchanged, server-capped heartbeat through a client-side player adapter. The server adds URL validation and canonicalisation, and requires a staff-set `duration_sec > 0`. There is no schema change and no new npm dependency.
  - **Prerequisites:** LMS-16 (forged duration bug) and LMS-20 (heartbeat burst bypass), both Sprint 2. Without them, every third-party lesson could be completed almost instantly.
  - **Order condition (ADR-0004):** the YouTube facts come from a secondary source, and the YouTube ToS could not be read. If nobody confirms the official IFrame API reference and Developer Policies on an unblocked network before Sprint 3 planning, LMS-4b (Vimeo) ships first and LMS-4a is held for a follow-up spike (ToS on measuring playback, embed playback rates, referrer requirement, nocookie behaviour). See stakeholder question 2.
  - **Won't (cut from LMS-4 by ADR-0004):** playlists; live streams (YouTube `/live/`, Vimeo `/event/`); YouTube Shorts; start-time (`t=`) parameters, which are dropped; hiding or locking the vendor's controls; client-side playback-speed limits (the server cap is enough); vendor captions and chapters integration; Vimeo showcases, albums, channels and groups; YouTube channels and `@handles`; other hosts (Wistia, Loom and so on); the sandboxed relay iframe for vendor scripts (not prototyped); adding a `Content-Security-Policy` header (none exists today; if one is added later it must allow the vendor origins listed in ADR-0004 e).

### LMS-4a: YouTube video lessons with server-capped progress
- **Type:** Story · **Priority:** Should · **Estimate:** 5 (ADR-0004; the tech lead confirms at Sprint 3 planning) · **Status:** Superseded (2026-12-22) by LMS-26 (provider abstraction), LMS-27 (YouTube provider, privacy-enhanced embed, consent gate) and LMS-31 (failure states), all Sprint 4 and blocked until compliance approval. Its server-side URL rule and anti-skip e2e criteria are reused there. Old status was: Ready pending stakeholder, blocked on questions 1 to 4 (question 3 answered YES on 2026-12-22; 1, 2 and 4 go to the Sprint 4 compliance review). Not a Sprint 3 item.
- **As an** instructor **I want** to paste a YouTube link as a video lesson **so that** I don't have to upload large files, while learners still have to really watch it to complete it.
- **Acceptance criteria**
  *Server: URL rule (shared by every video lesson; covers both providers so that LMS-4b only adds the player)*
  1. Given staff create (`POST /api/modules/:id/lessons`) or update (`PUT /api/lessons/:id`) a video lesson with any of these `video_url` values: `https://www.youtube.com/watch?v=dQw4w9WgXcQ`, the same with `m.` or no `www.`, `https://youtu.be/dQw4w9WgXcQ`, `https://www.youtube.com/embed/dQw4w9WgXcQ`, `https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ`, or `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42&si=abc&list=PL1`, Then the request succeeds and the stored `video_url` is exactly `https://www.youtube.com/watch?v=dQw4w9WgXcQ`.
  2. Given the Vimeo forms `https://vimeo.com/76979871`, `https://vimeo.com/76979871/abc123def4` and `https://player.vimeo.com/video/76979871?h=abc123def4`, Then they are accepted and stored as `https://vimeo.com/76979871` or `https://vimeo.com/76979871/abc123def4`.
  3. Given any of these `video_url` values, Then the request returns 400 `Unsupported video URL` and nothing is saved: `http://www.youtube.com/watch?v=dQw4w9WgXcQ`, a playlist (`https://www.youtube.com/playlist?list=PL1`, or a `list=` with no `v=`), a channel or `@handle`, `https://www.youtube.com/live/dQw4w9WgXcQ`, `https://www.youtube.com/shorts/dQw4w9WgXcQ`, a video ID that is not 11 characters of `[A-Za-z0-9_-]`, a URL with a username/password or a port, `https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ`, a Vimeo showcase, album, channel, group or `/event/` URL, and `javascript:alert(1)`.
  4. Given an uploaded file (`/uploads/...`) or an `https:` URL ending in `.mp4` or `.webm`, Then it is accepted unchanged (existing behaviour). Given a `PUT /api/lessons/:id` body that does not include `video_url`, Then a legacy stored URL is not re-validated and the update succeeds.
  5. Given a YouTube or Vimeo `video_url` with `duration_sec` missing, 0, negative or not an integer in 1 to 86400, Then the request returns 400 `Video lessons need a duration (duration_sec > 0)` and nothing is saved (the LMS-16 rule, which applies to every video lesson).
  *Editor*
  6. Given the lesson editor with a YouTube link, When the instructor pastes it, Then the Duration field (built in LMS-16) is pre-filled from the YouTube player's reported duration, the instructor can change it, and the saved `duration_sec` equals the field's value. A 400 `Unsupported video URL` or `Video lessons need a duration (duration_sec > 0)` is shown inline under the matching field (`aria-invalid`, `aria-describedby`, focus on the field), following the LMS-10/LMS-11 inline-error pattern.
  *Learner playback (e2e against a stubbed YouTube player; no request reaches a vendor)*
  7. Given a published YouTube lesson with `duration_sec = 20`, When the learner presses play and the stub plays at 1x past 18 seconds, Then the lesson completes, exactly as for uploaded videos.
  8. Given the same lesson, When the stub seeks to the end and a heartbeat is sent, Then the lesson does not complete. When the stub plays at rate 4, Then server credit stays within the existing cap (about 2.05x wall clock).
  9. Given a learner with a saved `last_position` on a YouTube lesson, When they reopen it, Then the player is asked to seek to that position (`seekTo(last_position, true)`) once it is ready.
  10. Given a YouTube lesson, Then the player iframe is built from the parsed video ID on `https://www.youtube-nocookie.com/embed/<id>` (never from the raw stored URL), playback does not autostart, and the YouTube API script is requested only on a YouTube lesson page. Opening any other page makes no request to a YouTube host.
  11. Given the stub raises a player error (for example the video was removed), Then the learner sees `This video can't be played. Ask your instructor to check the lesson.`, the page has no uncaught errors, and nothing is credited.
  12. Given the lesson page, Then it works at 375px in light and dark mode.
  13. Given `npm test`, Then the server URL parser has unit tests for every value in AC1 to AC4. Given `npm run e2e`, Then AC6 to AC12 run fully offline: the vendor script and iframe hosts are served from stubs in `test/e2e/fixtures/` through `page.route`.
- **Notes / out of scope:** Design: ADR-0004 (to be moved to Accepted by the tech lead). Depends on LMS-16 and LMS-20 (Sprint 2). LMS-16 already delivers the duration rule, the editor Duration field and the learner notice, so the tech lead may lower this estimate at Sprint 3 planning. Includes the shared parts: the provider adapter refactor of the existing `<video>` tracking loop and the server URL parser for both providers. The stubs can drift from the real vendor API, so before release someone runs an optional manual smoke test against real YouTube, outside CI. **If LMS-4b ships first** (order condition in LMS-4), the shared parts move into LMS-4b and the tech lead re-estimates both items. Cut scope: see the Won't list in LMS-4.

### LMS-4b: Vimeo video lessons with server-capped progress
- **Type:** Story · **Priority:** Should · **Estimate:** 3 (ADR-0004; assumes LMS-4a is done first; the tech lead confirms at Sprint 3 planning) · **Status:** Superseded (2026-12-22): Vimeo is no longer scheduled; "additional video-provider support" is LMS-36 in the Sprint 5 outline, built on the provider architecture of LMS-26. Its criteria stay as input for LMS-36. Not a Sprint 3 item.
- **As an** instructor **I want** to paste a Vimeo link, including an unlisted one, as a video lesson **so that** I can use videos the company already hosts on Vimeo.
- **Acceptance criteria**
  1. Given a published Vimeo lesson (`https://vimeo.com/76979871`, `duration_sec = 20`), When the learner presses play and the stubbed Vimeo player plays at 1x past 18 seconds, Then the lesson completes.
  2. Given the same lesson, When the stub fires `seeking`/`seeked` to the end and a heartbeat is sent, Then the lesson does not complete. When the stub reports rate 2 through `playbackratechange`, Then credit stays within the existing server cap.
  3. Given a learner with a saved `last_position`, When they reopen the lesson, Then the player is asked to `setCurrentTime(last_position)` once it is ready.
  4. Given an unlisted lesson stored as `https://vimeo.com/76979871/abc123def4`, Then the player iframe is `https://player.vimeo.com/video/76979871?h=abc123def4&dnt=1`, built from the parsed ID and hash, never from the raw URL, and playback does not autostart.
  5. Given a Vimeo lesson, Then `https://player.vimeo.com/api/player.js` is requested only on a Vimeo lesson page.
  6. Given the stub raises a player error, Then the learner sees `This video can't be played. Ask your instructor to check the lesson.`, with no uncaught page errors and no credit.
  7. Given the lesson editor with a Vimeo link, Then the duration field is pre-filled from the Vimeo player's duration and can be edited, as in LMS-4a AC6.
  8. Given `npm run e2e`, Then AC1 to AC7 run fully offline against a Vimeo stub in `test/e2e/fixtures/`, and the lesson page works at 375px in light and dark mode.
- **Notes / out of scope:** Design: ADR-0004 (finding a, Vimeo facts from the vendor's own SDK README, so no sourcing condition). Depends on LMS-16, and on LMS-4a for the adapter, the URL parser and the editor duration field. If the stakeholder chooses Vimeo first, those shared parts plus the server criteria (LMS-4a AC2 to AC5 for Vimeo) move here and the tech lead re-estimates. Vimeo limits that are accepted: speed changes may be disabled by the video owner or need a PRO account, and `ended` does not fire when loop is on. Cut scope: see the Won't list in LMS-4.

### LMS-17: Enforce the 6-character password minimum when an admin creates a user
- **Type:** Bug · **Priority:** Should · **Estimate:** 1 (confirmed by the tech lead, Sprint 3 planning 2026-12-22) · **Status:** Accepted (PO, 2026-12-22; condition: tech-lead final review T28)
- **As an** admin / L&D **I want** the same password minimum on every path that sets a password **so that** no account starts with a password weaker than the one self-registration allows.
- **Acceptance criteria**
  1. Given an admin, When `POST /api/users` is called with a non-empty `password` shorter than 6 characters (e.g. `"12345"`), or with a non-string password (`123456`, `true`, `["abcdef"]`, `{}`), Then it returns 400 `Password must be at least 6 characters` and no user is created.
  2. Given a password of exactly 6 characters, Then the user is created (201) and can log in with it.
  3. Given a missing or empty password, Then today's `Name, email and password are required` message is unchanged.
  4. Given the admin "Add user" form with a password shorter than 6 characters, When the admin submits, Then the message is shown inline under the password field (same pattern as LMS-10), and no user is created.
- **Notes / out of scope:** Source: QA test plans for Sprint 2 (`POST /api/users` accepts passwords shorter than 6 characters). Register, reset and `PUT /api/users/:id` (LMS-9) already enforce the rule. Existing accounts with short passwords are not forced to change (out of scope).
- **Design notes (tech-lead):** estimate 1 confirmed. `server/server.js` (`POST /api/users`), `public/app.js` (Add-user form). No schema change.
  - **Validator, structured so LMS-19 (the stretch) can be cut cleanly (2026-12-22):**
    - This item adds `const passwordOk = (p) => typeof p === 'string' && p.length >= 6;` next to `normEmail` and uses it **only in `POST /api/users`**.
    - `PUT /api/users/:id` keeps its existing LMS-9 inline check (same semantics). `POST /api/auth/register` and `POST /api/auth/reset` are **not touched** by this item, so their current coercion of non-string passwords is unchanged.
    - Everything LMS-19 adds (the `/\S/` rule, using `passwordOk` in register, reset and `PUT`, and with it the non-string rejection on register and reset) ships only in LMS-19's own tasks (board T4 and T5b). If LMS-19 is cut, none of it ships.
  - **`POST /api/users`, validation order (shared with LMS-25 AC4; every check comes before `hashPassword` and before any write):**
    1. Required fields: `!b.name || missingEmail(b.email) || b.password == null || b.password === ''` → 400 `Name, email and password are required` (AC3, unchanged).
    2. Email: `normEmail(b.email)` → 400 `Enter a valid email address` (LMS-10).
    3. Password: `if (!passwordOk(b.password)) fail(400, 'Password must be at least 6 characters')` (AC1). Non-strings (`123456`, `true`, `[...]`, `{}`) fail here, not at step 1. The current `!b.password` is falsy only for `""`, `0`, `false` and `null`, so `0`/`false` should also give the password message: use `== null || === ''` for "missing".
    4. Role (LMS-25). (`manager_id` is not validated; that is LMS-38.)
    5. Duplicate email: 409 `Email already exists`. This is a conflict, not a validation error, so it comes after all 400s and before the insert. `insertUser` keeps its race-to-409 guard.
  - **UI (`#uf`, per `docs/design/LMS-17-18-25-user-forms.md` §2):** the client check `const pwShort = (v) => v.length > 0 && v.length < 6;` (length only; the "only spaces" rule and the register/reset pages belong to LMS-19) shows the UX text **`Use at least 6 characters.`** inline in `#ufPwErr`, with focus and no request. A server 400 `Password must be at least 6 characters` is shown inline as is (UX §2). Other errors are unchanged.
  - **Exact server password strings (not changed this sprint; the UI matches them, it does not rewrite them).** The server strings are fixed by LMS-17 AC1/AC3, LMS-19 AC1 ("that endpoint's existing message") and the baseline tests, so they are not unified with the client text:
    | Route | Missing or empty | Too short, non-string, or only whitespace |
    |---|---|---|
    | `POST /api/users` | `Name, email and password are required` | `Password must be at least 6 characters` |
    | `PUT /api/users/:id` | (empty means no change) | `Password must be at least 6 characters` |
    | `POST /api/auth/reset` | `Password must be at least 6 characters` | `Password must be at least 6 characters` |
    | `POST /api/auth/register` | `Name, email and a password of 6+ characters are required` | same |

    On register and reset, the non-string and whitespace-only rows apply only once LMS-19 ships (stretch). Until then those two routes behave exactly as today. The client text for its own check is always `Use at least 6 characters.` (UX). The client sends a server 400 to the password slot when the message matches `/^Password must/`. The register message names several fields, so it stays in the form-level slot it uses today.
  - **Tests:** `test/user-validation.test.js` (new; shared by LMS-17/25/19, each appends its own `describe`). AC1: every listed value → 400 and `SELECT COUNT(*) FROM users WHERE email = ?` → 0. AC2: 201, then login succeeds. AC3: password omitted, `null` and `""` → the required message. e2e AC4 in `test/e2e/account-security.e2e.cjs` (new, QA).
  - **Risk:** none new. `test/users.test.js` (LMS-9/10 baseline) is not edited.

### LMS-18: An admin password change cancels the user's outstanding reset links
- **Type:** Story · **Priority:** Should · **Estimate:** 1 (confirmed by the tech lead, Sprint 3 planning 2026-12-22) · **Status:** Accepted (PO, 2026-12-22; see "Sprint 3 acceptance log"; condition: tech-lead final review T28)
- **As an** admin **I want** setting a user's password to cancel any reset link I issued earlier **so that** a link sent before an account was compromised (or sent to the wrong person) cannot undo the new password.
- **Acceptance criteria**
  1. Given a user with an unused, unexpired reset link, When an admin sets their password with `PUT /api/users/:id` (`{ "password": "<6+ chars>" }`), Then `POST /api/auth/reset/check` and `POST /api/auth/reset` with that link's token both return 400 `Invalid or expired reset link`, and the admin's new password still works.
  2. Given `PUT /api/users/:id` without a password (or with `""`/`null`), Then an outstanding reset link stays usable.
  3. Given a new reset link issued **after** the admin password change, Then it works normally.
  4. Given the password change, the session revocation, the lock clear (LMS-9) and the link cancellation, Then they all happen in one transaction (checked in tech-lead review).
- **Notes / out of scope:** **PO decision (2026-12-01):** yes, an admin password change cancels outstanding links. It is consistent with LMS-7 AC10 (only the newest credential is valid) and with LMS-9's purpose (lock an attacker out). Source: QA LMS-9 test plan, "ambiguous" note. QA records the current behaviour during Sprint 2 exploratory testing. No UI change.
- **Design notes (tech-lead):** estimate 1 confirmed. `server/server.js` (`PUT /api/users/:id` only). No schema change.
  - Inside the existing `tx(() => { … if (setPw) { … } })`, after the session `DELETE`, add `db.prepare('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL').run(u.id);`. The rows are deleted rather than marked used because that is what `POST /api/users/:id/reset-link` already does ("newest link wins"). Used rows stay for the audit trail. AC2 holds because the statement only runs when `setPw`. AC3 holds because a later reset-link call inserts a fresh row. AC4 holds because the password, lock clear, sessions and resets are all in one `tx`, and a throw rolls all four back.
  - The response is unchanged (`{ ok: true }`). `POST /api/auth/reset` and `/reset/check` need no change: `findReset` already finds no row.
  - **UI:** the story says no UI change. The UX warning and toast copy (`docs/design/LMS-17-18-25-user-forms.md` §4, "…cancels any reset link you sent them") is a frontend-only change, done in the LMS-17 UI task (same form). No API field is needed.
  - **Tests:** `test/reset-links.test.js` (new). Get a token from `POST /api/users/:id/reset-link`, then `PUT` a password, then `/reset/check` and `/reset` → 400 `Invalid or expired reset link`, and logging in with the new password → 200 (AC1). `PUT` with no password, `""` or `null`, then `/reset/check` → 200 (AC2). New link after the change → `/reset` 200 (AC3). AC4 is checked in review. Test hook: none needed in product code. The test opens `LMS_DB` with `DatabaseSync` and counts unused `password_resets` rows for the user (0 after AC1).
  - **Risk:** none. `test/auth.test.js` and `test/users.test.js` (baseline) are not edited.

### LMS-19: Reject passwords that are only spaces
- **Type:** Story · **Priority:** Could · **Estimate:** 1 (confirmed by the tech lead, Sprint 3 planning 2026-12-22) · **Status:** Accepted (PO, 2026-12-22, delivered as the Sprint 3 stretch; condition: tech-lead final review T28; accepted deviation: register form blocks only whitespace-only passwords inline)
- **As an** admin / L&D **I want** whitespace-only passwords rejected **so that** nobody can set a password of six spaces that only looks valid.
- **Acceptance criteria**
  1. Given `POST /api/auth/register`, `POST /api/users`, `PUT /api/users/:id` or `POST /api/auth/reset`, When the password is 6 or more characters but contains only whitespace (e.g. `"      "`, tabs, or a mix), Then it returns 400 with that endpoint's existing short-password message and nothing is saved (for reset, the token stays usable).
  2. Given a password with leading or trailing spaces around other characters (e.g. `" abc def "`), Then it is accepted and stored exactly as sent (passwords are never trimmed), and logging in needs the same spaces.
  3. Given the register form and the reset page, When the password is whitespace only, Then the client shows the same inline error without calling the API.
- **Notes / out of scope:** **PO decision (2026-12-01):** reject whitespace-only passwords, but never trim passwords. Source: QA LMS-9 test plan, "ambiguous" note (register and reset behave the same today, so this is a consistency improvement, not a defect). Out of scope: password strength rules or blocklists (unchanged from LMS-7).
- **Design notes (tech-lead):** estimate 1 confirmed. `server/server.js` (four routes), `public/app.js` (register form, reset page). No schema change.
  - **Separable stretch (2026-12-22):** every change below ships only in LMS-19's tasks (board T4 server, T5b client). If LMS-19 is cut, register and reset keep today's behaviour, including the non-string coercion, and `#uf` keeps LMS-17's length-only check.
  - **Server:** extend the shared validator from LMS-17 to `const passwordOk = (p) => typeof p === 'string' && p.length >= 6 && /\S/.test(p);`. JS `\s` also covers tabs, newlines, NBSP and other Unicode spaces, the same set as the client's `String#trim()`. The password is never trimmed or changed before `hashPassword` (AC2). Use it in:
    - `POST /api/auth/register`: replace `!password || String(password).length < 6` with `!passwordOk(password)`.
    - `POST /api/auth/reset`: replace `String(password ?? '').length < 6` with `!passwordOk(password)`. The check already sits before the `tx`, so the token stays usable (AC1).
    - `POST /api/users` (already uses it after LMS-17) and `PUT /api/users/:id` (replace its inline check).
    - The messages are the exact server strings in LMS-17's design note, unchanged.
  - **Deliberate side effect (PO informed; ships only with LMS-19):** register and reset no longer coerce a non-string JSON password (`123456` as a number); they return 400. The UI always sends strings, and no baseline test sends a non-string (`grep -n "password: *[0-9]\|password: *true" test/*.js` returns nothing).
  - **Client (UX `docs/design/LMS-17-18-25-user-forms.md` §2):** replace LMS-17's `pwShort` with one helper `const pwProblem = (v) => v.length < 6 || !v.trim();` (the value is sent untrimmed). It is used by `#uf`, the register form (`authPwErr`) and the reset page (`pwErr`), always with the text `Use at least 6 characters.` and without calling the API (AC3).
  - **Tests:** a `describe('LMS-19')` in `test/user-validation.test.js`. For each of the four routes, send `"      "`, `"\t\t\t\t\t\t"`, `" \t \n  "` and `"\u00a0".repeat(6)` → 400 with that route's message and nothing saved (for reset, `/reset/check` is still 200 afterwards). `" abc def "` is accepted, login with it → 200, and login with `"abc def"` → 401 (AC2). AC3 e2e goes in `test/e2e/account-security.e2e.cjs`.

### LMS-21: Toasts stay visible and announced while a modal dialog is open
- **Type:** Bug · **Severity:** Minor · **Priority:** Could · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source UX review m8)
- **As a** learner or staff member who uses a screen reader **I want** a message that appears while a dialog is open to be seen and announced **so that** I never miss a "Copied" or error message.
- **Acceptance criteria**
  1. Given a modal dialog (for example the admin reset-link dialog) is open, When `toast('...')` is called, Then the toast text is visible above the dialog backdrop (`elementFromPoint` at the toast returns the toast, not the dialog) and sits inside the live region.
  2. Given the dialog closes (Escape, Close button or backdrop click), Then the toast region is back under `<body>` and later toasts still show and are announced. Given two dialogs are opened and closed in a row, Then there is still exactly one `#toasts` region.
  3. Given any page with no dialog open, Then toasts look and behave exactly as today. `npm run e2e` covers AC1 and AC2 at 375px in light and dark mode.
- **Notes / out of scope:** Source: `docs/design/sprint-2-ux-review.md` m8; the fix is described there (move `#toasts` into the dialog on `showModal()` and back on `close`). No current flow toasts while the dialog is open, so this is low impact. Out of scope: replacing the dialog.

### LMS-22: Show which video lessons have no length in the course builder
- **Type:** Story · **Priority:** Should · **Estimate:** 1 (confirmed by the tech lead, Sprint 3 planning 2026-12-22) · **Status:** Accepted (PO, 2026-12-22; see "Sprint 3 acceptance log, round 2"; condition: tech-lead final review T28)
- **As an** instructor **I want** to see at a glance which video lessons are missing a length **so that** I can fix them before learners find they cannot complete the course.
- **Acceptance criteria**
  1. Given a course with a video lesson whose `duration_sec` is 0 and one with `duration_sec = 270`, When staff open the course builder, Then the first shows a text badge `No length set` and the second shows `Video · 4:30` with no badge. Text and PDF lessons never show the badge.
  2. Given staff set the length and save, Then the badge is gone without a page reload.
  3. Given the badge, Then it is plain text (not colour alone), has sufficient contrast in light and dark mode, and does not cause sideways scroll at 375px. A learner never sees it in the builder (the builder is staff-only, unchanged).
  4. Given `npm run e2e`, Then AC1 to AC3 are covered with a lesson set to `duration_sec = 0` in the temp DB.
- **Notes / out of scope:** Because LMS-16 fails closed (a lesson with no length cannot be completed), this badge is how staff find the blockers. Out of scope: a report of all courses with missing lengths and back-filling lengths automatically.
- **Design notes (tech-lead):** estimate 1 confirmed. **Frontend only:** `public/app.js` (and `public/styles.css` if needed). No API or schema change.
  - **Data (confirmed):** the builder (`on('/admin/course/:id')`, `public/app.js` ~l.1057) already loads `GET /api/courses/:id`, whose `modules[].lessons[]` come from `courseItems` (`SELECT l.*`), so every lesson carries `type` and `duration_sec` for staff. The rule is `l.type === 'video' && !(l.duration_sec > 0)`. Treat `null` and legacy non-integers the same way as 0, matching the server's fail-closed check.
  - **Where:** the lesson row in the `${m.lessons.map(l => …)}` template (~l.1067).
    - Meta line: `Video · ${fmtDuration(d)}` for d > 0. Otherwise `Video` + `<span class="badge warn">No length set</span>`.
    - Affected rows get **Set length** (`aria-label="Set length for ${esc(l.title)}"`) in place of **Edit**. It calls the same `lessonForm(...)` and then `$('#lfDuration').focus()`.
    - The summary alert `#noLengthSummary` goes under the Curriculum row and appears only when the count is above 0.
    - Copy, contrast and 375px follow `docs/design/LMS-22-no-length-badge.md`.
  - **AC2:** `Save lesson` already calls `router()`, which re-fetches and re-renders, so there is no full reload.
  - **Tests:** e2e `test/e2e/no-length-badge.e2e.cjs` (new, QA). Set `duration_sec = 0` in the temp DB, check the badge, the summary, **Set length** focusing Duration, saving `4:30` → `Video · 4:30` with no badge and the summary gone, 375px light/dark, and that a text lesson never shows the badge.

### LMS-23: Plainer due-date error message
- **Type:** Story · **Priority:** Could · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source UX review m5)
- **As a** manager **I want** a due-date error that matches the date format I see **so that** I know how to fix it.
- **Acceptance criteria**
  1. Given `POST /api/enrollments` with an invalid `due_date`, Then it returns 400 `Enter a valid due date, or leave it empty.` (all LMS-11 AC1 values still rejected, nothing written).
  2. Given the Assign form, When the API returns that 400, Then the inline error, `aria-invalid`, `aria-describedby`, focus and kept selection behave as in LMS-11 AC7 with the new text.
  3. Given the existing LMS-11 tests and e2e, Then they are updated to the new message and stay green. The README error list names the new text.
- **Notes / out of scope:** Source: UX review m5 (accepted for Sprint 2). Changes a message, so the API contract changes: this is a stakeholder-visible wording change, flagged in the Sprint 3 plan.

### LMS-24: Turn the Add-user double-click check into an assertion
- **Type:** Tech debt · **Priority:** Could · **Estimate:** 1 (PO guess; the tech lead confirms it) · **Status:** Ready (Sprint 3 candidate; source BUG-2 follow-up)
- **As a** team **we want** the Add-user double-click e2e test to fail when two requests are sent **so that** the BUG-2 fix cannot regress unnoticed.
- **Acceptance criteria**
  1. Given `test/e2e/validation.e2e.cjs` "LMS-10 robustness: double-clicking Save on Add user ...", Then it asserts `sent.length === 1` (today it only writes a `t.diagnostic` line).
  2. Given a scratch copy where the `#ufSave` busy guard in `public/app.js` is removed, Then the test fails (red-path evidence recorded in the QA log), and with the real code it passes.
- **Notes / out of scope:** Test-only change, no product code. Owner: qa-engineer.

### LMS-25: Validate the role on user create and edit
- **Type:** Bug · **Severity:** Minor · **Priority:** Should · **Estimate:** **1** (the tech lead proposed 2 with the `manager_id` check; the PO **declined AC5** on 2026-12-22, so the estimate returns to 1 as the tech lead's note allows; he re-confirms, and the role select's inline error and readable labels from the UX spec stay in scope) · **Status:** Accepted (PO, 2026-12-22; condition: tech-lead final review T28; AC4 order applies to POST, PUT is password then role)
- **PO decision on proposed AC5 (`manager_id` check on create and edit): DECLINED, 2026-12-22.** Reason: it is not "role validation" (the stakeholder's wording), it adds a new 400 message and rules (unknown id, self, string ids, role of the manager) that need their own criteria and decisions, and Sprint 3 is over capacity. It is logged as **LMS-38** (Could, Ready later). Ignore the "proposed AC5" bullets and the `manager_id` steps in the tech-lead design block below; the validation order is required, email, password, role.
- **As an** admin **I want** an invalid role rejected with a clear message **so that** a typo or a crafted request never ends in a server error or a half-saved user.
- **Acceptance criteria**
  1. Given `POST /api/users` or `PUT /api/users/:id` by an admin with a `role` that is not `learner`, `instructor`, `manager` or `admin` (for example `"root"`, `"Admin"`, `5`, `null`, `[]`), Then it returns 400 `Role must be learner, instructor, manager or admin` and nothing is saved (for `PUT`, no other field in the body is saved either).
  2. Given a valid role, or `PUT` with `role` omitted, Then behaviour is unchanged. Given a non-admin, Then 403 is unchanged.
  3. Given `npm test` covers AC1 and AC2, and no existing test breaks.
  4. (Added 2026-12-22.) Given a `POST /api/users` or `PUT /api/users/:id` body with several errors at once, Then the first failing check in this order is the one returned: required fields, email (LMS-10), password (LMS-17, LMS-19), role. All checks run before any write, so a rejected request saves nothing.
- **Notes / out of scope:** Sprint 3 plan item 3 (stakeholder priority 1, runs after LMS-17). Source: tech-lead Sprint 2 review i5. Check the current response first (the DB `CHECK` probably gives a 500 today, as the lesson `type` did, T19 n3). Out of scope: changing roles of the last admin (a lock-out guard is a separate story if wanted).
- **Design notes (tech-lead):** estimate **1** re-confirmed (2026-12-22: the role allow-list only; the `manager_id` check was declined and moved to LMS-38). `server/server.js` (`POST /api/users`, `PUT /api/users/:id`), `public/app.js` (`#uf` role select). No schema change: the `users.role` `CHECK` stays as a backstop.
  - **Current behaviour (checked):** `POST` passes `b.role || 'learner'` and `PUT` passes `b.role ?? u.role` straight to SQL, so an invalid role hits the `CHECK` and returns 500. In `PUT` this happens inside the `tx`, so the change rolls back.
  - **Helper:** `const ROLES = ['learner', 'instructor', 'manager', 'admin']; const roleOk = (r) => typeof r === 'string' && ROLES.includes(r);`. It is case-sensitive (`"Admin"` → 400) and does no coercion.
    - `POST`: if `'role' in b` and `!roleOk(b.role)` → 400 `Role must be learner, instructor, manager or admin`. Omitted means `learner`. `""` and `null` now give 400 (before, `""` silently became learner). The UI select always sends a value.
    - `PUT`: if `'role' in b` and `!roleOk(b.role)` → the same 400. Omitted means unchanged (AC2).
  - **Validation order (AC4), all before `hashPassword` and before the `tx`/insert:**
    - `POST`: required, then email (`normEmail`), then password (LMS-17's check), then role, then 409 duplicate email.
    - `PUT` (no required fields, no email field today): password (the existing LMS-9 check), then role, then the existing `tx`. `manager_id` keeps today's handling (falsy → NULL; an unknown id still gives the FK 500, which is LMS-38). Because every check runs before the `tx`, nothing in the body is saved on a 400 (AC1, for `PUT`).
  - **UI (`docs/design/LMS-17-18-25-user-forms.md` §3):** readable option labels (`Learner`/`Manager`/`Instructor`/`Admin`, values unchanged), `#ufRoleErr`, and a server 400 starting `Role must` shown inline on the select with `aria-invalid` and focus. No client check. CSS `select[aria-invalid="true"]:focus-visible { outline-offset: 2px; }`.
  - **Tests:** a `describe('LMS-25')` in `test/user-validation.test.js`.
    - AC1: every listed value on both routes → 400. On `PUT` with `{ name: 'Changed', role: 'root' }`, the name in the DB is unchanged.
    - AC2: valid roles, `PUT` without a role, and 403 for instructor, manager and learner.
    - AC4: a table of combined bodies such as `{ email: 'bad', password: '1', role: 'x' }` → the email message, and `{ password: '1', role: 'x' }` with a valid email → the password message.
    - e2e: rewrite the role in the request body to `root` with `page.route` (UX §7), in `test/e2e/account-security.e2e.cjs`.

### LMS-6: Question bank and randomised quizzes
- **Type:** Story · **Priority:** Could · **Estimate:** 5 (confirmed by the tech lead, Sprint 3 planning 2026-12-22) · **Status:** Accepted (PO, 2026-12-22, round 3: the condition from round 2 is met, UX M2, M3 and m1 verified fixed in T25). BUG-6 is closed.
- **As an** instructor **I want** each attempt to draw N random questions from a larger pool **so that** retakes test understanding rather than memory.
- **Acceptance criteria**
  1. Given a quiz with 10 questions, When staff set "Questions per attempt" to 5 through `PUT /api/quizzes/:id` (`draw_count`), Then it returns 200 and `GET /api/quizzes/:id` for staff shows `draw_count: 5`. `draw_count` of 0 (the default for every existing quiz) means "use all questions", which is today's behaviour.
  2. Given `draw_count` below 0, not an integer, or above the number of questions the quiz has at that moment, When staff save it, Then it returns 400 `Questions per attempt must be between 1 and <number of questions>` (or 0 for all) and nothing is saved. Given a quiz later loses questions so that `draw_count` is above the pool size, Then an attempt draws all questions, with no error.
  3. Given a quiz with `draw_count = 5` and 10 questions, When a learner calls `POST /api/quizzes/:id/start`, Then the response contains exactly 5 distinct questions from the pool, in a random order when `shuffle = 1`, and the correct answers are never in the response (unchanged rule).
  4. Given an attempt that has started, Then the drawn question ids are stored with that attempt. When the learner submits, only those 5 questions are graded and `max_points` is the sum of the points of those 5. An answer for a question that was not drawn is ignored and never credited. Resubmitting a finished attempt is refused as today.
  5. Given a learner's second attempt on the same quiz, Then the draw is made again independently. A test with 20 attempts on a 10-question pool and `draw_count = 5` sees at least 2 different question sets (the draw is not fixed per learner).
  6. Given `draw_count = 0`, Then `POST /api/quizzes/:id/start` returns every question and grading is unchanged, and the existing quiz tests and the Sprint 1 quiz e2e journey stay green.
  7. Given a learner who has an unfinished attempt and reloads the page, Then the same drawn questions are returned (the attempt keeps its draw), and the attempt count and `max_attempts` rule are unchanged.
  8. Given the quiz editor, Then a labelled number field "Questions per attempt" (`getByLabel`) shows `All (n)` or the number, with a hint "Each attempt draws this many questions at random. Leave 0 to ask all <n>." A 400 is shown inline under the field (`aria-invalid`, `aria-describedby`, focus), following the LMS-10 pattern. It works at 375px in light and dark mode.
  9. Given the learner quiz start and result screens, Then the learner sees "Question 1 of 5" style counts for the drawn set, and the review after submit shows only the drawn questions.
  10. Given a non-staff user, Then `PUT /api/quizzes/:id` with `draw_count` returns 403 (unchanged). `npm test` covers AC1 to AC7 and `test/e2e/` covers AC8 and AC9.
- **Notes / out of scope:** Builds on the existing `quizzes` and `questions` tables: `quizzes.shuffle`, `max_attempts`, `pass_mark` and `quiz_attempts.answers` already exist. The "pool" is simply the quiz's own questions, so there is no separate bank entity. Schema (tech lead decides): idempotent `addColumn('quizzes', 'draw_count', ...)` and a column on `quiz_attempts` for the drawn question ids. Existing finished attempts have no stored draw and are graded as before (all questions). Out of scope: a shared bank across quizzes, tags or difficulty weighting, drawing per topic, and "no repeat of questions from the previous attempt".
- **Design notes (tech-lead):** estimate 5 confirmed (schema, draw module, three quiz routes changed, editor and learner UI, e2e). UX: `docs/design/LMS-6-question-bank.md`.
  - **Schema (`server/db.js`, idempotent; runs before the LMS-5 migrations):**
    ```js
    addColumn('quizzes', 'draw_count', 'draw_count INTEGER NOT NULL DEFAULT 0');   // 0 = all questions (today's behaviour)
    addColumn('quiz_attempts', 'question_ids', 'question_ids TEXT');               // JSON [id,…] in display order; NULL = all questions (legacy attempts, draw_count 0)
    ```
  - **New module `server/quiz-draw.js`.** It has pure functions, no routes and no `db` (unit-testable with an injected RNG):
    - `drawCountError(value, poolSize)` returns `null`, or the message `Questions per attempt must be between 1 and ${poolSize} (or 0 for all)`. The value is valid only if `Number.isInteger(value) && value >= 0 && value <= poolSize` (no coercion: `"5"`, `2.5`, `null` and `true` → error). For a quiz with no questions only `0` passes (A3).
    - `drawIds(orderedIds, drawCount, shuffle, randomInt = crypto.randomInt)`. If `k = Math.min(drawCount, n)`, it does a partial Fisher–Yates over a copy, which gives a uniform draw without replacement (A3). With `shuffle = 0`, the drawn ids are re-sorted into quiz order. With `shuffle = 1`, the Fisher–Yates order is kept.
    - `pickQuestions(rows, storedIds)` returns the rows in `storedIds` order and silently skips ids whose question was deleted after the draw.
  - **`PUT /api/quizzes/:id`** (staff; learners still get 403, AC10): add `'draw_count'` to `QUIZ_FIELDS`. If `'draw_count' in b`, call `drawCountError(b.draw_count, SELECT COUNT(*) FROM questions WHERE quiz_id = ?)` and return 400 before the `UPDATE` (AC2, nothing saved). The m1 SQL guard already allows the `QUIZ_FIELDS.map(...)` form. `POST /api/modules/:id/quizzes` ignores `draw_count` (a new quiz has no questions).
  - **`GET /api/quizzes/:id`**, new fields for every role (needed by the UX intro, resume and stats):
    - `draw_count` (also comes through `item`).
    - `questions_per_attempt`: `draw_count > 0 ? Math.min(draw_count, question_count) : question_count`.
    - `open_attempt`: `{ id, started_at, deadline }` or `null`. `started_at` is ISO 8601 UTC (`isoTime(open.started_at)`). `deadline` is the ISO string (as the start route computes it) or `null` with no time limit. The UX "Resume assessment", "you started on…" and "time left" come from these.
    - `question_count` stays the pool size. A learner still gets no `questions` array and never any `correct`.
  - **`POST /api/quizzes/:id/start`.** The handler stays synchronous after `accessItem` (no `await`), so two concurrent starts cannot create two open attempts.
    - Open attempt exists: return its stored draw (`pickQuestions(all, JSON.parse(question_ids))`), or today's all-questions behaviour when `question_ids IS NULL` (AC7, AC6).
    - New attempt with `draw_count > 0`: ids = `drawIds(pool ids ORDER BY position, id, draw_count, shuffle)`, inserted with the attempt: `INSERT INTO quiz_attempts (user_id, quiz_id, question_ids) VALUES (?,?,?)`.
    - New attempt with `draw_count = 0`: `question_ids` is NULL and the response is exactly today's (AC6). That includes today's per-call shuffle; the shuffle is not fixed by this story.
    - Response: unchanged fields plus `question_count` (the length of `questions`). Options only, never `correct` (AC3).
  - **`POST /api/attempts/:id/submit`:** grade `qs = question_ids ? pickQuestions(all, ids) : all`.
    - Answers for questions not drawn are dropped before `answers` is stored, and are never credited (AC4).
    - `max_points` is the sum over the drawn questions that still exist. If every drawn question was deleted, `max` is 0 → score 0 (existing guard).
    - `review` lists only the drawn questions, in draw order (AC9).
    - Resubmission still returns 400 (AC4).
    - **Also wrap the `UPDATE quiz_attempts` and `recomputeProgress` in one `tx()`**, as LMS-20 did for heartbeats. LMS-5b issues path certificates inside `recomputeProgress`, and those must share the transaction (5b AC1).
  - **Attempt rules unchanged:** `attempts_used` counts submitted attempts and `max_attempts` is checked before a new attempt is created (AC7).
  - **Tests:**
    - `test/quiz-draw.unit.test.js` (new). Use a seeded RNG: k distinct ids, all from the pool; `shuffle = 0` keeps quiz order; `k ≥ n` gives all ids. Uniformity: over 10 000 draws of 5 from 10 with a seeded LCG, each id's frequency is within ±5% of 0.5 (deterministic, so not flaky). `drawCountError` gets the full value table.
    - `test/quiz-draw.test.js` (new, API) covers AC1–AC7 and AC10. For AC5, set `max_attempts = 0` and `pass_mark = 100`, then submit empty answers so the learner never passes; 20 attempts must give ≥ 2 distinct sets (failure probability ≈ 252⁻¹⁹). For AC4, forge an answer for a question that was not drawn and check `points` and `max_points`. For AC7, call `start` twice → same ids and order, and `attempts_used` is unchanged.
    - The existing quiz tests in `test/api.test.js` (AC6) are not edited.
    - e2e `test/e2e/question-bank.e2e.cjs` (QA) covers AC8 and AC9.
  - **Risks:** (1) The old `sort(() => Math.random() - 0.5)` shuffle is biased. It stays for `draw_count = 0` because AC6 says "unchanged"; logged as Info for the backlog. (2) Questions added after an attempt started are not in that attempt (by design). (3) This is a `quiz_attempts` column, so no data migration is needed: legacy rows are NULL.

### LMS-5: Learning paths
- **Type:** Story · **Priority:** Could · **Estimate:** 8 in total, tracked as LMS-5a (5) + LMS-5b (3) · **Status:** Split on 2026-12-21 into LMS-5a and LMS-5b (it was at the 8-point Definition of Ready limit). No work is tracked on this item; it stays as the parent record.
- **As an** admin **I want** to group courses into an ordered learning path (e.g. "New hire onboarding") and assign it to people **so that** whole programmes are tracked as one.
- **Original acceptance criteria (superseded by LMS-5a and LMS-5b):**
  1. Given a path with 3 courses, When it is assigned, Then the user is enrolled in all 3, and the path progress is the average of the course progress.
  2. Given a path is complete, Then a path certificate is issued.
- **Notes / out of scope:** Sprint 3 candidate (stakeholder scope decision, 2026-12-01).

### LMS-5a: Learning paths: build a path, assign it and track its progress
- **Type:** Story · **Priority:** Could · **Estimate:** **8** (re-estimated from 5 by the tech lead, Sprint 3 planning 2026-12-22: 7 routes, the extraction of the shared enrolment helper, a re-entrant `tx`, 3 tables, and 3 screens with keyboard reordering, focus management, a team tab and an assign form; see ADR-0007) · **Status:** Accepted (PO, 2026-12-22; see "Sprint 3 acceptance log, round 3")
- **As an** admin / L&D **I want** to group published courses into an ordered learning path and assign the path to people **so that** a whole programme such as "New hire onboarding" is assigned and tracked as one.
- **As a** learner **I want** to see my path and how far through it I am **so that** I know what to take next.
- **Acceptance criteria**
  1. Given an admin or instructor, When they call `POST /api/paths` with `{ "title": "New hire onboarding", "course_ids": [3, 1, 2] }`, Then it returns 201 with the path and its courses in that order. A missing or blank title, an empty `course_ids`, a duplicate id, an unknown or unpublished course, or a non-integer id returns 400 with a specific message and nothing is saved. A learner or manager gets 403.
  2. Given a path, When staff call `PUT /api/paths/:id` with a new title or `course_ids`, Then the title and the order are updated, and learners already assigned keep their existing enrolments (removing a course from a path never deletes an enrolment). `DELETE /api/paths/:id` removes the path and its assignments but never enrolments. Unknown id returns 404.
  3. Given a path with 3 courses and `user_ids: [4, 5]`, When staff call `POST /api/paths/:id/assign` with an optional `due_date`, Then each user is enrolled in all 3 courses (reusing the `POST /api/enrollments` rules: a manager may only assign to their own team; the due date follows the LMS-11 validation, past dates allowed) in one transaction, and each user's assignment is recorded. A course the user is already enrolled in keeps its progress, and its due date is updated as `POST /api/enrollments` does today. A rejected request writes nothing for any user.
  4. Given an assigned path, When a learner calls `GET /api/paths`, Then they see only their own paths, each with `progress` (the average of the progress of its courses, rounded to a whole percent, 0 to 100) and its courses in order with their own progress. Given a manager, Then they see their direct reports' paths through `GET /api/paths/:id/assignments` (tightened 2026-12-22: it returns each assigned user with `progress` and per-course progress; a manager sees only direct reports, staff see everyone, a learner gets 403, an unknown path 404); staff see all paths.
  5. Given a path whose courses are 100%, 50% and 0%, Then `progress` is 50. Given one course in the path is later unpublished, Then it is left out of the average and the list, and the path stays assignable.
  6. Given the same user is assigned the same path twice, Then it is idempotent: no duplicate assignment, and no error.
  7. Given the Paths page (admin and instructor), Then staff can create, reorder (up and down buttons, not drag only), edit, delete and assign a path, with labelled fields, inline errors (`aria-invalid`, `aria-describedby`, focus) and no sideways scroll at 375px in light and dark mode. Given a learner, Then "My paths" lists each path with a progress bar and links to its courses.
  8. Given `npm test` covers AC1 to AC6 (including 403 for each non-staff role and the manager team rule) and `npm run e2e` covers AC7, and the existing suites stay green.
- **Notes / out of scope:** Builds on `enrollments` (`UNIQUE (user_id, course_id)`), `POST /api/enrollments` (the due-date and team rules must be reused, not copied) and the existing course progress. Schema (tech lead decides): tables `paths`, `path_courses` (position) and `path_assignments`, in idempotent migrations. Out of scope: prerequisites or locking order (courses can be taken in any order), self-enrolment in a path, a path due date that differs per course, notifications for paths (the course-level LMS-3 reminders already fire for each enrolment), and a path certificate (LMS-5b).
- **Design notes (tech-lead):** estimate **8**. Full design in **ADR-0007** (`docs/adr/0007-learning-paths.md`): schema §1, re-entrant `tx` §2, module boundaries §3, API and messages §4, assignment §5. UX: `docs/design/LMS-5-learning-paths.md`.
  - **Files:**
    - `server/db.js`: the `paths`, `path_courses`, `path_assignments` and `path_certificates` tables (all four created here, so 5b needs no second migration), and the re-entrant `tx`.
    - `server/paths.js` (new): routes and logic.
    - `server/server.js`: extract `assignment.{checkAssignees, parseDue, upsertEnrollment}` from `POST /api/enrollments` with behaviour unchanged, plus one `mountPaths({...})` call.
    - `public/app.js` and `public/styles.css`: UI.
  - **Decisions recorded in the ADR:**
    - **Description column: yes** (UX keeps its optional field; ≤ 2000 characters).
    - Progress is computed when read, over **published** courses only; a missing enrolment counts as 0.
    - Managers see every path in `GET /api/paths` (they need them to assign) and only their direct reports in `/assignments`.
    - Learners get **404** for a path they are not assigned (ids don't leak).
    - A course added to a path later is **not** auto-enrolled for existing assignees; re-assigning is idempotent and fills the gaps.
    - **A6 accepted by the PO (2026-12-22):** a path assigned **without** a `due_date` keeps every existing course due date, and new enrolments get none. **With** a `due_date`, that date is set on every path course enrolment. `POST /api/enrollments` (which overwrites with NULL) is unchanged. `test/paths.test.js` covers both cases.
  - **Fields the UX screens need** (all in ADR §4):
    - `GET /api/paths`: `progress`, `completed`, `course_count`, `team.{assigned, completed}` (manager Team tab), `certificate_code` (5b banner).
    - `GET /api/paths/:id`: `courses[].{progress, completed_at, due_date, enrolled, published}` (status badges, Overdue, Draft).
    - `/assignments`: the learners table.
  - **Tests:** `test/paths.test.js` (new) covers AC1–AC6, with 403 for every non-staff role on the builder routes and the manager team rule. **`test/enrollments.test.js` stays unedited and green** (proof that the extraction changed nothing). e2e `test/e2e/learning-paths.e2e.cjs` (QA) covers AC7.
  - **Risks:**
    - The extraction touches a baseline route (LMS-11 and BUG-3 rules): the tech-lead review diffs its behaviour against the enrollments tests.
    - Assignment fan-out is users × ≤ 50 courses in one synchronous `tx`.
    - Sequencing: `server.js` wiring comes after the LMS-6 quiz-route edits, and `db.js` after the LMS-6 columns.

### LMS-5b: Learning paths: path certificate
- **Type:** Story · **Priority:** Could · **Estimate:** 3 (confirmed by the tech lead, Sprint 3 planning 2026-12-22; the table is created by LMS-5a's migration) · **Status:** Accepted (PO, 2026-12-22; see "Sprint 3 acceptance log, round 3")
- **As a** learner **I want** a certificate when I complete a whole learning path **so that** I can show that I finished the programme.
- **Acceptance criteria**
  1. Given a learner assigned a path of 3 courses who has completed 2, When they complete the third (progress reaches 100%), Then exactly one path certificate is issued for that user and path, with a unique code and an issue date, in the same transaction as the course completion.
  2. Given a path certificate already exists, When any course is re-completed or the path is assigned again, Then no second certificate is created.
  3. Given a learner, When they call `GET /api/certificates`, Then their course certificates and path certificates are both listed, with a `kind` of `course` or `path` (existing fields unchanged), and they see only their own.
  4. Given `GET /api/certificates/verify/:code` (no auth), When the code belongs to a path certificate, Then it returns the learner name, the path title, the courses it covered and the issue date. An unknown code returns 404 as today. Course certificate verification is unchanged.
  5. Given a path with a course that is later unpublished or removed from the path after the learner finished the others, Then the certificate is issued when all courses that are still in the path and published are complete. A path with no remaining published courses never issues a certificate.
  6. Given the learner's certificates page and the public verify page, Then a path certificate shows the path title and the list of courses, and works at 375px in light and dark mode, with all output escaped through `esc()`.
  7. Given `npm test` and `npm run e2e` cover AC1 to AC6 and AC8, and the existing course certificate journey stays green.
  8. (Added 2026-12-22, assumption A7.) Given a learner who has already completed every published course of a path, When staff assign that path to them, Then the path certificate is issued in the assignment transaction, once. Given a learner with no assignment of the path, Then no path certificate is ever issued for them, even if they completed the same courses.
  9. (Added 2026-12-22.) Given a course certificate policy change in Sprint 4 (LMS-32), Then a path certificate follows whatever makes a course "complete"; this item adds no separate rule.
- **Notes / out of scope:** Depends on LMS-5a. Builds on `certificates` (`UNIQUE (user_id, course_id)`, so path certificates need their own table) and the existing certificate verify route. Out of scope: revoking a path certificate, PDF download, and certificate templates.
- **Design notes (tech-lead):** estimate 3 confirmed. Design in **ADR-0007** §1 (the `path_certificates` table with a title and course snapshot; code `P` + 12 upper-case hex characters, which cannot collide with course codes) and §6 (issuance triggers).
  - **Files:**
    - `server/paths.js`: `issuePathCertificates`, `onCourseChanged`, `listPathCertificates`, `verifyPathCertificate`.
    - `server/server.js`:
      - the hook at the end of `recomputeProgress` when `pct === 100`;
      - wrap `POST /api/lessons/:id/complete` in `tx`;
      - call `onCourseChanged` after `PUT`/`DELETE /api/courses/:id`;
      - merge the path rows into `GET /api/certificates` (course rows gain `kind: 'course'`) and into verify.
    - `public/app.js` and `public/styles.css`: the certificate list, the `#/certificate/:code` view and the path-page banner.
  - **Same transaction (AC1):** every caller that can complete a course runs `recomputeProgress` inside a `tx`:
    - heartbeat: already does;
    - quiz submit: wrapped by LMS-6;
    - lesson complete: wrapped here;
    - assignment: ADR §5.
    
    `tx` is re-entrant (ADR §2), so nesting is safe.
  - **Verify (AC4):** course codes return exactly today's response. Path codes return `{ kind: 'path', code, issued_at, name, path_title, courses: [{ id, title }] }` from the snapshot. Unknown codes → 404.
  - **UX copy fix:** codes are **not** case-sensitive (verify upper-cases its input), so the 404 copy must not say "Codes are case-sensitive". The frontend uses "Check the code and try again."
  - **Tests:** `test/path-certificates.test.js` (new) covers AC1–AC5 and AC8, including a scratch-copy mutation proving the certificate rolls back with the completion. The existing course certificate tests stay unedited. e2e `test/e2e/path-certificates.e2e.cjs` (QA) covers AC6.
  - **Risk:** the hook adds one query to every course completion. A bug in it would break completion itself, because it sits in the same `tx`. Mitigation: `issuePathCertificates` only does SELECTs plus an `INSERT OR IGNORE`, and is covered by the existing completion tests running green.

---
## Stakeholder decisions (2026-12-22, video/security) and the restructured Sprint 4
**Principle (stakeholder): security first, LMS functionality second, third-party integrations third.** The stakeholder **approves the non-Google security groundwork in principle** and **does not approve YouTube integration or any Google API implementation yet.** Three existing weaknesses come before any third-party video provider: (1) auth tokens in `localStorage`, (2) no server-side security headers, (3) video-only courses issuing certificates without an independent assessment. Sprint 3 continues as planned. Design and evidence: `docs/adr/0006-video-provider-architecture.md`, `docs/compliance/video-embedding-risk-register.md` (the tech lead's own numbering of its decisions D1 to D7 differs from the stakeholder's table below; **this table is the authority**), and the data-protection review request draft `docs/compliance/dpo-review-request.md` (tech lead, in progress).

| Id | Area | Stakeholder decision |
|---|---|---|
| D1 | Playlist import | Approve **bulk video-link import**. **Defer the YouTube Data API.** |
| D2 | Legal review | A **formal review by the designated data-protection owner** is required before any external embed goes live. |
| D3 | Consent | A **consent-controlled embed**; **no Google requests before consent.** |
| D4 | Certificates | Require a **passed assessment for courses containing third-party videos.** |
| D5 | Authentication | **Investigate** migration to HttpOnly, Secure and SameSite cookies. |
| D6 | Security headers | Approve implementation and security testing. |
| D7 | Go/no-go | **No Google-contacting code until all relevant approval gates are signed off.** |

**Constraints:** every change is proven by automated security tests plus documented acceptance criteria; changes stay independently reviewable; **security remediation is never mixed with video integration** (separate stories, ideally separate branches and PRs). The token-isolation spike (LMS-40) must finish before the final player architecture is chosen.

### Sprint 4 structure: two independent tracks (replaces the single "Blocked" list below)
The status lines of LMS-26 to LMS-33 in the older outline are **superseded by this section**. Estimates are rough until the tech lead confirms them.

**Track S, security (Approved in principle; no Google, no video code; own branch and PR)**
| Item | Pts | State |
|---|---|---|
| LMS-39 Security headers and CSP | 3 | Approved in principle (D6) |
| LMS-40 Spike: HttpOnly cookie authentication and token isolation | 2 | Approved in principle (D5, investigation only) |
| LMS-41 Cookie session migration (with CSRF protection) | 5 | **Conditional**: written and planned only if LMS-40 says go; the stakeholder decides |
| LMS-32 Certificate requires a passed assessment for third-party-video courses | 3 | Approved in principle (D4) |

**Track P, providers (Approved in principle, no Google contact; own branch and PR; no change to Track S code)**
| Item | Pts | State |
|---|---|---|
| LMS-26 Provider registry and adapter architecture (provider flag default OFF) | 5 | Approved in principle |
| LMS-28 Bulk video-link import with preview (reworked: no playlist, no API) | 5 | Approved in principle (D1) |
| LMS-29 Lesson creation and staff editing from the import | 3 | Approved in principle; merged into the same flow as LMS-28 if the tech lead prefers one story |
| LMS-42 Remove third-party hosts from the seed data | 2 | Approved in principle (follows D3/D7; no Google contact in the demo) |

**ON HOLD (nothing is built; each is blocked by named gates; gates are in the table below)**
| Item | Blocking gates |
|---|---|
| LMS-27 YouTube player and consent-controlled embed (privacy-enhanced domain, click-to-load facade, "open on YouTube" link) | G1, G2, G3, G4, G6, G7, G8, G9, G10 |
| LMS-30 Learner progress, resume and dashboard for provider lessons (needs the player) | the same as LMS-27 |
| LMS-31 Provider failure states (removed, region, embedding disabled, ads) (needs the player) | the same as LMS-27 |
| LMS-43 YouTube Data API key and playlist import | D1 reversal by the stakeholder, G5, G1, G4 (not planned) |
| LMS-44 Production release of third-party video | G1 to G9 signed off, then G10 |
| LMS-33 Compliance gate process | runs now as the gate table below; no code |
Total approved-in-principle work is about 28 points (Track S 8 + 5 conditional, Track P 15): more than one sprint. The tech lead and the PO split it at Sprint 4 planning; the order is **Track S first** (LMS-39, LMS-32, LMS-40), then Track P (LMS-26, LMS-42, LMS-28/29), then LMS-41 if approved.

**Gate status (from the risk register; the owner column is for the stakeholder to fill in)**
| Gate | Requirement (short) | Status | Owner |
|---|---|---|---|
| G1 | A human has read the five official sources and confirmed the "unverified" facts | NOT SIGNED OFF | |
| G2 | Legal/data-protection owner reviewed R01 to R05 and R25; consent mechanism and notice approved; DPIA and transfers decided | NOT SIGNED OFF | |
| G3 | Legal confirmed incentivised-viewing rule is not triggered; assessment requirement approved | NOT SIGNED OFF | |
| G4 | YouTube API Services Terms and Developer Policies read; embedding obligations in the UX spec | NOT SIGNED OFF | |
| G5 | Playlist-import decision recorded (D1: link import; Data API deferred) | NOT SIGNED OFF (decision made 2026-12-22, to be recorded in the register) | |
| G6 | Isolation approach chosen and spike proves it with the real player (LMS-40) | NOT SIGNED OFF | |
| G7 | CSP and header set agreed and run in report-only with no violations (LMS-39) | NOT SIGNED OFF | |
| G8 | Provider flag default OFF in code and docs; offline tests prove zero Google contact before consent | NOT SIGNED OFF | |
| G9 | Production privacy policy page and learner-facing consent switch exist | NOT SIGNED OFF | |
| G10 | Production enablement has a recorded sign-off of G1 to G9 and a separate release note | NOT SIGNED OFF | |

**Open items for the stakeholder (the PO has not answered these)**
1. **Designate the data-protection owner** (the person who performs the D2 review and signs G2/G3) and **the gate sign-off owner** for G1 to G10 (register decision on who signs, and when).
2. **Send the data-protection review request** (draft: `docs/compliance/dpo-review-request.md`, being written by the tech lead; the stakeholder's own summary text is the basis).
3. Confirm the Sprint 4 split order above, and, after LMS-40 reports, decide whether LMS-41 (cookie migration) is built.
4. Record in the risk register the old open question on ADR-0004 questions 1, 2 and 4, which the data-protection review covers.

### LMS-39: Security headers and a Content-Security-Policy on every response (Track S)
- **Type:** Story · **Priority:** Must · **Estimate:** 3 (rough) · **Status:** Ready after the tech lead's header list (ADR-0006 and the register R20). Approved in principle (D6). No video code.
- **As an** admin / L&D **I want** the standard browser protections on every response **so that** a script injection or a framing attack has less room, and a later embed can be allowed on purpose instead of by default.
- **Acceptance criteria**
  1. Given any response class (an HTML page, a JSON API success, a JSON error 4xx/5xx, `/uploads/` files, a 404, `GET /api/health`), When it is returned, Then it carries `X-Content-Type-Options: nosniff`, a `Referrer-Policy`, a framing control (`frame-ancestors 'none'` in the CSP, plus `X-Frame-Options: DENY`), and a `Content-Security-Policy`; the existing `Cache-Control: no-store` stays. An automated test requests one of each class and asserts the headers.
  2. Given the CSP, Then `script-src` is `'self'` only (no `'unsafe-inline'`, no `'unsafe-eval'`, no `*`), `object-src 'none'`, `base-uri 'self'`, and no directive names a third-party origin (no `youtube`, `google`, `vimeo` host). A test parses the header and fails on any `http(s)://` origin that is not `'self'`. Inline `<script>` and inline `on*=` handlers must therefore not exist in `public/`; a test fails if any appears.
  3. Given the app is used in the e2e suite, Then no CSP violation is reported on any page (a `securitypolicyviolation` listener asserts zero events in the existing journeys). The first release is gated by **report-only mode first (G7)** if the tech lead sets that; the final criteria apply once enforced.
  4. Given `Strict-Transport-Security`, Then it is sent only when the request arrived over HTTPS (`x-forwarded-proto: https` or `PUBLIC_URL` is https), never on plain HTTP; a test covers both.
  5. Given uploaded video files, Then they still play (Sprint 1 anti-skip journey green) and `media-src` allows `'self'` only.
  6. Given the existing 190+ tests and the e2e suites, Then they stay green with no weakened assertion.
- **Notes / out of scope:** Allowing a YouTube origin (`frame-src`) is **not** part of this item; it belongs to the on-hold LMS-27. Out of scope: moving the token to a cookie (LMS-40/41).

### LMS-40: Spike: HttpOnly cookie authentication and token isolation (Track S)
- **Type:** Spike · **Priority:** Must · **Estimate:** 2 (timebox) · **Status:** Ready. Approved in principle (D5, investigation only). Must report **before** the player architecture is finalised (G6).
- **As the** stakeholder **I want** to know whether the session token can move to an HttpOnly, Secure, SameSite cookie, and whether a third-party player can be isolated from the token **so that** I can decide LMS-41 and the player design on evidence.
- **Acceptance criteria**
  1. Given the timebox, Then the tech lead commits an ADR (`docs/adr/0008-...`, status Proposed) that states, with evidence: how the token is stored and sent today (`localStorage`, `Authorization` header), the cookie design (flags `HttpOnly`, `Secure`, `SameSite=Lax` or `Strict`, path, lifetime, logout), the CSRF design (a synchroniser or double-submit token, or an Origin check, for every state-changing route), how e2e and `curl` tests would work, and the effect on the Docker and reverse-proxy setup.
  2. Given the ADR, Then it answers whether a third-party iframe can read the token under the current and the cookie design (an experiment in the tech lead's scratchpad, with the commands and output quoted), and recommends **Go**, **Go with changes**, or **No-go** with the estimate for LMS-41.
  3. Given the spike, Then no production code changes (`server/`, `public/`, `package.json`).
- **Notes / out of scope:** The stakeholder decides LMS-41 from the ADR.

### LMS-41: Move the session token to an HttpOnly cookie, with CSRF protection (Track S; conditional on LMS-40)
- **Type:** Story · **Priority:** Must if approved · **Estimate:** 5 (rough) · **Status:** **Not Ready.** Written in full only after LMS-40 recommends Go and the stakeholder agrees. Criteria below are the minimum evidence required.
- **As a** learner **I want** my session kept out of reach of page scripts **so that** an injected script cannot steal my sign-in.
- **Acceptance criteria (minimum, refined after LMS-40)**
  1. Given a successful login, When the response is returned, Then it sets the session cookie with `HttpOnly`, `Secure` (when HTTPS), `SameSite` set, `Path=/`; and the token is **not** in the JSON body or in `localStorage`. An e2e test reads `document.cookie` and `localStorage` from the page and finds no token.
  2. Given a state-changing request (POST, PUT, DELETE) with the cookie but without the CSRF proof (or from a foreign `Origin`), Then it returns 403 and changes nothing, for every state-changing route (a test iterates the route table). A request with the proof works.
  3. Given logout, a password change (LMS-9) or a reset, Then the session is revoked server-side and the cookie is cleared; the lockout, reset and session tests from Sprint 1 and 2 stay green.
  4. Given existing clients using the `Authorization` header, Then the behaviour during the migration (accepted or refused) is the one set in LMS-40's ADR, and tested.

### LMS-32: Certificates require a passed assessment for courses with third-party video (Track S; reworked)
- **Type:** Story · **Priority:** Must · **Estimate:** 3 (rough) · **Status:** Ready after UX note and tech-lead design. **Stakeholder decision made (D4, 2026-12-22):** a passed assessment is required for courses containing third-party videos. **Supersedes the "policy not decided" text of LMS-32 below.** Existing courses and certificates are unchanged.
- **As an** admin / L&D **I want** a course with third-party video to need a passed assessment before it certifies **so that** a certificate never rests on viewing alone.
- **Acceptance criteria**
  1. Given a course that has at least one lesson whose provider is not `upload` (a third-party video), and the learner has completed every lesson but has no passed quiz attempt in that course, When progress is recomputed, Then no certificate is issued and no `completed_at` certificate row exists; the learner sees what is still required. Test: create the course through the API with a lesson of a non-upload provider (stub provider in test only).
  2. Given the same learner then passes a quiz of the course, Then exactly one certificate is issued, once; re-completing does not create a second.
  3. Given a course with only uploaded or text lessons (every existing course), Then behaviour is **unchanged**: a certificate is issued at 100% as today, and every existing certificate stays valid. The existing certificate tests pass without edit.
  4. Given a course with a third-party video lesson and **no quiz**, Then the editor shows a warning on save and the publish action is refused with 400 `Add an assessment: courses with third-party video need a passed quiz for a certificate`, with a labelled inline error (LMS-10 pattern); nothing is saved on refusal.
  5. Given a path (LMS-5b), Then its certificate follows the course rule with no separate change.
  6. Given `npm test` and an e2e journey, Then AC1 to AC5 are covered, with a stubbed non-upload provider and no network.
- **Notes / out of scope:** No Google code; the rule is derived from the lesson provider so it works before any provider exists (tested with the stub). The `courses` setting proposed earlier is replaced by this derived rule unless the tech lead needs a stored flag. Out of scope: revoking old certificates.

### LMS-26 (update 2026-12-22): Provider registry and adapter architecture (Track P)
- Approved in principle. Precise criteria, replacing the high-level ones above:
  1. Given a provider registry, When the server saves a lesson with `video_provider`, Then it uses that provider's URL parser; an unknown provider returns 400 `Unsupported video provider` and saves nothing. Existing lessons default to `upload`.
  2. Given the provider flag (`VIDEO_PROVIDERS_ENABLED`), Then it is **OFF by default** in code, docs and the Docker config; with it off, a third-party provider lesson cannot be created (400) and none is rendered. A test covers on and off (G8).
  3. Given the existing upload videos, Then `test/video-integrity.test.js` and the anti-skip e2e journey are green without edit.
  4. Given a test-only stub provider, Then adding it needs only a parser, an adapter and a registry entry, with no change to progress, enrolment or certificate code (the tech lead checks in review).
  5. Given the client adapter interface, Then it never receives the session token, and a test asserts the adapter module does not read `localStorage` or cookies.
  6. Given the whole item, Then it contains no Google or YouTube network code and no Google host in the source (a test greps `server/` and `public/` for `youtube`, `google` and `googleapis` hosts, allowing only this test file and docs).

### LMS-28 (update 2026-12-22): Bulk video-link import with preview (Track P; replaces playlist import)
- Approved in principle (D1). **No playlist URL, no Data API, no oEmbed, no thumbnails, no title fetching.**
- **As an** instructor **I want** to paste several video links at once, check them in a preview and save them as lessons **so that** I can build a course without adding each lesson by hand.
- **Acceptance criteria**
  1. Given staff paste up to 200 lines (one video link per line, with an optional title and a **staff-entered duration** in seconds or mm:ss on the same line, format fixed by the UX note), When they press Preview, Then the server (or the client) parses every line and returns, per line, the provider, the canonical id and whether it is valid; invalid lines show a specific per-line message; **nothing is saved** and **nothing is fetched from any other host**. Staff only; a learner or manager gets 403.
  2. Given the preview, Then each row has an editable title, description and duration; a row without a duration shows "No length set" (LMS-22) and Save is refused for it with the LMS-16 message `Video lessons need a duration (duration_sec > 0)`. The staff-entered duration is the one stored and used for completion.
  3. Given a confirmed preview, When staff save, Then the lessons are created in the pasted order in **one transaction**; if any row is invalid, nothing is saved (400, row number in the message). A duplicate link is flagged in the preview and allowed only when staff keep it.
  4. Given more than 200 lines, an empty paste, or a link for a provider that is not registered or whose flag is off (LMS-26), Then 400 with a specific message, nothing saved.
  5. **No Google egress (automated):** Given the import and preview routes and their UI, When the test suite runs the flows with a network guard (the server process and the browser both blocked from every host except localhost; e2e `page.route` aborts all external hosts and fails the test if any request is attempted), Then no outbound request is made and the test passes. A server-side test also asserts that the import code imports no HTTP client (`fetch`, `node:http(s)` request) by grepping the module.
  6. Given titles, descriptions and links, Then output goes through `esc()` and a stored link is canonicalised by the parser (never the raw string); an XSS payload in a title is shown as text.
  7. Given the page at 375px in light and dark mode with labelled fields and inline per-row errors (`aria-invalid`, `aria-describedby`).
- **Notes / out of scope:** The YouTube parser for canonical ids may ship with LMS-26 as pure string parsing (no network). Playing the lessons is **on hold** (LMS-27): until it is approved, a lesson of a third-party provider is created but not playable and the feature stays behind the OFF flag. Out of scope: playlist URLs, titles read from YouTube, thumbnails.

### LMS-42: Remove third-party hosts from the seed data
- **Type:** Tech debt · **Priority:** Must (for Track P) · **Estimate:** 2 (rough) · **Status:** Accepted (PO, 2026-12-22), brought forward from Sprint 4 Track P into Sprint 3 with the stakeholder's approval; conditions: README and runbook migration SQL for existing databases (devops), `docker` CI job on the sprint PR, tech-lead review T28. Approved in principle (follows D3 and D7).
- **As an** admin **I want** the demo data to load no video from an external host **so that** a demo deployment's browsers contact no Google server, in line with the no-Google-before-consent rule.
- **Context:** the demo seed lessons in `server/db.js` (line ~236, `const V = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/'`) point at a Google-hosted bucket, and the e2e suite intercepts that host.
- **Acceptance criteria**
  1. Given a fresh database seeded by `server/db.js`, Then no seeded lesson `video_url` (or any seeded field) contains `googleapis.com`, `youtube`, `google` or any other external `http(s)://` host; seeded videos are `/uploads/...` or another same-origin path. A test reads the seeded rows and fails on any external host.
  2. Given the self-hosted clips (small files committed to the repo, a few hundred KB at most each, with a licence note in `docs/` for any non-generated clip, or clips generated with `ffmpeg` from test patterns), Then each clip's real length is **at least** its seeded `duration_sec` (the completion rule needs 90% of that credited as watch time) and the seed is unchanged otherwise. A test compares the media length (from the file, using `ffprobe` available to the test or a stored constant checked in review) with `duration_sec` for every seeded video lesson.
  3. Given an existing database that already holds the old seed URLs, Then the migration is **not** forced: only fresh databases change, and the README says how to update an old demo. (Existing rows are never rewritten silently.)
  4. Given the e2e suite, Then the interception of the Google host is removed or replaced by a rule that **fails** the test if any external request is attempted; the Sprint 1 anti-skip journey and `video-integrity.e2e.cjs` stay green playing the self-hosted clips, with `LMS_DB` temp DB as before.
  5. Given the Docker image and the repository, Then the committed clips are included by `.dockerignore`/`Dockerfile` rules where `uploads/` or the seed path requires it, and the CI `docker` job still passes.
- **Notes / out of scope:** Needs a decision on where the clips live (the tech lead: the seed path and the Docker copy). Out of scope: changing durations of seeded lessons beyond matching the clips.

## Sprint 4 outline (older text, 2026-12-22 morning; **the section above replaces its status and priorities**; DESIGN FIRST, BUILD ONLY AFTER THE STAKEHOLDER'S COMPLIANCE APPROVAL)
**Proposed Sprint 4 goal (not approved, not planned):** Let staff turn a public YouTube playlist into a course of individual lessons that learners watch through a privacy-friendly embedded player, with the LMS still the only authority on progress, completion and certificates.

**Gate.** Every item LMS-26 to LMS-33 is **Blocked until compliance approval**. Before any of them is built, the tech lead's documents must exist and the stakeholder must review them: `docs/adr/0006-video-provider-architecture.md` (the design, written in parallel with this plan) and `docs/compliance/video-embedding-risk-register.md` (the outstanding GDPR, cookie, tracking, terms-of-service and security risks). The criteria below are **high-level**: the PO rewrites them as precise Given/When/Then after ADR-0006 and the stakeholder's answers to the open questions above. Estimates are rough PO guesses; the tech lead re-estimates after ADR-0006.

**Size warning.** The eight items total about 31 points against a capacity of 20. At Sprint 4 planning the team takes a first slice (suggested: LMS-33, LMS-26, LMS-27, LMS-28, LMS-29 = 20) and carries LMS-30, LMS-31, LMS-32 into Sprint 4b or later; analytics (LMS-34) moves back if needed. LMS-30 is stakeholder-visible value ("progress in the dashboard, resume"), so the tech lead may prefer to cut LMS-28 (playlist import, if it needs the YouTube API) to a manual "paste video links" slice instead.

**Requirements that apply to every Sprint 4 item (stakeholder, 2026-12-22):** the LMS stays the source of truth for enrolments, progress, assessments and certificates; the provider only delivers video; the staff-entered duration stays authoritative for completion (LMS-16 and LMS-20 rules stay: server-capped heartbeat, fail closed); public videos only; official embedded player in Privacy-Enhanced Mode where appropriate; never download, modify or rehost a video; never send the LMS token or credentials to a third party (the player must not run with the LMS bearer token in reach, ADR-0004 question 1); no embedded content loads before the consent rule is met; never bypass a video that disallows embedding; handle ads, removed and region-blocked videos; follow the YouTube developer policies, including the ban on incentivised viewing; no certificate merely because a video finished playing (LMS-32).

### LMS-26: Video-provider abstraction (server and client)
- **Type:** Story · **Priority:** Must (for Sprint 4) · **Estimate:** 5 (rough) · **Status:** New. **Blocked until compliance approval** (design in ADR-0006).
- **As an** admin / L&D **I want** video lessons to go through a provider interface **so that** YouTube is the first provider and others can be added later without redesigning the LMS.
- **Acceptance criteria (high level)**
  1. Given a lesson with a `video_provider` (existing uploads are provider `upload`), When it is saved or opened, Then the server picks the provider's URL parser and the client picks the provider's player adapter from a registry; an unknown provider is rejected with 400 and nothing is saved.
  2. Given the existing uploaded-video lessons, When the refactor ships, Then their behaviour is unchanged: the Sprint 1 anti-skip journey and `test/video-integrity.test.js` stay green with no edit.
  3. Given a provider adapter, Then it exposes only what the LMS needs (play state, current time, position restore, error) and never receives the LMS token; the server heartbeat contract (`watched_delta`, cap, 90% rule) is unchanged.
  4. Given a new provider is added in a test, Then it needs a parser, an adapter and a registry entry only (no change to progress, enrolment or certificate code).
- **Notes / out of scope:** Replaces the shared parts of LMS-4a/4b. Schema change (provider column) is an idempotent migration. Depends on: ADR-0006, compliance approval.

### LMS-27: YouTube provider with Privacy-Enhanced embed and consent gate
- **Type:** Story · **Priority:** Must (for Sprint 4) · **Estimate:** 5 (rough) · **Status:** New. **Blocked until compliance approval** (consent approach is open question 4).
- **As a** learner **I want** to choose to load a YouTube video **so that** nothing from YouTube loads on my device without my knowledge.
- **As an** admin / L&D **I want** only the official embed, in Privacy-Enhanced Mode, from a validated video id **so that** we stay within YouTube's terms and our privacy duties.
- **Acceptance criteria (high level)**
  1. Given a YouTube lesson, When the page opens, Then no request goes to a YouTube or Google host until the learner has met the consent rule chosen by the stakeholder; the placeholder explains what loads and links to the privacy notice.
  2. Given consent, Then the player is the official embed built from the parsed video id on `youtube-nocookie.com`, never from the stored raw URL, and playback does not autostart. The LMS never downloads, proxies or rehosts the video, and no LMS token or credential is reachable by the embedded content.
  3. Given a video whose owner disabled embedding, Then the lesson shows the failure message of LMS-31 and the LMS does not offer a workaround.
  4. Given the stubbed player in e2e, Then all of this runs offline (no request reaches a vendor from CI).
- **Notes / out of scope:** Reuses the URL rules of LMS-4a. Decision needed first: the consent mechanism (open question 4). Out of scope: Vimeo (LMS-36), live streams, Shorts, hiding the vendor controls.

### LMS-28: YouTube playlist import
- **Type:** Story · **Priority:** Must (for Sprint 4) · **Estimate:** 5 (rough; **approach pending the tech lead's options in ADR-0006** and open question 2) · **Status:** New. **Blocked until compliance approval** and the API-dependency decision.
- **As an** instructor **I want** to paste a public YouTube playlist URL when I create a course **so that** I do not add each video by hand.
- **Acceptance criteria (high level)**
  1. Given a valid public playlist URL, When staff submit it while creating a course, Then the server reads the playlist's video ids and titles (by the approach chosen in ADR-0006) and returns a preview list; nothing is saved until staff confirm.
  2. Given a private, empty, missing or malformed playlist, or one that the approach cannot read, Then staff see a specific error and nothing is saved.
  3. Given a playlist larger than the agreed limit, Then the import is refused or capped with a clear message (the limit is set in ADR-0006).
  4. Given the import, Then the LMS stores only ids, titles and staff-entered values: it never downloads or stores video files, and any API key stays server-side.
- **Notes / out of scope:** Staff-only (403 for others). If no API is allowed, this item may become "paste a list of video links". Out of scope: channels, re-syncing a playlist when YouTube changes it.

### LMS-29: Automatic lesson creation and staff editing
- **Type:** Story · **Priority:** Must (for Sprint 4) · **Estimate:** 3 (rough) · **Status:** New. **Blocked until compliance approval.** Depends on LMS-26 and LMS-28.
- **As an** instructor **I want** one lesson created for each imported video, which I can then edit **so that** the course is ready quickly and still correct.
- **Acceptance criteria (high level)**
  1. Given a confirmed import of N videos, When staff save, Then the course has N video lessons in playlist order, in one transaction, each with provider `youtube`, the title from the playlist and no duration unless staff entered one.
  2. Given the created lessons, When staff edit a title, description or duration, Then it saves under the existing rules (LMS-16: a video lesson needs a duration above 0 and up to 86400, entered by staff and authoritative). The provider's reported length may pre-fill the field but staff confirm it.
  3. Given a lesson still without a duration, Then it shows "No length set" (LMS-22) and the course cannot give a completion until staff fix it (fail closed, as today).
  4. Given the same video appears twice in a playlist, Then two lessons are created or the duplicate is flagged (decided in ADR-0006).
- **Notes / out of scope:** Course publishing rules are unchanged.

### LMS-30: Learner progress, resume and dashboard for provider lessons
- **Type:** Story · **Priority:** Must (for Sprint 4) · **Estimate:** 5 (rough) · **Status:** New. **Blocked until compliance approval.** Depends on LMS-26 and LMS-27.
- **As a** learner **I want** each video as its own lesson with my progress saved and resumed **so that** I can continue where I stopped and see how far through the course I am.
- **Acceptance criteria (high level)**
  1. Given a YouTube lesson, When the learner watches at normal speed past 90% of the staff duration, Then the lesson completes through the unchanged server-capped heartbeat; seeking to the end or playing faster than the cap does not complete it.
  2. Given a saved `last_position`, When the learner reopens the lesson, Then the player resumes there (after consent).
  3. Given the learner's dashboard and course page, Then lesson progress and overall course progress show for provider lessons exactly as for uploads, and the LMS (not the provider) is the only source of these numbers.
  4. Given the player cannot report time (blocked, removed, offline), Then no credit is given and the learner keeps their earlier progress.
- **Notes / out of scope:** No certificate logic here (LMS-32). Ads and unplayable states: LMS-31.

### LMS-31: Provider failure states: ads, removed, region-blocked, embedding disabled
- **Type:** Story · **Priority:** Must (for Sprint 4) · **Estimate:** 3 (rough) · **Status:** New. **Blocked until compliance approval.**
- **As a** learner **I want** a clear message when a video cannot be played **so that** I know whom to ask and I am not blocked without explanation.
- **As an** instructor **I want** to see which lessons are unplayable **so that** I can replace them.
- **Acceptance criteria (high level)**
  1. Given the player reports a removed, private, region-restricted or embedding-disabled video, Then the learner sees `This video can't be played. Ask your instructor to check the lesson.`, no credit is given and there are no uncaught page errors.
  2. Given an ad plays inside the official player, Then ad time earns no extra credit and does not break the heartbeat (credit still follows the server cap on real playback); the LMS neither blocks nor skips ads.
  3. Given a lesson that fails for a learner, Then the LMS never offers a bypass (no direct file, no alternative embed) and staff can replace the video by editing the lesson.
- **Notes / out of scope:** Accepted risk from ADR-0004 question 4 (vendor-side failures can stop completion until staff fix it) is **still open** for the stakeholder. Out of scope: automatic link checking.

### LMS-32: Certificates must not be awarded merely because a video finished (policy; stakeholder decision needed)
- **Type:** Story · **Priority:** Must (for Sprint 4; the stakeholder requirement) · **Estimate:** 3 (rough) · **Status:** New. **Blocked on a stakeholder decision**, then on compliance approval. **The PO has not decided the policy.**
- **As an** admin / L&D **I want** a certificate to show real learning, not just that a video played **so that** compliance records stay defensible (and viewing is never rewarded in a way that conflicts with the YouTube developer policies on incentivised viewing).
- **Stakeholder requirement (2026-12-22):** do not automatically award certificates simply because a video has finished playing.
- **Today's behaviour (facts from the code and LMS-16/LMS-20):** a course reaches 100% and `certificates` gets a row when every lesson is complete; a video lesson completes when 90% of the staff-set length is credited by the capped heartbeat; a course with only video lessons can therefore certify on viewing alone. Quizzes issue no certificate by themselves.
- **Proposal for the stakeholder (not decided):** add a course-level setting **"Certificate requires a passed assessment"** (`courses.certificate_requires_quiz`). When on, the certificate is issued only when all lessons are complete **and** at least one quiz of the course is passed (the course must contain a quiz to be publishable with the setting on). When off, behaviour is as today.
  - **Impact on existing courses:** default **off** for every existing course (no certificate or past completion changes, consistent with the no-revocation decision). Existing video-only courses keep certifying on viewing until staff switch the setting on. A course with the setting on and no quiz cannot issue a certificate, so the editor must warn staff. Open choices for the stakeholder: whether new courses and every playlist-imported course default to **on**, whether the default should be on organisation-wide with an opt-out, and whether already-earned certificates stay valid when a course is switched on (proposed: yes).
  - Path certificates (LMS-5b) follow the course rule automatically.
- **Acceptance criteria (draft, to be tightened after the decision)**
  1. Given a course with the setting on, a learner who completes every lesson but has no passed quiz, Then the course shows 100% lesson progress, no certificate is issued, and the learner sees what is still required.
  2. Given the same learner passes the quiz, Then exactly one certificate is issued once.
  3. Given a course with the setting off, Then behaviour is unchanged (existing tests stay green).
  4. Given staff switch the setting on for a course with no quiz, Then the editor shows a warning and saving is refused or warned (decided with the stakeholder).
- **Notes / out of scope:** Needs a UX note and a README/API update. Schema: one idempotent `addColumn`.

### LMS-33: Compliance approval gate and privacy documentation
- **Type:** Spike / Tech debt · **Priority:** Must (for Sprint 4) · **Estimate:** 2 (rough) · **Status:** New. Starts as soon as ADR-0006 and the risk register are delivered.
- **As the** stakeholder **I want** a recorded compliance review before any embedded third-party content ships **so that** the LMS does not create a legal, GDPR, copyright, privacy or security problem.
- **Acceptance criteria (high level)**
  1. Given `docs/adr/0006-video-provider-architecture.md` and `docs/compliance/video-embedding-risk-register.md`, Then each risk has an owner, a mitigation and a status, and the YouTube developer policies (including incentivised viewing), the embedded-player terms, the GDPR and cookie position and the privacy notice text are each reviewed and recorded.
  2. Given the stakeholder's review, Then the approval, its date and its conditions are written in the risk register and in this backlog (the four open questions answered), and **only then** do LMS-26 to LMS-32 change from Blocked to Ready.
  3. Given a risk that is not accepted, Then the affected item stays Blocked or is cut, and the reason is recorded.
- **Notes / out of scope:** No product code. Also covers ADR-0004 questions 1, 2 and 4, which remain unanswered.

## Sprint 5 outline (not planned; revisit after Sprint 4)
**Proposed Sprint 5 goal (not approved):** Give L&D and managers organisation-wide learning analytics and exportable reports, and prove the provider architecture by adding a second video provider.

### LMS-34: Advanced learning analytics
- **Type:** Story · **Priority:** Could · **Estimate:** 5 (rough) · **Status:** New (outline only)
- **As an** admin / L&D **I want** completion trends, overdue rates by team and course, quiz pass rates and time-to-complete **so that** I can see where training is working or failing.
- **Acceptance criteria (high level):** Given the existing enrolments, progress, attempts and certificates, When an admin or L&D user opens Analytics, Then the figures are computed server-side, scoped by role (a manager sees only their team), match the figures on the existing dashboard and course report for the same data, and work at 375px in light and dark mode.

### LMS-35: Reporting and CSV export
- **Type:** Story · **Priority:** Could · **Estimate:** 3 (rough) · **Status:** New (outline only)
- **As a** manager or admin **I want** to export a compliance report (who is assigned, due, overdue, complete) as CSV **so that** I can hand it to an auditor.
- **Acceptance criteria (high level):** Given a manager or admin, When they export, Then the file contains only users and courses they may see, cells that begin with `=`, `+`, `-` or `@` are neutralised against spreadsheet formula injection, and a learner gets 403.

### LMS-36: Additional video provider (Vimeo first)
- **Type:** Story · **Priority:** Could · **Estimate:** 3 (rough) · **Status:** New (outline only). Depends on LMS-26 and a fresh compliance review for the new vendor.
- **As an** instructor **I want** to use Vimeo links as lessons **so that** I can use the videos the company already hosts there.
- **Acceptance criteria (high level):** Given the provider registry of LMS-26, When a Vimeo adapter and parser are added, Then LMS-4b's criteria hold (privacy mode `dnt=1`, consent gate, server-capped progress, no change to progress or certificate code), and the vendor's risks are added to the risk register before the build.

### LMS-38: Validate `manager_id` on user create and edit
- **Type:** Bug · **Severity:** Minor · **Priority:** Could · **Estimate:** 1 (rough; tech lead's design for it is in the LMS-25 block) · **Status:** New (split off LMS-25 AC5 on 2026-12-22; not in Sprint 3)
- **As an** admin **I want** an invalid manager rejected when I create or edit a user **so that** nobody ends up reporting to a missing user or to themselves.
- **Acceptance criteria (draft):** Given `POST /api/users` or `PUT /api/users/:id` with a `manager_id` that is an unknown user id, the user's own id, or a non-integer such as `"5"`, Then it returns 400 with a specific message and nothing is saved; a valid id, `null` or an omitted field behaves as today. The tech lead's draft criteria and tests from the LMS-25 design block are the starting point; open choices (must the manager have role manager or admin?) are decided when the story is refined.

### LMS-45: Validate the user name on create and edit
- **Type:** Bug · **Severity:** Minor · **Priority:** Could · **Estimate:** 1 (rough) · **Status:** New (from QA ambiguity, 2026-12-22; not in Sprint 3)
- **As an** admin **I want** a blank or non-string name rejected **so that** no user appears with an empty or numeric name.
- **Acceptance criteria (draft):** Given `POST /api/auth/register`, `POST /api/users` or `PUT /api/users/:id` with a `name` that is not a string or is blank after trimming, Then it returns 400 with a specific message and nothing is saved; a valid name is stored as today. Message and trimming rule are set when refined.

### LMS-46: Cap the password length
- **Type:** Tech debt · **Priority:** Should · **Estimate:** 1 (rough) · **Status:** Ready (from QA ambiguity, 2026-12-22; first spare capacity or Sprint 4 Track S)
- **As an** admin **I want** an upper limit on password length **so that** a huge password cannot be used to waste server time or memory.
- **Acceptance criteria**
  1. Given `POST /api/auth/register`, `POST /api/users`, `PUT /api/users/:id` or `POST /api/auth/reset` with a password longer than 1024 UTF-16 code units, Then it returns 400 `Password must be at most 1024 characters`, nothing is saved, and (for reset) the token stays usable.
  2. Given a password of exactly 1024 code units, Then it is accepted and works to log in.
  3. Given the order of checks, Then the length cap follows the existing password checks (after the 6-character minimum and the whitespace rule).
  4. Given the UI forms, Then the same message appears inline (LMS-17 pattern); existing tests stay green.

### LMS-47: Staff-pasted external video and image URLs: block through the CSP or keep allowing (stakeholder decision D8)
- **Type:** Story (blocked on a decision) · **Priority:** Should · **Estimate:** 2 (rough) · **Status:** **Not Ready. Stakeholder decision D8 is pending and has not been taken.** Sprint 4 Track S, after LMS-39 (security headers and CSP).
- **Background:** staff can paste any `https:` URL as a lesson video, a lesson attachment or a course thumbnail (the server now validates the scheme, Q3). Every such URL makes the learner's browser contact that third-party host when the page loads (the same privacy concern as embedded video, without a consent step). The CSP in LMS-39 must say what is allowed.
- **Options for the stakeholder (the PO does not choose):**
  - **A. Block:** the CSP `img-src` and `media-src` allow `'self'` only; staff must upload files, and the server rejects external URLs for thumbnails, attachments and videos. Strongest privacy and security; existing courses with external URLs break and need a clean-up list.
  - **B. Keep allowing:** the CSP allows `https:` for `img-src` and `media-src`; no breakage; learners' browsers keep contacting arbitrary hosts, which weakens the "no third-party request without consent" posture and a data-protection review may object.
  - **C. Allow with an organisation allow-list** (an environment setting of permitted hosts, default empty): a middle path; needs a small config and an admin warning for hosts not on the list.
- **Acceptance criteria (draft, finalised after the decision)**
  1. Given the chosen option, When the CSP header is read on any HTML response, Then `img-src`, `media-src` and `frame-src` match it exactly (a test parses the header).
  2. Given option A or C, When staff save an external URL that the option forbids, Then the server returns 400 with a specific message and saves nothing; existing rows are not rewritten, and a report lists them (a count and course titles, staff only).
  3. Given a seeded or existing course with a forbidden URL, Then the learner page fails closed (an alt text or "Video unavailable"), shows no script error, and makes no request to that host (a network guard test).
- **Notes / out of scope:** Affects the on-hold YouTube work only through the CSP `frame-src`, which stays closed until LMS-27 is approved. Needs the data-protection owner's view (open item 1 of the video decisions).

### LMS-48: The router re-checks its render id after the first-load session check
- **Type:** Bug · **Severity:** Minor · **Priority:** Could · **Estimate:** 1 (rough) · **Status:** New (Sprint 4; tech-lead Minor from delta review, pre-existing; Not Ready is fine)
- **As a** learner **I want** a page that is replaced while the app is still checking my session not to write stale content **so that** I never see a wrong screen or a script error.
- **Acceptance criteria (draft):** Given first load or an expired session, When `router()` awaits `api('/api/me')` and the route changes (or the user logs out) before the response, Then the late result renders nothing for the old route, no page error occurs, and the current route's view is the one shown. An e2e test delays `/api/me` with `page.route` and navigates meanwhile; `assertNoPageErrors` passes. Owner: frontend-developer, `public/app.js`.

### LMS-49: Builder buttons show a message when a request fails
- **Type:** Bug · **Severity:** Minor · **Priority:** Should · **Estimate:** 1 (rough) · **Status:** New (Sprint 4; Not Ready is fine)
- **As an** instructor **I want** a visible message when delete course, delete module, delete lesson, add module or enrol fails **so that** I know the action did not happen and the page does not hit an unhandled rejection.
- **Acceptance criteria (draft):** Given each of those builder actions, When the request fails (a forced 500 or a network error through `page.route`), Then a toast shows the server's message (or a generic one), the view is unchanged, the button is usable again, and the page has no uncaught error or unhandled rejection. One e2e test per action. Owner: frontend-developer, `public/app.js` (one writer at a time).

### LMS-37: Shared question bank across quizzes
- **Type:** Story · **Priority:** Could · **Estimate:** 5 (rough) · **Status:** New (outline only; split off LMS-6 under assumption A1)
- **As an** instructor **I want** a bank of questions shared by several quizzes **so that** I write each question once.
- **Acceptance criteria (high level):** Given a bank with tagged questions, When staff build a quiz from the bank (all, or N drawn per attempt), Then LMS-6's draw rules apply, editing a bank question follows an agreed versioning rule for past attempts, and correct answers never reach learners. Needs a design note before it is Ready.

## Epic: Microsoft Entra ID single sign-on (added 2026-12-23, Sprint 3 branch)

**Stakeholder decisions (made, not to be reopened):** provider is Microsoft Entra ID (a developer tenant); OpenID Connect authorization-code flow with PKCE; SSO is an **additional** login method and password login stays; **existing users only** (an admin must have created the account first; SSO never creates one); zero runtime dependencies (`node:crypto` and global `fetch`, no OIDC library; an ADR is required); this is not Google, so the Google/YouTube hold does not apply.

**Rank and order:** LMS-50 (server flow, Must, rank 1) then LMS-51 (login UI and admin visibility, Must, rank 2) then LMS-52 (docs, runbook and Entra checklist, Should, rank 3; can be written in parallel once the ADR names the env vars). LMS-51 depends on LMS-50. All three are **Draft**: the tech lead adds the design, the ADR and the estimate, and the UX designer adds the spec for LMS-51, before any is Ready. Estimates below are the PO's rough guess only; the team sets the real ones. If the tech lead sizes LMS-50 above 8 points, split it at "token validation and JWKS" (AC 6 to 10) versus "flow, linking and session" (the rest).

**Shared definitions (used by the criteria below)**
- **SSO configured** means all of `LMS_SSO_TENANT_ID`, `LMS_SSO_CLIENT_ID`, `LMS_SSO_CLIENT_SECRET` and a redirect URI (`LMS_SSO_REDIRECT_URI`, or derived from `PUBLIC_URL`) are set and non-empty. Anything less means SSO is **off**. Names are provisional until the ADR.
- **Fake provider** is a local OIDC server in `test/` (for example `test/helpers/fake-oidc.js`): it generates an RSA key pair at start-up, serves discovery, `/authorize`, `/token` and a JWKS endpoint on a random localhost port, and can be told to issue tokens with a wrong `iss`, `aud`, `tid`, `nonce`, an expired `exp`, a future `nbf`, a different `kid`, a tampered signature, or an unverified email. No test contacts Microsoft or any external host.
- **Link** means the pair (`tid`, `oid`) stored on the user row.

### LMS-50: Sign in with Microsoft Entra ID: server OIDC flow and account linking
- **Type:** Story · **Priority:** Must (rank 1) · **Estimate:** rough 8, team to set · **Status:** Draft (needs tech-lead design, ADR and estimate; not Ready)
- **As a** learner, manager, instructor or admin whose account already exists **I want** to sign in with my Microsoft work account **so that** I do not need a separate LMS password and my organisation's identity controls apply.
- **Depends on:** nothing for the server work. The session must be created by the **existing** mechanism (`sessions` table, 7-day expiry, same token format). ADR-0008 (HttpOnly cookie) is Proposed and not built; the design must work with today's Bearer/`localStorage` session and must not block LMS-41 (see AC 21).
- **Acceptance criteria**

  *Off by default and configuration*
  1. Given SSO is not configured, When `GET /api/auth/sso/config` is called, Then it returns 200 `{ "enabled": false }` with no tenant, client or URL detail; and `GET /api/auth/sso/start` and `GET /api/auth/sso/callback` return 404 and make no outbound request. A test starts the server with none of the `LMS_SSO_*` variables set and also with only some set (each one missing in turn), and asserts SSO stays off.
  2. Given SSO is configured, When `GET /api/auth/sso/config` is called (no authentication), Then it returns `{ "enabled": true }` and nothing else (no tenant id, client id, secret or endpoint).
  3. Given the client secret, Then it is read only from the environment, is never written to the database, a response, a redirect URL or a log line, and the start-up log states only whether SSO is enabled. A test captures the server's stdout and stderr across a full flow and asserts neither the secret nor any token or authorization code appears.
  4. Given the baseline, Then every existing test and e2e journey, the demo accounts and password login behave exactly as before whether SSO is on or off, with no assertion weakened.

  *Start of the flow (state, nonce, PKCE, no open redirect)*
  5. Given SSO is configured, When the browser calls `GET /api/auth/sso/start`, Then the server returns a 302 to the tenant's authorize endpoint (`https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize`, or the fake provider's in tests) with `response_type=code`, `response_mode=query`, `scope=openid profile email`, the configured `client_id` and `redirect_uri`, a fresh random `state`, a fresh random `nonce`, `code_challenge` and `code_challenge_method=S256`. State, nonce and the PKCE verifier are each at least 32 random bytes from `node:crypto`, differ on every call, and the verifier never appears in the URL. The server keeps them server-side, bound to that one attempt, expiring after at most 10 minutes. A test parses the redirect and checks each parameter and that the S256 challenge equals the hash of the stored verifier.
  6. Given `start` is called with a `returnTo` (or similar) parameter, When it is not a same-origin relative path starting with a single `/` (for example `https://evil.example`, `//evil.example`, `/\evil.example`, `javascript:`), Then it is ignored and the user lands on the default page after sign-in; a valid relative path is honoured. The redirect URI sent to Microsoft is only the configured one, never taken from the request, `Host` or `X-Forwarded-*` headers. A test covers each hostile value.

  *Callback: protocol checks*
  7. Given a callback with a `state` that is missing, unknown, already used, expired (after 10 minutes), or issued to a different browser (the binding cookie or equivalent differs), When it is received, Then the server returns a refusal (302 to the login page with a generic `sso_error` code, or 400), calls the token endpoint zero times, creates no session, and consumes nothing for a different attempt. The state is single-use: a second callback with a valid state that was already used is refused (replayed code).
  8. Given a callback with an `error` parameter from the provider (for example the user cancelled, or `access_denied`), Then the user lands on the login page with a clear message, no session is created, and the provider's `error_description` is never rendered as HTML (it is not echoed at all, or it goes through `esc()` on the client).
  9. Given a valid state and a code, When the server exchanges the code at the token endpoint, Then it sends the `code_verifier`, `client_id`, `client_secret`, `redirect_uri` and `grant_type=authorization_code` in a POST body (never in a URL), with a timeout of at most 10 seconds. If the token endpoint is unreachable, times out or returns an error (for example a replayed or invalid code), Then the user gets a generic "Sign-in with Microsoft failed, try again or use your password" refusal, no session is created, and the failure is logged without the code, tokens or secret.

  *id_token validation (all on the server, no library)*
  10. Given the `id_token`, Then the server accepts it only if all of these hold, and each failing case is a separate test using the fake provider, each ending in refusal with no session and no user change:
      - the signature verifies with `node:crypto` against a key in the tenant's JWKS, selected by the token's `kid`, and the header `alg` is exactly `RS256` (`none`, `HS256`, any other algorithm, a missing `kid`, or a `kid` not in the JWKS after one refresh are refused; an HS256 token signed with the public key as secret is refused); a token with a tampered payload or signature is refused;
      - `iss` equals exactly `https://login.microsoftonline.com/<configured tenant id>/v2.0` (the fake provider's equivalent in tests);
      - `aud` equals exactly the configured client id;
      - `tid` equals exactly the configured tenant id (this is the single-tenant allow-list; a token from another tenant is refused even if everything else is valid, including the `common`, `organizations` and `consumers` cases);
      - `exp` is in the future and `nbf` (when present) is not in the future, with a clock skew of at most 60 seconds, and `iat` is not unreasonably far in the future;
      - `nonce` equals the one stored for this attempt;
      - the `oid` claim is present and is a non-empty string.
  11. Given the JWKS, Then the server fetches it from the tenant's discovered `jwks_uri` (over https; the discovery document's `issuer` must match the configured tenant), caches it in memory (at most 24 hours), and when a token carries an unknown `kid` it refetches **once** (rotation) subject to a minimum interval of 5 minutes between refetches, so a flood of bad `kid` values cannot cause a flood of outbound requests. If the JWKS cannot be fetched and no cached key matches, the sign-in is refused (fail closed). Tests: key rotation (new `kid` appears and works), an unknown `kid` causes at most one refetch within the interval, and a JWKS outage fails closed while a cached valid key still works.

  *Account matching and linking (no auto-create, no takeover)*
  12. Given a valid token for an identity that is already linked (`tid` and `oid` match a user row), When the callback completes, Then that user signs in, whatever the email claim now says. Changing the user's email or `preferred_username` at the provider does not change which account is reached, and a token whose `oid` matches user A but whose email matches user B signs in as A.
  13. Given a valid token whose `oid` is not linked yet, When the server matches the first sign-in, Then it matches **only** on an email-type claim (`email`, else `preferred_username` when it is in email form) compared case-insensitively with exactly one active user's `email`, **and** only when the email is treated as verified. Because Entra's `email` claim is not guaranteed to be verified or immutable, the design must define "verified" (the tech lead decides in the ADR, for example the `xms_edov` optional claim, or a rule that the tenant is single-tenant and the claim comes from the directory); a token that fails that rule gets the "unverified email" refusal of AC 16. On a match the server stores `tid` and `oid` on that user in one transaction, and from then on only the link counts (AC 12). A test covers: first sign-in links; second sign-in with a changed email still reaches the same user; a different `oid` presenting the same email **after** the account is linked is refused (no takeover by a second identity); two users that would match the same claim are refused (ambiguous).
  14. Given a valid token whose identity matches no existing user, Then the server returns the refusal "No Learning Hub account exists for this Microsoft account. Ask your administrator to create one." (or equal clear wording), creates **no** user, no session and no link, and the response does not reveal whether some other email exists. A test asserts the `users` row count is unchanged.
  15. Given a user that is deactivated (inactive) by an admin, When they complete a valid SSO sign-in (linked or first match), Then they are refused with the same message class as for password login of an inactive account (the existing behaviour), no session is created, and the link is not stored.
  16. Given a valid token whose email claim is missing, or is not treated as verified under AC 13, and whose `oid` is not linked, Then the sign-in is refused with "Your Microsoft account's email could not be verified. Ask your administrator.", no link is stored and no session is created.
  17. Given the account lockout from LMS-7, When a user whose account is currently locked (`locked_until` in the future) completes a valid SSO sign-in, Then SSO is refused with the same 423-class "Account locked" message, no session is created (an admin unlock or the 15-minute expiry is required), and the lock is not extended. A **successful** SSO sign-in does not reset the failed-login counter, and an SSO failure (any refusal above) neither increments the counter nor locks the account (so an attacker cannot lock someone out through SSO attempts). Tests cover each of these.

  *Session*
  18. Given a successful sign-in, Then the server creates the session with the **same function** that password login uses (same table, expiry, 32-byte token), so existing authorisation, role checks, manager scoping, logout and the LMS-9 session revocation all apply unchanged. A test signs in by SSO and then calls an endpoint that requires each role, and also checks that an admin password change or reset (LMS-9) revokes the SSO-created session.
  19. Given the session token must reach the single-page app, Then it is **never** placed in a URL, the query string, the fragment, a log or a Referer-leaking location. The callback instead stores a short-lived (at most 60 seconds), single-use, random handoff code server-side and redirects to a fixed page (for example `/#/sso`) carrying only that code (or sets it in a short-lived cookie); the app exchanges it with `POST /api/auth/sso/session` for the normal `{ token, user }` response, after which the code is dead. A test shows: the redirect URL contains no session token; a second exchange of the same code fails; an expired code fails; the exchanged token works as a Bearer token. (The tech lead may substitute an equally safe design, but "token in the URL" is not acceptable.)
  20. Given a callback response, Then it sends `Cache-Control: no-store` and `Referrer-Policy: no-referrer`, and any cookie used to bind the attempt is `HttpOnly`, `Secure` when HTTPS, `SameSite=Lax` (not `Strict`, because Entra reaches the callback by a cross-site redirect, which `Strict` would drop), path-limited to the SSO endpoints, and cleared when the attempt ends.
  21. Given ADR-0008, Then the design note states how the sign-in hands the session to the page today (Bearer plus `localStorage`) and how it will hand it over once the HttpOnly cookie work (LMS-41) exists, so that LMS-41 does not have to redo SSO. SSO must not add a second place where the token is stored.

  *Logout*
  22. Given a user who signed in by SSO, When they log out, Then the LMS session is deleted exactly as for password login. This story does **not** sign the user out of Microsoft (no single logout, no `end_session_endpoint` redirect): the stakeholder sees Microsoft's session remain, and the next "Sign in with Microsoft" may complete without a prompt. The design note and the login page (LMS-51) state this. A test asserts logout deletes the session and that no request is made to the provider on logout.

  *Audit and abuse*
  23. Given any SSO outcome (success, each refusal), Then the server writes a log line with the outcome code, the user id when known, and a timestamp, and never the email claim in a refusal for an unknown user beyond what existing login logging does, tokens, codes or the secret. `start` and `callback` are rate-limited per IP (the tech lead sets the number, for example 30 per minute) and exceeding it returns 429 without calling Microsoft.

  *Tests and engineering rules*
  24. Given the engineering rules, Then: new columns for the link (`sso_tid`, `sso_oid`, with a unique index on the pair) and the in-flight attempt store come from idempotent migrations in `server/db.js` (running them twice is a no-op, and an existing database keeps all data); every SQL statement uses bound parameters; no new runtime dependency (`package.json` dependencies stay empty); an ADR (`docs/adr/0010-...` or the next free number) records the OIDC design, the verified-email rule, the handoff design and the logout decision; and all tests use the fake provider in `test/` with a random localhost port and make no external request (a guard that fails the test run if the process opens a connection to any non-loopback host during the SSO tests).
- **Notes / out of scope:** Auto-creating users, group or role mapping from Entra claims, syncing names or photos, SCIM provisioning, multi-tenant or personal Microsoft accounts, refresh tokens, calling Microsoft Graph, single logout, unlinking by the user (admins do it in LMS-51), and any admin UI (LMS-51). The first-time link depends on an admin having created the user with the same email as the Microsoft account; stating that is in LMS-52. Time-boxed risk: Entra's `email` claim semantics (verified or not) must be settled in the ADR before the story is Ready.

- **Tech-lead design and estimate (2026-12-23, ADR-0010; PO criteria and status above are unchanged):**
  - **Design:** `docs/adr/0010-entra-id-sso-oidc.md`. New `server/sso.js` mounted from `server.js` like `mountPaths`; `createSession` injected; tables `sso_attempts` and `sso_handoffs` and columns `users.sso_tid`, `sso_oid`, `sso_linked_at` with a partial unique index, all idempotent in `server/db.js`; `publicUser()` also strips the `sso_*` columns. Session is created only at `POST /api/auth/sso/session` (handoff code in a URL fragment, 60 s, single use, bound to the browser by the `SameSite=Lax` `lms_sso` cookie).
  - **Points where the design differs from the PO text (PO to confirm and amend the criteria):** AC 13 and 16: the `preferred_username` fallback is dropped; first link needs `email` plus `xms_edov === true` (explicit dev-only flag `LMS_SSO_ALLOW_UNVERIFIED_EMAIL=1`). AC 6: `returnTo` is limited to `/` or a hash route `/#/...`. AC 1: redirect URI is explicit only (no derivation from `PUBLIC_URL`); the "each variable missing" case is a unit test of `loadConfig`. AC 17: on the browser flow "423-class" is the redirect code `sso_error=locked`; the exchange returns 423 JSON if the lock appears in the 60 s window. AC 23: 30 requests per minute per address.
  - **Estimate: 13 points, over the limit, so it is split (see below).** Reason: a hand-written JWT and JWKS validator, the attempt and handoff stores, the matching rules and about 45 test cases plus the fake provider are one 13-point body of work.
  - **LMS-50a: protocol and token validation (8 points).** Covers AC 1 to 11, 20 and the config, attempt-table, JWKS and fake-provider parts of AC 3, 4 and 24. Ends with a validated claims object handed to a hook; the callback answers `sso_error=failed` for a valid token until 50b exists, so it must not be released alone. Tasks: backend-developer 5 (`server/sso.js` config, start, callback, token exchange, `verifyIdToken`, JWKS cache; `server/server.js` one mount line; `server/db.js` `sso_attempts`), qa-engineer 3 (`test/helpers/fake-oidc.js`, `test/sso-protocol.test.js`, `test/sso-config.test.js`, no-external-host guard). Backend writes `server/` only; QA writes `test/` only.
  - **LMS-50b: matching, session, handoff, abuse controls (5 points).** Covers AC 12 to 19, 21 to 23 and the rest of AC 3, 4, 24. Depends on 50a. Tasks: backend-developer 3 (`server/sso.js` matching and linking, lock and active rules, `sso_handoffs`, `POST /session`, rate limiter, audit log; `server/db.js` `sso_*` columns, index and handoff table; `server/server.js` `publicUser()` strip), qa-engineer 2 (`test/sso-linking.test.js`, `test/sso-session.test.js`, log-spy and no-oid-in-responses tests, migration-twice test). A dev-time check by the tech lead (code review) of `server/sso.js` is in the review column, not in these points.
  - **Risks:** own JWT code (mitigated by one hostile-token test per check); developer-tenant users may lack `email` or `xms_edov`; Node `fetch` and corporate proxies.

### LMS-51: Login page "Sign in with Microsoft" button and admin visibility of linked accounts
- **Type:** Story · **Priority:** Must (rank 2) · **Estimate:** rough 5, team to set · **Status:** Draft (needs UX spec, tech-lead design and estimate; not Ready)
- **As a** learner **I want** a clear "Sign in with Microsoft" option on the login page, next to my password form **so that** I can use my work account when my organisation has set it up; **and as an** admin / L&D **I want** to see which users are linked to Microsoft and to unlink one **so that** I can fix a wrong link or help a user who changed accounts.
- **Depends on:** LMS-50 (the endpoints, the `sso_*` columns and the error codes).
- **Acceptance criteria**
  1. Given `GET /api/auth/sso/config` returns `enabled: false` (or the request fails), When the login page loads, Then no SSO button, divider or text appears, the page looks and behaves exactly as before, and the existing e2e login journeys pass without edit.
  2. Given `enabled: true`, When the login page loads, Then a button labelled "Sign in with Microsoft" appears below or beside the password form with a visible "or" separator; the password form stays fully usable (fields, demo-account hints, submit); the button is reachable by keyboard, has a visible focus ring and an accessible name, works at 375px in light and dark mode, and does not move the existing form fields (UX spec decides layout). The button is a link or a navigation to `/api/auth/sso/start`, not a script that builds a Microsoft URL, so the page needs no new script origin and no CSP change.
  3. Given the user clicks the button, When the flow completes against the fake provider, Then the user lands signed in on the same page a password login would reach (or on the valid same-origin `returnTo` of LMS-50 AC 6), the nav shows their name, and no token appears in the address bar, history entry or page text. An e2e test runs the whole journey against the local fake provider.
  4. Given the callback redirects back to the login page with an `sso_error` code, When the page renders, Then it shows a plain-language message in an element with `role="alert"` for each of these codes: account not found, account inactive, account locked, email not verified, wrong organisation (tenant), sign-in cancelled, sign-in expired or already used, and a generic failure. Unknown codes show the generic message. The message text comes from a fixed client-side map keyed by the code, never from the URL value, and any dynamic text goes through `esc()`. An e2e test loads the login page with a hostile code such as `<img src=x onerror=alert(1)>` and asserts nothing executes and the generic message shows. After showing the message, the code is removed from the address bar.
  5. Given a user who is signed in by SSO, When they open their own profile or account area, Then the page says which method they used and that logging out of the LMS does not sign them out of Microsoft (LMS-50 AC 22). Wording is set by the UX designer.
  6. Given the admin Users page, When SSO is enabled, Then each row shows a "Microsoft" badge when the user is linked (with an accessible text alternative, not colour only), and the user list API returns a boolean `sso_linked` per user and **never** the `oid`, `tid` or any claim. When SSO is disabled, no badge column shows, but a still-stored link is kept in the database.
  7. Given an admin, When they choose "Unlink Microsoft account" on a linked user and confirm in a dialog, Then `DELETE /api/users/:id/sso` (admin only; the exact route is the tech lead's choice) removes the link and **deletes that user's sessions**, the badge disappears, and the user's next SSO sign-in is treated as a first match by email under LMS-50 AC 13. The password is untouched. A non-admin (learner, instructor, manager) gets 403, an unknown user gets 404, and an unlinked user gets 404 or a clear 400; each is tested. The action is logged.
  8. Given an admin edits a user's email in the existing user edit form (LMS-10 rules), Then an existing link is **not** affected (the link is by `oid`), and the edit form notes this next to the field when the user is linked.
  9. Given the new UI, Then every dynamic string goes through `esc()`, the dialog traps focus and returns it on close, the toasts are announced (LMS-21 pattern), and the Playwright suite includes: SSO off (no button), SSO on (button visible, journey works), error codes (all messages, hostile code), and the admin badge and unlink (including a learner being refused). The screens pass the UX review at 375px in light and dark mode.
- **Notes / out of scope:** Branding beyond the Microsoft sign-in button guidelines (the UX designer follows Microsoft's published button rules: official colours and logo, text "Sign in with Microsoft"). A "link my account while signed in" self-service action, a "hide the password form" setting, and an admin bulk-link import are not in this story (see the open questions).

- **Tech-lead design and estimate (2026-12-23, ADR-0010; PO criteria and status above are unchanged):**
  - **Design:** the login page calls `GET /api/auth/sso/config` and shows an `<a href="/api/auth/sso/start">` (an anchor, not a form, so ADR-0009's `form-action` and CSP need no change). New public hash route `/sso/:code` exchanges the handoff code with `POST /api/auth/sso/session`, removes the code with `history.replaceState` at once, stores `{ token, user }` exactly as password login does (`public/app.js:366`) and goes to `returnTo`. Errors arrive as `/#/login?sso_error=<code>` and are rendered from a fixed map; the code is removed from the address bar. Admin: `GET /api/users` gains `sso_linked` (boolean, never `oid` or `tid`); new `DELETE /api/users/:id/sso` (admin only, clears the link and deletes the user's sessions in one transaction, 404 if unknown or not linked, audit-logged). Route choice: `DELETE /api/users/:id/sso`.
  - **Estimate: 8 points. Recommended split so each part is reviewable on its own:** **LMS-51a login and callback UX (5)**: AC 1 to 5 and the AC 9 e2e parts for them; **LMS-51b admin visibility and unlink (3)**: AC 6 to 8 and its e2e. If the sprint cannot take both, 51a is the must-have.
  - **Tasks:** backend-developer 1 (`server/server.js` `GET /api/users` field and the DELETE route, `test/sso-admin.test.js` by QA); frontend-developer 4 (`public/app.js` login button and error map, `/sso/:code` route, profile note, Users badge and unlink dialog, email-field note; `public/styles.css`); qa-engineer 3 (`test/e2e/sso.e2e.cjs`, `test/sso-admin.test.js`, `test/e2e/helpers.cjs` allowance for the fake provider host only). UX spec from the UX designer (`docs/design/`) first.
  - **Depends on LMS-50a and 50b** (needs the whole flow for the e2e journey).

### LMS-52: SSO documentation, Entra app-registration checklist and operations runbook
- **Type:** Story (documentation) · **Priority:** Should (rank 3; must be done before SSO is switched on in any shared environment) · **Estimate:** rough 2, team to set · **Status:** Draft (needs the ADR from LMS-50 for the final variable names)
- **As an** admin / L&D or the person deploying the LMS **I want** one short, accurate checklist for registering the app in Microsoft Entra ID and turning SSO on **so that** I can set it up in my developer tenant (and later a company tenant) without guessing, and I know how to turn it off again.
- **Depends on:** LMS-50 (variable names, endpoints, error codes). Written in parallel; finalised when LMS-50 is accepted. Owner: devops-engineer for `docs/ops/`, with the tech lead's ADR as the source of truth.
- **Acceptance criteria**
  1. Given `docs/ops/` (a new `sso-entra.md`, linked from the runbook and the README), When a reader follows the **Entra app-registration checklist**, Then it covers, in order: create an app registration in the tenant; **supported account types: single tenant only ("Accounts in this organizational directory only")**; add a **Web** platform redirect URI that exactly equals `LMS_SSO_REDIRECT_URI` (the form `https://<host>/api/auth/sso/callback`, https required except `http://localhost` for development; note Entra matches the URI exactly and that a Codespace or Docker URL must be registered separately); do **not** enable implicit grant or hybrid flow; create a **client secret**, copy the value at creation, note its expiry and the rotation procedure; copy the **Directory (tenant) ID** and **Application (client) ID**; the **token configuration**: which optional claims to add to the ID token (`email`, and the verified-email claim chosen in the LMS-50 ADR) and the default `openid`, `profile`, `email` permissions with admin consent where the tenant requires it; and that **user assignment** can be required in the enterprise application so only assigned people can sign in.
  2. Given the same document, Then it lists every `LMS_SSO_*` environment variable with its meaning, an example value, and whether it is required; shows a Docker run and a Codespaces example; states that SSO is off unless all required variables are set; and says the secret must come from the environment or a secret store, never from a file in the repository, an image layer, a URL or a log (and that `.env` files are git-ignored if used).
  3. Given the README, Then its features and API sections list the SSO endpoints (`config`, `start`, `callback`, `session`, admin unlink) with status codes and the refusal cases, the "existing users only" rule and the first-link-by-email rule, that password login remains, and that logout does not end the Microsoft session. The `docker-compose` or Dockerfile docs show that no secret is baked into the image.
  4. Given the runbook, Then it has: how to turn SSO off quickly (unset a variable and restart; existing links are kept; password login still works); how an admin links a new person (create the user with the same email as the Microsoft account, ask them to sign in); how to unlink and relink after a name or email change; how to rotate the client secret without downtime; what each login error means and the first thing to check (wrong redirect URI, wrong tenant, expired secret, clock skew over 60 seconds, unverified email); and a troubleshooting table for the developer tenant, including the redirect URI mismatch error from Microsoft (AADSTS50011).
  5. Given the security properties, Then the document includes a short "what this protects against" and "what it does not" list: no auto-provisioning, single tenant only, no group sync, no single logout, no refresh tokens, and the session lasts 7 days regardless of the Microsoft session.
  6. Given a reader who has never seen the app, When another team member (QA or the PO) follows the checklist against the developer tenant, Then they reach a working sign-in; the review records the date and the result. Where a step cannot be proven offline, the document says it was verified by hand against the developer tenant and not by the automated suite.
  7. Given `CHANGELOG.md`, Then it gets entries for LMS-50, LMS-51 and LMS-52 when each is accepted, and the ADR number is referenced from README's design-decision list.
- **Notes / out of scope:** Writing the real tenant, client id or secret into any file (placeholders only). Automated Microsoft sign-in tests (the suite never contacts Microsoft). Production hardening of the company tenant beyond the checklist.

- **Tech-lead design and estimate (2026-12-23, ADR-0010; PO criteria and status above are unchanged):**
  - **Source of truth:** ADR-0010 sections 2 (variables), 3 (endpoints and `sso_error` codes), 7 (email rule and the `email` plus `xms_edov` optional claims to add in Entra), 9, 11 (`LMS_TRUST_PROXY`) and Consequences (proxy and clock-skew notes).
  - **Estimate: 3 points** (the PO's rough 2 plus the by-hand verification against the developer tenant required by AC 6). Not split.
  - **Tasks:** devops-engineer 3 (`docs/ops/sso-entra.md` new, `docs/ops/runbook.md` link, `README.md` features and API, `CHANGELOG.md`, Docker and Codespaces examples); the tech lead reviews the draft against the ADR; QA or the PO performs the by-hand run (AC 6). Must state: exact redirect URI registration (a Codespaces or Docker URL is a separate registration), the two optional claims, the dev flag and its limits, `LMS_TRUST_PROXY`, how to turn SSO off, Node `fetch` proxy limitation, client-secret rotation.

**Open product questions for the stakeholder (genuinely open; the earlier decisions are not reopened)**
1. **First link for an existing user.** The first SSO sign-in links by email. Is that acceptable, or must an admin pre-link each user (so no user links by their own first sign-in)? The PO's recommendation is the email-match first link, with the verified-email rule from the ADR and the admin unlink in LMS-51, because pre-linking needs the admin to know each Entra object id. If the answer is "admin pre-links", LMS-50 AC 13 and LMS-51 change.
2. **Accounts that sign in with a different email than the LMS holds.** Entra work emails sometimes differ from the address the admin typed (alias, rename). Is it acceptable that such people are refused until an admin edits the LMS email, or do you want an admin-entered "Microsoft sign-in name" field? Recommendation: refuse, and tell the admin to edit the email (no new field).
3. **Password after linking.** Learners keep their password (decided: both methods stay). Should an SSO-only user, such as someone created with a random password the admin never shares, be a supported pattern, or must every account keep a known password? Recommendation: supported as a pattern, with no code change; LMS-52 explains it.
4. **Single logout.** The PO has recorded "LMS logout only; Microsoft session stays" as the default. Do you need the LMS to also end the Microsoft session (front-channel logout)? Recommendation: no for this release.
5. **Developer-tenant redirect URI.** What is the public URL that will be registered (Codespace forwarded URL, `http://localhost:3000`, or a Docker host)? It is needed to verify LMS-52 by hand, not to build LMS-50.

**Tech-lead recommendations on the five questions (the human decides):**
1. **Accept the first link by email, with the strict rule** (`email` plus `xms_edov`), because pre-linking needs every object id. For the developer tenant, either give the test users a `mail` value and add the `email` and `xms_edov` optional claims, or switch on the explicit dev flag `LMS_SSO_ALLOW_UNVERIFIED_EMAIL=1` there only. Decision needed: strict default with a dev flag (recommended), or accept an unverified `email` everywhere.
2. **Refuse and have the admin edit the LMS email** (no extra field). Note the API cannot edit email today (`PUT /api/users/:id` ignores it), so an admin would have to create the account with the Microsoft address, or a small story must allow the edit.
3. **Supported as a pattern.** The create-user API requires a password of at least 6 characters, so the admin sets a random one and never shares it; no code change.
4. **No single logout** for this release.
5. **Register `http://localhost:3000/api/auth/sso/callback`** (Entra allows http only for localhost) for development, and a second exact `https://<forwarded host>/api/auth/sso/callback` if Codespaces is used; each URL is a separate registration. Decision needed: which of these, and set the same value in `LMS_SSO_REDIRECT_URI`.
