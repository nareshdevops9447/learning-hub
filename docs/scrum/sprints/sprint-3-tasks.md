# Sprint 3: task breakdown (tech-lead)

Branch `sprint-3` (base `1a2d951`). Designs: "Design notes (tech-lead)" under each story in `docs/scrum/backlog.md`, and **ADR-0007** (`docs/adr/0007-learning-paths.md`) for LMS-5a/5b. UX specs:
- `docs/design/LMS-17-18-25-user-forms.md`
- `docs/design/LMS-22-no-length-badge.md`
- `docs/design/LMS-6-question-bank.md`
- `docs/design/LMS-5-learning-paths.md`

## Estimates (tech lead, 2026-12-22)
| Item | PO | Tech lead | Reason |
|---|---|---|---|
| LMS-18 | 1 | 1 | one statement in an existing `tx` |
| LMS-17 | 1 | 1 | shared validator plus an inline error |
| LMS-25 | 1 | **2** | both routes, `manager_id` check (proposed AC5, PO decides), role select UI |
| LMS-19 | 1 | 1 | the shared validator makes it small |
| LMS-22 | 1 | 1 | frontend only; the data already exists |
| LMS-6 | 5 | 5 | |
| LMS-5a | 5 | **8** | 7 routes, enrolment-helper extraction, re-entrant `tx`, 3 screens |
| LMS-5b | 3 | 3 | the table comes from the 5a migration |
| **Total** | 18 | **22** | **2 over the capacity of 20** |

**The PO and stakeholder decide.** Following the PO's own drop order, the board commits **19** (all but LMS-5b) and keeps **LMS-5b (3) as a stretch**, scheduled last (G6). If the PO declines LMS-25 AC5, LMS-25 drops to 1 and the total to 21. LMS-24 and LMS-21 are not pulled in (there is no spare capacity).

## Answers to the UX specs (reconciled 2026-12-22)
1. **LMS-6 resume:** `GET /api/quizzes/:id` returns `open_attempt: { id, started_at, deadline } | null`.
   - `started_at` is ISO 8601 UTC.
   - `deadline` is ISO, or `null` with no time limit.
   - It also returns `draw_count`, `questions_per_attempt` and `question_count` (the pool size).
   - The exact server 400 is `Questions per attempt must be between 1 and {n} (or 0 for all)`.
2. **Path description:** kept. ADR-0007 adds `paths.description TEXT NOT NULL DEFAULT ''` (≤ 2000 characters, optional). The UX field stays.
3. **LMS-22 data:** confirmed. `GET /api/courses/:id` lessons come from `SELECT l.*`, so `type` and `duration_sec` are already there. The badge rule is `type === 'video' && !(duration_sec > 0)`. No API change.
4. **Password messages:** the client always shows **`Use at least 6 characters.`** for its own check (short or whitespace only; never trimmed when sent). The server strings stay as they are, because ACs and baseline tests fix them. The UI shows a server 400 as is:
   - `POST /api/users`: `Name, email and password are required` (missing) / `Password must be at least 6 characters`.
   - `PUT /api/users/:id`, `POST /api/auth/reset`: `Password must be at least 6 characters`.
   - `POST /api/auth/register`: `Name, email and a password of 6+ characters are required` (form-level slot).
   - The client sends a 400 whose message matches `/^Password must/` to the password field.
5. **Certificate codes are not case-sensitive** (verify upper-cases its input). The LMS-5 UX 404 copy must drop "Codes are case-sensitive".

## Rules for every task (Sprint 2 retro actions applied)
- **Dispatch header:** every instruction starts with `Task Tn · <owner agent> · <files>`. If the ID, owner or files don't match this board, stop and report back. Touch only the files listed.
- **Green means re-run by the orchestrator:** before accepting a task's "green", the orchestrator re-runs `npm test` **×3** (any timing- or draw-related code) and `npm run e2e`. The agent's own claim is not enough.
- **Timing tests use the server's clock** (read stored timestamps), never a test-side `Date.now()`. Randomness tests use an injected or seeded RNG; real-random assertions must have a failure probability below 1e-12.
- **Mutation checks only in scratchpad copies** (`git archive` into the scratchpad), never in the working tree.
- **UX reviews each UI task as it lands** (Tux rows), before QA finalises e2e. Findings are appended to `docs/design/sprint-3-ux-review.md`.
- **PO accepts each story as soon as it passes QA** (rows "PO").
- **Baseline:** never edit `test/api.test.js`, `test/users.test.js`, `test/enrollments.test.js`, `test/video-integrity.test.js`, `test/auth.test.js`, `test/sql-scope.test.js` or the existing e2e files to make a new story pass. New tests go in the new files named below. Any change to an existing assertion needs the tech lead's written reason in review **and** the PO's agreement.
- Bound parameters only (the m1 guard scans every `server/*.js`; new modules get no allow-list, so there is no `${…}` in their SQL). `esc()` on all output. Authorisation on every route.
- Temp servers only with `trap 'kill $PID' EXIT` or the e2e harness. The Scrum Master checks for stray `server/server.js` processes after each group.
- No `npm install`. Zero runtime dependencies.

## File-ownership serialisation
- **`server/server.js`:** T1 → T2 → T3 → T4 (user routes) → T13 (quiz routes) → T19 (enrolment helper and `mountPaths`) → T23 (5b hooks). Strictly serial.
- **`server/db.js`:** T12 (LMS-6 columns) → T17 (path tables and re-entrant `tx`). Serial.
- **`server/paths.js`:** T18 → T19 → T23. **`server/quiz-draw.js`:** T11 only.
- **`public/app.js` / `public/styles.css`:** T5 → T8 → T14 → T20 → T24. Strictly serial (one frontend task at a time).
- **`test/user-validation.test.js`:** T2 → T3 → T4 (same agent).
- New e2e files, one per story, all owned by QA. `README.md`: T27 only. `CHANGELOG.md`: T29 only.

## Tasks

| ID | Story | Owner | Files (exclusive) | Depends on | Summary |
|---|---|---|---|---|---|
| T0 | all | qa-engineer | `docs/qa/LMS-18-test-plan.md`, `docs/qa/LMS-17-19-25-test-plan.md`, `docs/qa/LMS-22-test-plan.md`, `docs/qa/LMS-6-test-plan.md`, `docs/qa/LMS-5-test-plan.md` (all new) | — | Map each AC to a test with negative and edge cases. LMS-25 AC4 order table. LMS-6 randomness thresholds. ADR-0007 trigger table → cases. |
| T1 | LMS-18 | backend-developer (A) | `server/server.js`, `test/reset-links.test.js` (new) | — | `DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL` inside the existing `PUT /api/users/:id` `tx`, when `setPw`. Tests AC1–AC3; AC4 in review. |
| T2 | LMS-17 | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` (new) | T1 | Shared `passwordOk` validator. `POST /api/users` order: required → email → password → (role, manager_id: T3) → 409. Tests AC1–AC3. |
| T3 | LMS-25 | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T2; PO decision on AC5 | `ROLES`/`roleOk` on `POST` and `PUT`. `manager_id` check if AC5 is accepted. Every check before any write. Tests AC1–AC4 (+AC5). |
| T4 | LMS-19 | backend-developer (A) | `server/server.js`, `test/user-validation.test.js` | T3 | `passwordOk` gains `/\S/`, used by register, reset, `POST`/`PUT /api/users`. Tests AC1–AC2 on all four routes. |
| T5 | LMS-17, 18, 25, 19 (UI) | frontend-developer | `public/app.js`, `public/styles.css` | UX spec; API contract from the design notes (not T1–T4's code); browser check after T4 | `#uf`: `#ufPw` label, hint, error, `#ufPwWarn` and Save label (UX §4), `#ufRoleErr` with readable role labels, `select[aria-invalid]` focus CSS. Register and reset pages use the shared `pwProblem` client check. Text `Use at least 6 characters.`; server 400s shown as is. |
| T6 | UX review T5 | ux-designer | `docs/design/sprint-3-ux-review.md` (new) | T5 | 375px, light/dark, focus order, announcements. |
| T7 | LMS-17, 19, 25, 18 (e2e) | qa-engineer | `test/e2e/account-security.e2e.cjs` (new) | T4, T5, T6 | LMS-17 AC4, LMS-19 AC3, LMS-25 role 400 inline (`page.route` rewrite), the LMS-18 warning and toast copy. QA verdicts → **PO accepts LMS-18, 17, 25, 19**. |
| T8 | LMS-22 | frontend-developer | `public/app.js`, `public/styles.css` | T5 | Badge, summary alert, **Set length** focusing Duration (design note and UX spec). |
| T9 | UX review T8 | ux-designer | `docs/design/sprint-3-ux-review.md` | T8, T6 | |
| T10 | LMS-22 (e2e) | qa-engineer | `test/e2e/no-length-badge.e2e.cjs` (new) | T8, T9 | AC1–AC4. QA verdict → **PO accepts LMS-22**. |
| T11 | LMS-6 | backend-developer (B) | `server/quiz-draw.js` (new), `test/quiz-draw.unit.test.js` (new) | — (runs in parallel with T1–T4) | Pure `drawCountError`, `drawIds` (partial Fisher–Yates, `crypto.randomInt`, RNG injectable), `pickQuestions`. Seeded uniformity test. |
| T12 | LMS-6 | backend-developer (B) | `server/db.js` | — (runs in parallel with T1–T4) | `addColumn` `quizzes.draw_count` and `quiz_attempts.question_ids`. A restart on an existing DB is a no-op (test in T13). |
| T13 | LMS-6 | backend-developer (A) | `server/server.js`, `test/quiz-draw.test.js` (new) | T4, T11, T12 | Wire into `PUT`/`GET /api/quizzes/:id`, `start`, `submit` (design note). Submit's write and `recomputeProgress` go in one `tx`. GET adds `draw_count`, `questions_per_attempt`, `open_attempt`. Tests AC1–AC7 and AC10; `npm test` ×3. |
| T14 | LMS-6 (UI) | frontend-developer | `public/app.js`, `public/styles.css` | T8; contract from the design note | Editor `#qsDraw` (label, hint, inline 400, busy Save, existing settings labels get `for`). Learner intro stats, Resume with started and time left, "Question i of k", review heading, `sr-only` Correct/Incorrect. |
| T15 | UX review T14 | ux-designer | `docs/design/sprint-3-ux-review.md` | T14, T9 | |
| T16 | LMS-6 (e2e) | qa-engineer | `test/e2e/question-bank.e2e.cjs` (new) | T13, T14, T15 | AC8, AC9, resume after reload; the Sprint 1 quiz journey stays green. → **PO accepts LMS-6**. |
| T17 | LMS-5a/5b | backend-developer (B) | `server/db.js` | T12 | ADR-0007 §1: the four tables and indexes. §2: `tx` re-entrant via `db.isTransaction`. |
| T18 | LMS-5a | backend-developer (B) | `server/paths.js` (new), `test/paths.test.js` (new) | T17 | `mountPaths(deps)` with all ADR §4 path routes and §5 assignment; read-time progress; literal SQL plus `json_each(?)`. Tests are written here and run once T19 mounts the module. |
| T19 | LMS-5a | backend-developer (B) | `server/server.js`, `server/paths.js`, `test/paths.test.js` | T13, T18 | Extract `assignment.{checkAssignees, parseDue, upsertEnrollment}` from `POST /api/enrollments` with **behaviour identical** (`test/enrollments.test.js` unedited and green). One `mountPaths({...})` call. AC1–AC6 green; `npm test` ×3. |
| T20 | LMS-5a (UI) | frontend-developer | `public/app.js`, `public/styles.css` | T14; contract from ADR §4 | `#/admin/paths`, `#/admin/path/:id` (form with description, up/down/remove, focus rule, `#pfLive`), `#/path/:id` (progress, course list, assign, learners table), `#/paths` (My / Team tabs), nav entries. |
| T21 | UX review T20 | ux-designer | `docs/design/sprint-3-ux-review.md` | T20, T15 | |
| T22 | LMS-5a (e2e) | qa-engineer | `test/e2e/learning-paths.e2e.cjs` (new) | T19, T20, T21 | AC7 for staff, manager and learner; 375px light/dark. → **PO accepts LMS-5a**. |
| T23 | LMS-5b (stretch) | backend-developer (B) | `server/paths.js`, `server/server.js`, `test/path-certificates.test.js` (new) | T19 | ADR §6: `issuePathCertificates` and `onCourseChanged`; hook in `recomputeProgress`; `tx` around `POST /api/lessons/:id/complete`; certificates list and verify merge (course verify byte-identical). AC1–AC5, AC8, plus a scratch-copy rollback mutation. |
| T24 | LMS-5b (UI, stretch) | frontend-developer | `public/app.js`, `public/styles.css` | T20; contract from ADR §4 | Certificates list kind badges (path first), the `#/certificate/:code` path variant with the course list, path-page banner, 375px certificate CSS, the 404 copy without "case-sensitive". |
| T25 | UX review T24 | ux-designer | `docs/design/sprint-3-ux-review.md` | T24, T21 | |
| T26 | LMS-5b (e2e, stretch) | qa-engineer | `test/e2e/path-certificates.e2e.cjs` (new) | T23, T24, T25 | AC6, plus the existing course certificate journey green. → **PO accepts LMS-5b**. |
| T27 | all | backend-developer (A) | `README.md` | T19 (and T23 if the stretch lands) | API sections: users (validation order, messages), quizzes (`draw_count`, `open_attempt`), paths, certificates (`kind`), and the `keepDueWhenNull` difference. |
| T28 | all | tech-lead | `docs/scrum/sprints/sprint-3-review-tech.md` (new) | per story, on a frozen snapshot: LMS-18/17/25/19 after T4 (+T5), LMS-22 after T8, LMS-6 after T13+T14, LMS-5a after T19+T20, LMS-5b after T23+T24 | Code review with `npm test` ×3 and e2e counts. Confirm LMS-18 AC4 (single `tx`), the LMS-25 order, enrolment-extraction equivalence and 5b same-`tx`. |
| T29 | all | devops-engineer | `CHANGELOG.md`, `docs/ops/runbook.md` | T27 | Changelog. Ops note: the new tables and columns are added on start (idempotent); no data migration. |

## Parallel groups
| Group | Runs in parallel | Gate to the next group |
|---|---|---|
| G0 (start of sprint, no story points) | devops: Sprint 2 CI conditions (retro item 1), once the stakeholder opens the Sprint 2 PR · T0 | — |
| G1 | backend A: T1 → T2 → T3 → T4 · backend B: T11, T12 · frontend: T5 · then UX: T6 | T4 + T5 + T6 done; orchestrator `npm test` ×3 + e2e |
| G2 | QA: T7 · frontend: T8 → UX T9 · backend A: T13 · backend B: T17 → T18 | T13 green; T8 reviewed; stand-up |
| G3 | QA: T10 · frontend: T14 → UX T15 · backend B: T19 | T19 green, with `test/enrollments.test.js` unchanged |
| G4 | QA: T16 · frontend: T20 → UX T21 · backend B: T23 (stretch) | |
| G5 | QA: T22 · frontend: T24 → UX T25 (stretch) · backend A: T27 | |
| G6 | QA: T26 (stretch) · T28 final pass · T29 · PO acceptance of anything left | sprint review |

Two backend-developer instances (A and B) never share a file within a group (see File-ownership serialisation). If only one backend agent is available, run B's tasks after A's in the same order; the critical path then becomes T1–T4 → T13 → T17–T19 → T23.

## Risks
1. **Capacity:** 22 points against a capacity of 20 (above). LMS-5b is the stretch.
2. **Baseline:** T19 refactors a baseline route (`POST /api/enrollments`). Proof of no change is `test/enrollments.test.js` unedited and green, plus the T28 diff review.
3. **Same-transaction issuance (5b):** a bug in the `recomputeProgress` hook would break course completion. It is covered by the existing completion tests and the 5b rollback mutation.
4. **Randomness flakiness (LMS-6):** use a seeded RNG for the distribution test; real-random tests only with negligible failure probability.
5. **PO decisions needed before the task that depends on them:**
   - LMS-25 AC5 (the `manager_id` check), before T3.
   - The ADR-0007 due-date rule for path assignment without a date (keep existing, A6), before T18.
   - The LMS-5b stretch status, at planning approval.
