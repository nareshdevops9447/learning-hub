# LMS-20 test plan: Rapid heartbeats bypass the anti-skip cap

Owner: qa-engineer · Sprint 2 · Task T20 · Bug (Critical). Source: LMS-20 criteria in `docs/scrum/backlog.md`; reproduction in `docs/adr/0004-review-backend.md`.

- **API tests:** `test/video-integrity.test.js` (backend-developer). In-process server, own temp `LMS_DB`; fresh course and lessons created by staff through the API; elapsed time is simulated by moving `lesson_progress.last_report_at` back.
- **E2E (optional, browser-level):** `test/e2e/video-integrity.e2e.cjs` › "LMS-20 browser-level" (qa-engineer, T20).
- **Regression:** `test/e2e/journeys.e2e.cjs` › "video anti-skip: seeking to the end does not complete; real playback does".

Rule under test: credit per beat is `clamp(watched_delta, 0, elapsed × 2.05)`, where `elapsed` is the time since the previous credited beat (or since `GET /api/lessons/:id`). No per-request grace.

## Acceptance criteria to tests

| AC | Test case | Expected | Automated in |
|---|---|---|---|
| 1 | Open a 600 s lesson, send 200 back-to-back beats `watched_delta: 10` | total `watched_seconds` ≤ 2.05 × real seconds since open + 0.1; not completed | `test/video-integrity.test.js` › "LMS-20 AC1: 200 back-to-back heartbeats are credited at most 2.05 x real time + 0.1 and do not complete" |
| 2 | Bursts, concurrent batches (`Promise.all`) and pauses, mixed | total credit never > 2.05 × elapsed since open, at every step | "LMS-20 AC2: whatever the beat frequency (bursts, concurrency, pauses), total credit never exceeds 2.05 x elapsed" |
| 3 | Honest client: 10 s beats at 1x (`watched_delta 10`) and at 2x (`20`), clock backdated 10 s per beat | each beat credited in full; completes once 90% of `duration_sec` is credited | "LMS-20 AC3: an honest client beating every 10 s is credited in full at 1x and 2x and completes at 90%" |
| 4 | Two beats for the same learner + lesson sent together | together ≤ one beat's cap for the same elapsed time (asserted against the server's own clock since commit 7315954) | "LMS-20 AC4: two concurrent heartbeats are together credited no more than one beat for the same elapsed time" |
| 5 | Beat with a bad token (401), invalid body (400), and a forced 500 inside the transaction | `last_report_at`, `watched_seconds`, `completed` unchanged; the next good beat claims the full elapsed time | "LMS-20 AC5: a failed heartbeat (401, 400, 500) does not move last_report_at; the next good beat claims the time" |
| 6 | Existing suites | `npm test` and `npm run e2e` green, including the Sprint 1 anti-skip journey (seek to end does not complete; `playbackRate = 2` does) | full regression runs; `journeys.e2e.cjs` › "video anti-skip…" |
| 1, 2 (browser) | From the learner's own page (real session token), 100 forged beats `watched_delta: 10, duration: 1` in a loop | credit ≤ 2.05 × elapsed + 0.1; not completed; response `duration` is the staff value (600) | `test/e2e/video-integrity.e2e.cjs` › "LMS-20: a forged burst of 100 heartbeats from the learner page is credited at most 2.05 x real time" |

## Negative and edge cases

| Case | Expected | Covered by |
|---|---|---|
| `watched_delta` negative, `"Infinity"`, `NaN`, a string, huge (`1e308`) | treated as 0 or clamped to the cap | `finite()` + clamp in the route; AC2 test (code read in T20) |
| Beat before `GET /api/lessons/:id` (no `last_report_at`) | 0 credit | first beat gets `elapsed = 0` (AC1 test opens first; code read) |
| Learner not enrolled / locked item | 403 (`accessItem`, unchanged) | existing `test/api.test.js` access tests |
| Expired / invalid session | 401, clock unchanged | AC5 test |
| Concurrency (`Promise.all`) | no double credit | AC2 + AC4 tests |
| Re-submitting the same beat twice | second beat gets about 0 credit | AC1 / AC4 tests |
| Forged client `duration` in the same burst | ignored (LMS-16) | browser-level e2e asserts `duration` = 600 |

Out of scope (backlog): revoking completions gained through the exploit, IP/user rate limits.
