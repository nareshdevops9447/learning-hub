# Sprint 3: QA verdicts

Owner: qa-engineer · Branch `sprint-3` · Bugs: `docs/qa/bugs.md` · Plans: `docs/qa/LMS-<n>-test-plan.md`

**How to read this:** a verdict is either **Ready for PO acceptance** or **Not ready**, with the evidence behind it. The PO accepts or rejects; QA does not. Every run below used a temp `LMS_DB` (in-process server, or the e2e harness with the parent-death watchdog), never the repo `data.db`. After each run, `pgrep -af server/server.js` showed no QA-started server.

## Regression baseline for this page (final, 2026-12-22)
- **Code:** commit `9aa18c0` plus the working tree at run time. That tree includes the BUG-7 fix, the backend's quiz-settings and URL validation, and QA's uncommitted e2e files `learning-paths`, `path-certificates`, `xss-sinks` and `question-bank`.
- **`node --test test/e2e/xss-sinks.e2e.cjs`, 3 runs:** each `# tests 6 # pass 6 # fail 0 # cancelled 0 # skipped 0 # todo 0`.
- **`npm run e2e`, 3 consecutive runs:** each `# tests 131 # suites 26 # pass 131 # fail 0 # cancelled 0 # skipped 0 # todo 0`.
- **`npm test`, 3 consecutive runs:** each `# tests 314 # pass 314 # fail 0 # cancelled 0 # skipped 0 # todo 0`.
- **Earlier per-file runs (same day):**
  - learning-paths + path-certificates + question-bank + journeys: 3 runs, each 42/42
  - `test/paths.test.js`: 24/24
  - `test/path-certificates.test.js`: 10/10
  - `test/user-validation.test.js`: 37/37
  - `test/reset-links.test.js`: 7/7
  - `test/quiz-draw.test.js`: 14/14
  - `test/quiz-draw.unit.test.js`: 9/9
  - `account-security`: 5 runs, each 23/23
- **Open bugs:** none. BUG-1 to BUG-7 are all Fixed; BUG-6 and BUG-7 were verified by QA on 2026-12-22 (`docs/qa/bugs.md`).
- **Stray servers:** after QA's runs, `pgrep -af server/server.js` showed no server started by QA. The only match was a harness server inside another agent's `npm run e2e`, which still had a live parent.
- **Retro rule:** "green" still means the orchestrator re-runs `npm test` ×3 and `npm run e2e`. The counts above are QA's own runs.

## LMS-18: An admin password change cancels the user's outstanding reset links
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| API evidence | `test/reset-links.test.js` (7 tests, all pass). Covers AC1–AC3, and AC4 by a forced failure that rolls back the password change, lock clear and session revocation. |
| E2E evidence | `test/e2e/account-security.e2e.cjs` `describe('LMS-18 admin password change UI')`, 5 tests. They cover: the warning text and the `aria-describedby` link; the "Save and sign out {first}" label; the exact toast. They also check the real effects: the user's other session gets 401, an earlier reset link shows "invalid or has expired", and the new password signs in. The locked-user toast (UX m5), the self-edit warning, and 375px light/dark with escaped names are covered too. |
| Regression guard | `test/users.test.js` LMS-9 AC1–AC7 and `test/auth.test.js` LMS-7 tests, unedited and green. |
| Open bugs | none |

## LMS-17: Enforce the 6-character password minimum when an admin creates a user
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| API evidence | `test/user-validation.test.js` `describe('LMS-17')`: AC1 (every listed value → 400, no user), AC2 (exactly 6 → 201 + login), AC3 (missing/null/"" → required message). |
| E2E evidence | `account-security.e2e.cjs` `describe('LMS-17 …')`, 5 tests. AC4: the inline client error sends no request. A real server 400 (request body rewritten) shows inline under Password. With Name missing, the server's "required" message wins (UX m1). Edit user has the same inline check. A 6-character password signs in. |
| Open bugs | none |

## LMS-25: Validate the role on user create and edit
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** (AC5 was declined by the PO and is now LMS-38) |
| Date | 2026-12-22 |
| API evidence | `test/user-validation.test.js` `describe('LMS-25')`: AC1 on POST and PUT (PUT saves no field), AC2 (valid/omitted roles, 403 for non-admins), AC4 order tables for POST and PUT. |
| E2E evidence | `account-security.e2e.cjs` `describe('LMS-25 role validation UI')`, 5 tests. Readable role labels send raw values, and the People table shows the labels. A real role 400 on Add and on Edit shows inline on the select; on Edit, name, password and session are unchanged. With several errors only the first by the order is shown. 375px light/dark. |
| Open bugs | none |

## LMS-19 (stretch): Reject passwords that are only spaces
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** (the stretch shipped: tasks T4 and T5b) |
| Date | 2026-12-22 |
| API evidence | `test/user-validation.test.js` `describe('LMS-19')`: AC1 on all four routes (reset token stays usable), the accepted side effect (register and reset refuse non-string passwords), AC2 (spaces kept exactly; login needs them). |
| E2E evidence | `account-security.e2e.cjs` `describe('LMS-19')`, 8 tests. Whitespace-only passwords are refused inline with no request on register, Add user, Edit user and the reset page. Server whitespace 400s (body rewritten) show inline on Add and reset, and in the form-level alert on register. The reset token survives. Surrounding spaces are sent untrimmed. 375px light/dark. |
| Accepted deviation | The register form blocks only whitespace-only passwords inline. Short non-blank ones go to the server and show the form-level alert (UX review T6; asserted by the test "LMS-19 (accepted deviation)…"). |
| Open bugs | none |

## LMS-22: Show which video lessons have no length in the course builder
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| E2E evidence | `test/e2e/no-length-badge.e2e.cjs`, 7 tests (frontend only, so no API change and no API test). They cover: AC1 (0 and NULL show the badge and **Set length**; 4:30 / 1:04:30 shown; text and PDF never; summary plural, singular and absent; instructors too). AC2 (Set length focuses Duration; saving removes the badge with no reload, checked by a window marker and no `load` event; the summary disappears at 0). AC3 (badge contrast ≥ 4.5:1 at 1280 and 375 in light and dark; no sideways scroll at 375; learner and manager typing the builder URL go to the dashboard with "You don't have access to that page." and see no badge; the learner outline shows no badge). AC4 (lengths set to 0 or NULL in the temp DB). |
| Mutation check | In a scratchpad copy, the badge rule changed to `duration_sec === 0` and the staff-route guard disabled: 3 tests fail (AC1 NULL case, AC2, route guard), as expected. |
| Open bugs | none (UX T9 M1, the staff-route guard, is fixed and covered) |

## LMS-6: Question bank and randomised quizzes
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| API / unit evidence | `test/quiz-draw.test.js` (14 tests): AC1–AC7, AC10, migration, BUG-6. `test/quiz-draw.unit.test.js` (9 tests): seeded RNG distribution, so no flaky statistics. |
| E2E evidence | `test/e2e/question-bank.e2e.cjs` (12 tests; re-verified 2026-12-22 after the frontend fixed the UX Majors). AC8: labelled fields; the hint follows the value; client errors inline with no request; a real server 400 inline (body rewritten); one PUT on double-click; 375px light/dark. AC9: intro stats and the "picked at random" line; "Question i of 5" legends; `#quizProgress`; the result uses the drawn set; the review lists only the drawn questions in draw order, with Correct/Incorrect in words; 375px light/dark. AC7 in the browser: a reload offers **Resume assessment** with start time and time left, and the same questions in the same order, with no attempt used. AC6 in the browser (draw 0). **UX Majors (new assertions):**
  - The Add-question fields are found by label: Question, Type, Points, Explanation (`nqText`/`nqType`/`nqPoints`/`nqExpl`).
  - The options are a named group, "Options (tick the correct one)" or "…ones", or "Correct answer" for True/False.
  - Each option is labelled "Option i" or "Option i is correct", and adding a question by label grows the pool to 11.
  - Each attempt card is a group named "Question i of 5 {text} (1 pt)".
  - After a pass, the review names "Your answer" and "Correct answer" in words.
  - Before a pass, only "Your answer" is shown, never "Correct answer". |
| Regression guard | `journeys.e2e.cjs` "quiz: learner passes the assessment and the course reaches 100%", green in the 3 full runs. |
| Open bugs | none. **BUG-6** (Minor, submit 500 on non-list answers) was fixed by the backend and verified by QA on 2026-12-22 (see `docs/qa/bugs.md`). |

## LMS-42: Self-hosted demo videos (no Google request)
| Item | Value |
|---|---|
| Verdict (e2e part) | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| Evidence | `test/e2e/no-external-hosts.e2e.cjs` (2 tests: every seeded course page and video, played, with a request log containing no non-local host). The harness network guard in `test/e2e/helpers.cjs` fails any test that reaches an unstubbed external host and names the host. `test/seed-hosts.test.js` (backend). Mutation in a scratchpad copy (Google URL put back into a seeded lesson) fails with `Identifying hazards: requests to non-local hosts: https://commondatastorage.googleapis.com/…`. |
| Open bugs | none |

## LMS-5a: Learning paths: build a path, assign it and track its progress
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| API evidence | `test/paths.test.js` (24 tests, all pass): AC1–AC6, including 403 for non-staff roles, the manager team rule, idempotent assignment and the A6 due-date cases. `test/enrollments.test.js` is unedited and green (the shared enrolment helper changed nothing). |
| E2E evidence (AC7) | `test/e2e/learning-paths.e2e.cjs`, 13 tests. See the list below this table. |
| Mutation checks (scratchpad copies only) | (1) Server team check removed: the manager test fails. (2) The server's draft filter for non-staff removed: the draft test fails on the API-level assertion. A client-only change to the draft list is not caught, because the server already hides drafts; that is by design. |
| Open bugs | none |

What the 13 LMS-5a e2e tests cover:
- **Keyboard-only build:**
  - adding courses with "Add a course" and Enter;
  - Move up/down by button name, with end buttons disabled, focus following the moved item, and the other button taking focus at the top;
  - Remove, with focus moving to the next item;
  - `#pfLive` announcements;
  - Create, then Save, with the order persisted through the API.
- **Focus to the page heading** after Create, Save and Assign (UX m2).
- **Errors:**
  - client errors "Enter a title for the path." and "Add at least one course." are inline with no request;
  - server 400s (request body rewritten: unknown course, title too long) show inline as sent, and nothing is saved.
- **Delete** (confirm accepted) keeps every enrolment and its progress.
- **Drafts:** "Draft: hidden from learners" for staff. Drafts are hidden for the learner and the manager both in the page and in the data the browser receives.
- **Assignment:**
  - admin assigns with a past due date (hint shown, toast, Learners table);
  - "Select at least one learner." inline;
  - "Everyone you can assign already has this path." with the button disabled;
  - the instructor assigns, and the table key is shown (UX m4).
- **Manager:**
  - only direct reports are offered, and outsiders are not shown;
  - a crafted outsider id gets "You can only assign your own team" and nothing is written;
  - the Team paths tab works.
- **Learner:**
  - sees only assigned paths;
  - progress goes 0% → 33% after completing a course in the browser;
  - an unassigned or unknown path shows "This path doesn't exist or isn't assigned to you." (PO decision, 404 per ADR-0007);
  - `#/admin/paths` and `#/admin/path/:id` redirect with "You don't have access to that page.".
- **Security and layout:** XSS in titles and descriptions renders as text; 375px light/dark for the builder, path page and My paths, with 40×40 move buttons.

## LMS-5b: Learning paths: path certificate
| Item | Value |
|---|---|
| Verdict | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| API evidence | `test/path-certificates.test.js` (10 tests, all pass): AC1–AC5 and AC8, including the same-transaction rollback. |
| E2E evidence (AC6, plus AC1/2/4/5/8 in the browser) | `test/e2e/path-certificates.e2e.cjs`, 6 tests. See the list below this table. The existing course-certificate journey (`journeys.e2e.cjs` "certificate: …") stays green. |
| Mutation checks (scratchpad copies only) | (1) `esc()` removed from the path title on the certificate: the security test fails. (2) "← Certificates" always shown: the verify test fails. |
| Open bugs | none |

What the 6 LMS-5b e2e tests cover:
- **Issuance in the browser:** completing the last course issues a `P` + 12 hex code. The path-page banner links to the certificate, and the My paths card shows "Completed" and "Certificate ready" (UX m3).
- **Certificates list:** the path certificate comes first with the "Learning path" badge; course certificates show "Course".
- **Certificate view:**
  - shows the name, the stored path title and the `.cert-courses` list;
  - no links and no "deleted" or "renamed" text;
  - "← Certificates" only when signed in.
- **Public verify (signed out):** works with a lower-case code; course codes show the unchanged course view; an unknown code shows "Certificate not found" and "Check the code and try again." (no "case-sensitive").
- **Snapshot:** after renaming the path and a course and then deleting the path, the certificate still shows the original title and courses.
- **Issued at assignment** when every course is already complete, and issued only once across re-assign and re-complete.
- **Security and layout:** XSS in path and course titles renders as text; 375px light/dark with padding 24px/16px and the fixed paper colour.

## Q2 XSS audit: permanent regression test (not a story)
| Item | Value |
|---|---|
| State | `test/e2e/xss-sinks.e2e.cjs` (6 tests), green with `# todo 0`. **BUG-7** is fixed by the frontend and verified by QA: the TODO marker and the console filter are gone. A mutation reverting the `safeUrl()` guards fails the admin and BUG-7 tests. |
| What it does | Hostile legacy rows are written directly into the harness temp DB: HTML in every text field; `javascript:`/`data:`/`java\tscript:` URLs in `video_url`, `attachment_url` and `thumbnail_url`; a quote/paren CSS payload in `thumbnail_url`; markup in `pass_mark`, `max_attempts`, `time_limit_min`, `draw_count`, `points` and `duration_sec`. Every screen that renders them is then opened as admin, instructor, manager, learner and signed out. Every screen is checked for: `window.__xss` undefined; no injected element; no `href`/`src`/`action`/`formaction`/`poster` with a dangerous scheme; no navigation to one; thumbnail `url()` closed with no extra declaration; quiz settings showing 0; zero page errors. |
| Mutation check | Reverting the thumbnail `cssUrl` fix fails the admin, instructor and learner tests ("thumbnail style gained a color declaration"). Reverting the PDF iframe `safeUrl` alone fails the admin and learner tests ("dangerous URL attributes" on the PDF lesson). |
| Server validation in the UI | `describe('Q2 server validation messages in the editors')`, 2 tests. **Quiz settings:** the request body is rewritten, because the number inputs' min/max block these values in the browser. The real server's 400 toasts are asserted: `Pass mark must be a whole number from 0 to 100`, `Max attempts must be a whole number from 0 to 1000`, `Time limit must be a whole number of minutes from 0 to 1440`. Nothing is saved and Save is re-enabled. **URLs typed by staff:** a video URL `javascript:alert(1)`, an attachment `data:text/html,…` and a thumbnail ` javascript:alert(1)` each give the real server toast (`Video URL …` / `Attachment URL …` / `Thumbnail URL must be an http(s) address or a path starting with /`), and nothing is saved. |
