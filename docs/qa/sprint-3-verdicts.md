# Sprint 3: QA verdicts

Owner: qa-engineer · Branch `sprint-3` · Bugs: `docs/qa/bugs.md` · Plans: `docs/qa/LMS-<n>-test-plan.md`

**How to read this:** a verdict is either **Ready for PO acceptance** or **Not ready**, with the evidence behind it. The PO accepts or rejects; QA does not. Every run below used a temp `LMS_DB` (in-process server, or the e2e harness with the parent-death watchdog), never the repo `data.db`. After each run, `pgrep -af server/server.js` showed no QA-started server.

## Regression baseline for this page (2026-12-22)
- **Code:** commit `67fe874` plus the working tree at that time. Uncommitted then: `public/app.js`, `public/styles.css`, `docs/design/sprint-3-ux-review.md`, and the new `test/e2e/question-bank.e2e.cjs`.
- **`npm run e2e`, 3 consecutive runs:** each `# tests 104 # pass 104 # fail 0 # todo 0`.
- **`npm test`:** `# tests 295 # pass 295 # fail 0`.
- **Per-file runs:**
  - `node --test test/user-validation.test.js`: 37/37
  - `test/reset-links.test.js`: 7/7
  - `test/quiz-draw.test.js`: 14/14
  - `test/quiz-draw.unit.test.js`: 9/9
- **E2E flakiness checks:**
  - `node --test test/e2e/account-security.e2e.cjs`: 5 runs, each 23/23.
  - `node --test --test-concurrency=1 test/e2e/no-length-badge.e2e.cjs test/e2e/question-bank.e2e.cjs`: 3 runs, each 17/17.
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
| E2E evidence | `test/e2e/question-bank.e2e.cjs` (10 tests). AC8: labelled fields; the hint follows the value; client errors inline with no request; a real server 400 inline (body rewritten); one PUT on double-click; 375px light/dark. AC9: intro stats and the "picked at random" line; "Question i of 5" legends; `#quizProgress`; the result uses the drawn set; the review lists only the drawn questions in draw order, with Correct/Incorrect in words; 375px light/dark. AC7 in the browser: a reload offers **Resume assessment** with start time and time left, and the same questions in the same order, with no attempt used. AC6 in the browser (draw 0). |
| Regression guard | `journeys.e2e.cjs` "quiz: learner passes the assessment and the course reaches 100%", green in the 3 full runs. |
| Open bugs | none. **BUG-6** (Minor, submit 500 on non-list answers) was fixed by the backend and verified by QA on 2026-12-22 (see `docs/qa/bugs.md`). |

## LMS-42: Self-hosted demo videos (no Google request)
| Item | Value |
|---|---|
| Verdict (e2e part) | **Ready for PO acceptance** |
| Date | 2026-12-22 |
| Evidence | `test/e2e/no-external-hosts.e2e.cjs` (2 tests: every seeded course page and video, played, with a request log containing no non-local host). The harness network guard in `test/e2e/helpers.cjs` fails any test that reaches an unstubbed external host and names the host. `test/seed-hosts.test.js` (backend). Mutation in a scratchpad copy (Google URL put back into a seeded lesson) fails with `Identifying hazards: requests to non-local hosts: https://commondatastorage.googleapis.com/…`. |
| Open bugs | none |

## Pending
| Story | State |
|---|---|
| LMS-5a | Waiting for T22 (`test/e2e/learning-paths.e2e.cjs`). It will include the PO decision that an unassigned learner opening a path page sees "This path doesn't exist or isn't assigned to you." (404 per ADR-0007). |
| LMS-5b | Waiting for T26 (`test/e2e/path-certificates.e2e.cjs`). |
