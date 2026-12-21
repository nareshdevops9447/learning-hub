# LMS-16 test plan: Video completion must use only the staff-set duration

Owner: qa-engineer · Sprint 2 · Task T20 · Bug (Major). Source: LMS-16 criteria in `docs/scrum/backlog.md`; UX: `docs/design/LMS-16-duration-field.md`; PO decision: lessons with `duration_sec = 0` fail closed.

- **API tests (AC1–AC7):** `test/video-integrity.test.js` (backend-developer). In-process server, own temp `LMS_DB`. A legacy `duration_sec = 0` row is made by creating a valid lesson and zeroing it in the DB (the API refuses 0 now).
- **E2E tests (AC8–AC11):** `test/e2e/video-integrity.e2e.cjs` (qa-engineer, T20) via `startServer()` (free port, temp DB, stopped in `after`, parent-death watchdog). Playwright, no tracing; every test asserts no `pageerror`/console error and that no XSS payload ran. The fixture video (`test/e2e/fixtures/sample.mp4`, 16 s) is served for the seed video host. Legacy `duration_sec = 0` rows are made by editing the harness temp DB with `node:sqlite`.
- **Regression:** `test/e2e/journeys.e2e.cjs` › "video anti-skip…" (AC12).

## Acceptance criteria to tests (API)

| AC | Test case | Expected | Automated in `test/video-integrity.test.js` |
|---|---|---|---|
| 1 | `duration_sec = 100`; beats with client `duration` `1`, `0.5`, `"5"`, `-1`, `1e9`, none | response `duration` = 100, `lesson_progress.duration` = 100; completes at exactly 90 credited, not at 89.x | "LMS-16 AC1: any client duration is ignored; response and lesson_progress use duration_sec; completes at exactly 90" |
| 2 | Forged `1` and `1e9` by learner A, then learner B | `lessons.duration_sec` unchanged; B's outcome unaffected | "LMS-16 AC2: a heartbeat never writes lessons.duration_sec…" |
| 3 | `duration_sec = 0`, ADR reproduction `{position:30, duration:1, watched_delta:1}` | 200, `completed:false`, `just_completed:false`, `duration_required:true`; `last_position` 30; capped credit; course progress unchanged; `duration_required` false on a normal lesson | "LMS-16 AC3: on a duration_sec = 0 lesson the ADR reproduction is stored but cannot complete (duration_required)" |
| 4 | 54 s credited, staff set 60, one more beat → completes; 53 s → not | `just_completed:true` only at ≥ 54 | "LMS-16 AC4: once staff set duration_sec, time already credited counts on the next beat (54 of 60 completes, 53 does not)" |
| 5 | Create video (explicit `type: 'video'` and default type) with `duration_sec` missing, `0`, `-5`, `12.5`, `"60"`, `null`, `86401` | 400 `Video lessons need a duration (duration_sec > 0)`, nothing saved; `1` and `86400` accepted | "LMS-16 AC5: create refuses a video without a valid duration_sec; integers 1..86400 are accepted" |
| 5 | `PUT` with the same values; title-only `PUT` on a legacy 0 video; type change text → video | 400, row unchanged | "LMS-16 AC5: update validates the resulting row, including a title-only edit of a legacy zero-duration video" |
| 6 | Text/pdf lesson with `duration_sec` omitted, `0`, `90000` → 201; `-1`, `1.5`, `"5"`, `null` → 400 with the same message; `PUT` pdf `duration_sec: -1` → 400 | as stated | "LMS-16 AC6: non-video lessons accept an omitted or 0 duration_sec; any value sent must be a non-negative integer" |
| 7 | Learner `POST /api/modules/:id/lessons`, `PUT /api/lessons/:id` | 403 | "LMS-16 AC7: learners get 403 on lesson create and update" |

## Acceptance criteria to tests (E2E)

| AC | Test case | Expected | Test in `test/e2e/video-integrity.e2e.cjs` |
|---|---|---|---|
| 8 | `getByLabel('Duration')` visible, `aria-required="true"`; all editor fields found by label (`lfTitle`, `lfType`, `lfVideoUrl`, `lfAttachUrl`, `lfContent`); type `4:30` | hint "Will be saved as 270 seconds (4:30)."; POST body `duration_sec: 270` (integer, no raw `duration`); DB 270; "Lesson saved" toast. Edit pre-fills `4:30`; `1:04:30` → 3870; `86400` accepted | "AC8: a visible, required, labelled Duration field; "4:30" is saved as duration_sec 270, "1:04:30" as 3870" |
| 8 | Paste the fixture URL and leave the field | status "Filled in from the video…", value `0:16`; instructor changes to `0:17` → saved 17 | "AC8: changing the video URL pre-fills Duration from the probe; the saved value equals the field" |
| 8 | Upload the fixture file | `/uploads/…` URL, Duration `0:16`, saved 16 | "AC8: an upload that finishes pre-fills Duration from the probe" |
| 8 | Probe fails (unreachable host) after a successful probe; typed value then a failing probe; switch type to text | auto-filled value cleared, "Couldn't read the length…"; typed value kept; Duration hidden + disabled, text lesson saves | "AC8: a failed probe leaves the field empty for the instructor and never clears a typed value" |
| 8 | Edit a legacy video with `duration_sec = 0` | probe runs once on open, value `0:16`, save stores 16 | "AC8: editing a legacy video lesson with duration_sec 0 probes once on open" |
| 8 (BUG-4) | Type a value while a slow (2 s) probe runs | typed value kept, status "Kept the length you typed. The video reports 0:16.", saved 270 | "BUG-4: a value typed while a slow probe is running is kept…" |
| 9 | Client errors: empty, `abc`, `4:60`, `-5`, `12.5`, `0`, `0:00`, `86401`, `24:00:01`, a 400-digit value | inline message per UX table, `aria-invalid="true"`, `lfDurErr` first in `aria-describedby`, focus on Duration, **no request**, no toast; error clears on input | "AC9 (client): …are refused inline and send no request" |
| 9 | Real server 400 (request body rewritten in flight to `duration_sec: 0`) | message `Video lessons need a duration (duration_sec > 0)` inline with the same a11y pattern; no "Lesson saved" or any toast; values kept; Save re-enabled; nothing saved; a retry without the rewrite saves 270 | "AC9 (server): a 400 from the real server shows inline under Duration…" |
| 9 (robustness) | Double-click Add lesson | one POST, one lesson ("Saving…" state) | "AC9: double-clicking Add lesson sends one request (Saving… state)" |
| 10 | Learner opens a `duration_sec = 0` lesson (title contains an XSS payload) | `#durNotice` (`role="status"`, `.alert.warn`) with the exact text, once; status "Length not set", bar hidden; video plays at 2x, beat returns `duration_required:true`, `completed:false`, credit > 0; `lessons.duration_sec` stays 0; no toast | "AC10: a lesson with duration_sec 0 shows the notice on open…" |
| 10 | Lesson opened with 16 s, zeroed while watching, next beat | no notice before; notice after the `duration_required` beat; video keeps playing; no toast | "AC10: a heartbeat answering duration_required shows the notice mid-view…" |
| 10 (negative) | Normal lesson; a lesson completed before being zeroed | no notice | "AC10 negative: no notice for a normal lesson, nor for a duration_sec 0 lesson already completed" |
| 11 | 375 px light and dark: editor with an inline Duration error; learner notice | no horizontal scroll, field and notice inside the viewport, text colour differs from background; screenshots `lms16-editor-375-{light,dark}.png`, `lms16-notice-375-{light,dark}.png` in `$E2E_SHOTS` | "AC11: editor with an inline Duration error and the learner notice fit at 375px in light and dark" |
| 12 | Suites | `npm test` covers AC1–7, e2e covers AC8–11, anti-skip journey green | full regression |

## Other negative and edge cases

| Case | Covered by |
|---|---|
| Wrong role (learner) on lesson write routes | API AC7 |
| Not enrolled / locked lesson heartbeats | existing `accessItem` tests in `test/api.test.js` |
| Very large input (400-digit duration, `1e9` client duration) | e2e AC9 client test; API AC1/AC2 |
| Re-submitting twice | e2e AC9 double-click |
| XSS through lesson title in editor and learner page | e2e (`window.__xss` checked in every test) |

## Demo-seed data check (PO request)
Fresh seed (`server/db.js` into a temp `LMS_DB`), video lessons: 4 in total (ids 2, 3, 6 = 15 s; id 4 = 60 s). `duration_sec = 0`: **0**; `< 5`: **0**; `> 86400`: **0**. No clean-up needed for the seed.
