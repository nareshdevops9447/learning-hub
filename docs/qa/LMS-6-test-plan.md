# LMS-6 test plan: Question bank and randomised quizzes

Owner: qa-engineer · Sprint 3 · Task T0 (plan), T16 (e2e) · Design: "Design notes (tech-lead)" under LMS-6 in `docs/scrum/backlog.md`; answer 1 in `docs/scrum/sprints/sprint-3-tasks.md` (`open_attempt`, `draw_count`, `questions_per_attempt`, exact 400); UX: `docs/design/LMS-6-question-bank.md`.

- **Unit tests (pure, seeded RNG):** `test/quiz-draw.unit.test.js` (T11, backend-developer B; already on the branch). `drawCountError`, `drawIds` with an injected mulberry32 RNG, `pickQuestions`.
- **API tests:** `test/quiz-draw.test.js` (new, T13, backend-developer A). In-process server, own temp `LMS_DB`; fresh course, quiz and learners created through the API; times read from the server's stored `started_at`.
- **E2E:** `test/e2e/question-bank.e2e.cjs` (new, T16, qa-engineer). Harness `startServer()`, no page errors, XSS payload in question text.
- `MSG(n)` = `Questions per attempt must be between 1 and ${n} (or 0 for all)`.

Fixture: published course with quiz **Q10** (10 questions q1..q10, 1 point each except q10 = 3 points, `shuffle = 1`, `max_attempts = 0` (unlimited), `pass_mark = 100`, so empty submits never pass), quiz **Q0** (no questions), learners **L1**, **L2** enrolled, instructor **I**, manager **M**.

## Randomness policy (retro rule)
- Distribution and uniformity are tested **only** in the unit file with a **seeded** RNG, so they are deterministic and cannot flake: "drawIds: uniform over 10 choose 5 on a fixed seed (within 6 sigma)" (inclusion p = 0.5 and first-slot p = 1/10 over 100 000 draws) and "drawIds: every 2-of-4 subset is equally likely (fixed seed, 6 sigma)". The design note asked for ±5% of 0.5; 6 σ over 100 000 trials is about ±0.95%, so it is stricter.
- **Mutation proof (scratchpad copy only):** replace `drawIds` with "first k ids", and with the biased `sort(() => Math.random() - 0.5)`; both uniformity tests must fail. Recorded in the T16 report.
- API tests use the real `crypto.randomInt`, so every real-random assertion must have a **failure probability below 1e-12**:
  - AC5: 20 attempts of 5 from 10 all identical: (1/252)^19 ≈ 2.4e-46.
  - AC3 order (`shuffle = 1`): 20 attempts all in the same order needs the same set and the same order: below the AC5 bound.
  - **Not** tested at API level: "every id appears within 20 attempts" (P(miss) = 10 · 2^-20 ≈ 9.5e-6, too high). Coverage stays in the seeded unit test.
- Deterministic properties (k distinct ids, all from the pool, quiz order when `shuffle = 0`, never `correct`) are asserted on every attempt.

## Acceptance criteria to tests (API, `test/quiz-draw.test.js` unless stated)

| AC | Test case | Expected | Automated test |
|---|---|---|---|
| 1 | Staff `PUT /api/quizzes/Q10 { draw_count: 5 }` | 200; staff `GET` shows `draw_count: 5`, `questions_per_attempt: 5`, `question_count: 10` | "LMS-6 AC1: staff set draw_count 5 and GET shows it" |
| 1 | New quiz without a value; `draw_count: 0` | `draw_count: 0`; `questions_per_attempt` = pool size | "LMS-6 AC1: 0 (the default) means all questions" |
| 1 (migration) | Re-import `db.js` on the same `LMS_DB` | no error; columns exist once; existing rows `draw_count = 0`, `question_ids` NULL | "LMS-6: the new columns are added idempotently" |
| 2 | `draw_count` `-1`, `2.5`, `"5"`, `null`, `true`, `[]`, `11`, `1e9` on Q10 | 400 `MSG(10)`; `draw_count` unchanged; other fields in the same body (e.g. `title`) not saved | "LMS-6 AC2: draw_count <label> returns 400 and saves nothing" |
| 2 | Boundaries on Q10: `1`, `10` | 200 | "LMS-6 AC2: 1 and the pool size are accepted" |
| 2 | Q0 (no questions): `0` → 200; `1` → 400 `MSG(0)` | as stated (see Ambiguities 1) | "LMS-6 AC2: an empty pool accepts only 0" |
| 2 (shrink) | `draw_count = 5`, then delete questions until 3 remain; learner starts | 200 with all 3 questions, no error; `GET` `questions_per_attempt: 3` | "LMS-6 AC2: a pool smaller than draw_count draws every question" |
| 3 | Learner `start` on Q10 (`draw_count 5`) | exactly 5 questions, distinct ids, all from Q10; `question_count: 5`; no `correct`/`explanation` key anywhere in the JSON (deep key scan) | "LMS-6 AC3: start returns 5 distinct pool questions without answers" |
| 3 | `shuffle = 0`, 10 fresh attempts | every attempt's ids are in quiz order | "LMS-6 AC3: shuffle 0 keeps quiz order" |
| 3 | `shuffle = 1`, 20 fresh attempts | at least 2 distinct id sequences (p(fail) < 1e-12) | in the AC5 test |
| 4 | Stored draw | `quiz_attempts.question_ids` equals the returned ids, in order | "LMS-6 AC4: the draw is stored with the attempt" |
| 4 | Submit correct answers for the 5 drawn **plus** correct answers for the 5 not drawn | `points` = sum over drawn only; `max_points` = sum of drawn points (q10's 3 counted only if drawn); stored `answers` holds only drawn ids; `review` has exactly the 5 drawn, in draw order | "LMS-6 AC4: only drawn questions are graded; answers for others are ignored and not stored" |
| 4 | Forged attempt: answers only for non-drawn questions | `points` 0, score 0 | "LMS-6 AC4: answers for undrawn questions are never credited" |
| 4 | Submit the same attempt again (sequentially, and 2 concurrent submits with `Promise.all`) | second → 400 `Attempt already submitted`; exactly one graded row | "LMS-6 AC4: a finished attempt cannot be resubmitted (also concurrently)" |
| 5 | 20 attempts (start → submit empty) on Q10, `draw_count 5` | ≥ 2 distinct question sets; every attempt 5 distinct pool ids | "LMS-6 AC5: twenty attempts draw at least two different sets" |
| 5 | Two learners | draws are independent (each stored on its own attempt; no per-learner seed) | in the AC5 test (L2 also draws) |
| 6 | Q10 with `draw_count 0` | `start` returns all 10; `question_ids` NULL; grading over all 10 exactly as before | "LMS-6 AC6: draw_count 0 behaves exactly as today" |
| 6 | Legacy finished attempt (row with `question_ids` NULL) | still listed and graded as before | in the AC6 test |
| 7 | `start` twice without submitting, and again after a "reload" (`GET` + `start`) | same `attempt_id`, same ids **in the same order**; `attempts_used` unchanged; `GET` `open_attempt.id` = that attempt | "LMS-6 AC7: resuming an open attempt returns the same draw and uses no attempt" |
| 7 | Two concurrent `start` calls (`Promise.all`) for a fresh learner | one open attempt row; both responses have the same id and ids | "LMS-6 AC7: concurrent starts create one attempt" |
| 7 | `max_attempts = 2`: submit 1, start (open), start again | the second start returns the open one; after submitting it, `start` → 400 `No attempts left` | "LMS-6 AC7: max_attempts is unchanged" |
| 7 | Time limit 1 min | `open_attempt.deadline` = stored `started_at` + 60 s (server clock); resume returns the same `deadline` | "LMS-6 AC7: resume keeps the original deadline (server clock)" |
| 10 | Learner and manager `PUT /api/quizzes/Q10 { draw_count: 3 }`; no token | 403 / 401; value unchanged | "LMS-6 AC10: non-staff get 403 on draw_count" |

## Security and integrity cases (API)

| Case | Expected | Test |
|---|---|---|
| Learner `GET /api/quizzes/:id` | no `questions` array, no `correct`, no `question_ids`; `open_attempt` only for the caller | "LMS-6 security: the learner quiz view leaks no answers or draw" |
| Learner A submits learner B's attempt id | 404 `Attempt not found` (unchanged) | "LMS-6 security: another learner's attempt cannot be submitted" |
| Not enrolled / locked quiz (sequential course) | `start` 403 (unchanged `accessItem`) | "LMS-6 security: start respects enrolment and locking" |
| Re-roll: learner calls `start` repeatedly hoping for an easier set | always the same open attempt (a new draw needs a submit, which uses an attempt) | in the AC7 test |
| `draw_count` changed while an attempt is open | the open attempt keeps its stored draw | "LMS-6: changing draw_count does not change an open attempt" |
| A drawn question is deleted before submit | skipped: `max_points` excludes it; all drawn deleted → `max_points` 0, score 0, no 500 | "LMS-6: deleted drawn questions are skipped at grading" |
| Malformed `answers` value for a drawn question (`"1"` instead of `[1]`, `null`, an object) | 400 or graded as wrong, never 500 (see Ambiguities 3) | "LMS-6 robustness: malformed answers never give a 500" |
| Time limit exceeded (backdate `started_at` in the DB) | `late: true`, 0 points (unchanged) | "LMS-6: a late submit of a drawn attempt scores 0" |

## E2E (T16, `test/e2e/question-bank.e2e.cjs`)

| AC | Test case | Expected | Test |
|---|---|---|---|
| 8 | Quiz editor: `getByLabel('Questions per attempt')`; the other settings found by label (`qsTitle`, `qsPass`, `qsAttempts`, `qsTime`, `qsDesc`) | field visible, `type=number`; hint for 0: "All 10 questions, every attempt. Each attempt draws this many questions at random. Leave 0 to ask all 10." | "LMS-6 AC8: the field is labelled and the hint shows the pool size" |
| 8 | Hint variants: 5 → "5 of 10 questions per attempt, drawn at random…"; 10 → "All 10 questions, in a new order…"; 2 → adds "With so few questions, scores vary a lot between attempts."; heading "Questions in the pool (10)" when > 0 | as UX §2 | "LMS-6 AC8: the hint text follows the value" |
| 8 | Client errors: `-1`, `2.5`, `11` | inline UX text, `aria-invalid`, `qsDrawErr` first in `aria-describedby`, focus, **no request** | "LMS-6 AC8: client errors are inline and send no request" |
| 8 | Server 400 (body rewritten with `page.route` to `draw_count: 99`; the real server answers) | `MSG(10)` inline as is; no `Saved` toast; values kept; Save re-enabled | "LMS-6 AC8: a server 400 is inline under the field" |
| 8 | Double-click **Save settings** | one `PUT` (Saving… state) | "LMS-6 AC8: Save settings sends one request" |
| 8 | 375px light/dark with the error showing | no sideways scroll; screenshots `lms6-editor-375-{light,dark}.png` | "LMS-6 AC8: editor at 375px in light and dark" |
| 9 | Learner intro: stat "Questions per attempt 5"; line "You'll answer 5 questions picked at random from 10…" | as UX §3 | "LMS-6 AC9: the intro shows the draw size" |
| 9 | Start: headings "Question 1 of 5" … "Question 5 of 5"; exactly 5 cards; `#quizProgress` "0 of 5 answered" updates | as UX §4 | "LMS-6 AC9: the attempt shows Question i of 5" |
| 7/9 | Reload mid-attempt: **Resume assessment** + "You started this attempt on …"; resuming shows the same 5 questions in the same order | AC7 in the browser | "LMS-6 AC7/AC9: reload and resume keep the same questions" |
| 9 | Submit: "You scored …% (x/5 points)"; review heading "Review: the 5 questions in this attempt" with only the drawn 5; `sr-only` "Correct." / "Incorrect." | as UX §5 | "LMS-6 AC9: result and review list only the drawn questions" |
| 9 | 375px light/dark of the attempt and the review | no sideways scroll | "LMS-6 AC9: learner screens at 375px in light and dark" |
| sec | XSS payload in question and option text | rendered as text in editor, attempt and review | in the AC9 tests |

## Regression guard (baseline, must stay green and unedited)
- `test/api.test.js` "full course journey: locking, video anti-skip, quiz grading, certificate" (AC6: grading unchanged with `draw_count 0`).
- `test/notifications.test.js` "HTTP AC6: completing the course via the API (lesson + quiz) clears learner and manager items" (quiz submit now inside a `tx`).
- `test/e2e/journeys.e2e.cjs` "quiz: learner passes the assessment and the course reaches 100%" and "certificate: learner views the certificate, and its public verify page works signed-out".
- `test/sql-scope.test.js` "LMS-8 AC1: no server source builds SQL by concatenating a value" (new `QUIZ_FIELDS` entry).
- `test/video-integrity.test.js` "LMS-20 AC5: a failed heartbeat (401, 400, 500) does not move last_report_at…" (relies on `recomputeProgress` inside a `tx`).

## Ambiguities / flags
1. **Empty-pool message.** For a quiz with no questions the exact 400 is `Questions per attempt must be between 1 and 0 (or 0 for all)`. Odd, but fixed by answer 1; the UI shows its own text ("Add questions first."). PO/UX to accept or reword.
2. **AC2 wording vs answer 1.** The AC writes the message as `…between 1 and <number of questions>` followed by "(or 0 for all)"; answer 1 fixes the exact string as `MSG(n)`. Tests use answer 1.
3. **Pre-existing robustness gap (not new in LMS-6):** in `POST /api/attempts/:id/submit`, `(answers[q.id] || []).map(...)` throws on a non-array value such as `"1"`, which gives a 500. The robustness test will expose it; if it fails it is filed as a Minor bug on the submit route, not an LMS-6 acceptance blocker unless the PO decides otherwise.
4. `draw_count = n` with `shuffle = 0` returns all questions in quiz order, like `draw_count = 0`, except that `question_ids` is stored. Not a defect.
5. AC5 ("at least 2 different sets in 20 attempts") is a weak property: a draw fixed per attempt number would pass. Real uniformity is proven only by the seeded unit tests plus the mutation check.

## Sprint 2 retro rules applied to this plan
- "Green" is accepted only after the **orchestrator** re-runs `npm test` **×3** (draw- and time-related code) and `npm run e2e`.
- Timing assertions use the **server's clock** (stored `started_at`, `deadline`), never a test-side `Date.now()`.
- Randomness: seeded RNG for distributions; real-random assertions only with failure probability below 1e-12 (policy above).
- Mutation checks run **only in scratchpad copies** (`git archive` into the scratchpad), never in the working tree.
- Temp servers only in-process, through the e2e harness, or a shell with `trap 'kill $PID' EXIT`; no stray `server/server.js`.
- Baseline files (`test/api.test.js`, existing e2e) are never edited to make this story pass.
