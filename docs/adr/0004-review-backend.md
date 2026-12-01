# ADR-0004 peer review: backend (heartbeat and anti-skip owner)

- **Reviewer:** backend-developer, Sprint 2 task T12, 2026-12-01
- **Reviewed:** `docs/adr/0004-third-party-video-lessons.md` (LMS-13 spike), sections (b), (c), (d) and the prerequisite bug
- **Code reviewed:** `server/server.js` `GET /api/lessons/:id`, `POST /api/lessons/:id/progress`, lesson create/update; `public/app.js` player heartbeat and `probeDuration`

## Verdict: agree with the direction, with one Critical concern

- **(b) Heartbeat reuse: agree.** The endpoint does not depend on the player, and no schema change is needed.
- **(c) Bypass analysis: concern (Critical).** The table says "Server cap holds? Yes" and the Consequences say "credit at most about 2.05x wall clock". That is not true today. The cap is `elapsed * 2.05 + 1` **per request**, so the 1 s grace is added again on every heartbeat. A client that sends heartbeats in a tight loop is credited about 1 s per request, whatever the wall-clock time. In the reproduction below, a 10-minute video was completed in 1.27 s. The spike prototype tested a single forged beat, so it did not hit this. The bug exists today for uploaded videos and does not depend on LMS-4. The fix is one expression (see Fix 1), and it should ship in the same prerequisite story as the duration fix.
- **(d) Trusted duration: agree, with one change.** Staff-set `duration_sec` is the right source of truth. I recommend that the server **ignores the client `duration` entirely** rather than keeping `max(client, duration_sec, lp.duration)`. The `max` lets a learner inflate their own stored `lesson_progress.duration`, for example to `1e9`. Nobody else is affected once the write-back is gone, but it corrupts that learner's `watched_pct` in reports and keeps a learner-controlled value in the completion maths. One staff value is simpler to test and explain.
- **Prerequisite bug: confirmed, and worse than described.** The write-back works in both directions. A forged **small** duration lets everyone complete the lesson at once. A forged **huge** duration means nobody can ever complete it. The ADR describes only the first case.

## Reproduction

The script was run in-process against a temp `LMS_DB` on the sprint-2 working tree. It is not committed. It creates a published, non-sequential course with three video lessons (two with `duration_sec = 0`, one with `600`) and enrols both seeded learners.

```
--- Bug 1: forged small duration on duration_sec=0 lesson
lesson before: 8 duration_sec = 0
learner1 forged beat (4 ms after open): 200 {"watched_seconds":1,"duration":1,"completed":true,"just_completed":true,"course_progress":{"progress":33,"completed":1,"total":3,"completed_at":null}}
lesson after (admin view): duration_sec = 1
learner2 honest-shaped 1s beat: 200 {"watched_seconds":1,"duration":1,"completed":true,"just_completed":true,"course_progress":{"progress":33,"completed":1,"total":3,"completed_at":null}}
--- Bug 1b: forged HUGE duration poisons lesson for everyone (denial of completion)
learner1 beat: 200 {"watched_seconds":0,"duration":1000000000,"completed":false,"just_completed":false,"course_progress":null}
lesson after: duration_sec = 1000000000
--- Bug 2: +1 s grace is per request, so rapid beats beat the 2.05x cap
completed after 538 beats
wall clock 1.27 s, credited 540.6 s (cap claimed ~2.05x => <= 3.6 s) {"completed":true,"duration":600}
```

## Proposed fix (prerequisite story, server side)

1. **Cap without per-request grace.** Use `delta = clamp(watched_delta, 0, elapsed * 2.05)`. The caps then add up across beats to at most `2.05 * total wall time` however often the client sends heartbeats. An honest client is not affected: it beats every 10 s, so at 1x playback it has about 2x headroom, and at 2x it has about 2.5% (0.25 s), which network jitter only rarely uses up. If it does, the learner is under-credited, which fails closed. The client re-adds `pending` when a beat fails and the server does not move `last_report_at` on a failed request, so no credit is lost on errors. Keep the read-modify-write in the handler synchronous, with no `await` between the `SELECT` and the upsert. That is what makes concurrent heartbeats safe today.
2. **Never write client data to `lessons`.** Delete the `UPDATE lessons SET duration_sec` write-back.
3. **Trusted duration is `lessons.duration_sec` only.** `duration = item.duration_sec`. `b.duration` is still accepted in the body for compatibility but is ignored. Store `lesson_progress.duration = item.duration_sec`, so the reports' `watched_pct` uses the staff value. Because `item.duration_sec` is read on every beat, a later staff correction takes effect at once.
4. **Lessons with `duration_sec = 0`: block completion, do not invent a floor.**
   - Heartbeats are still accepted (200), so resume (`last_position`) and capped watch time are kept. `completed` stays `false`, and the response adds `duration_required: true`.
   - When staff later set a duration, time already watched counts on the next beat. That is safe because it was capped by wall-clock time.
   - A 4xx on every beat was rejected: it would spam the learner with toasts, and resume data would be lost.
   - A server floor was rejected. Any fixed value is either too short (a 30-minute video completes after about 27 s of wall time at a 60 s floor) or impossible (a 15 s clip with a 60 s floor).
5. **Stop new zero-duration videos at write time.**
   - `POST /api/modules/:id/lessons` and `PUT /api/lessons/:id` return 400 `Video lessons need a duration (duration_sec > 0)` when the resulting row has `type = 'video'` and `duration_sec` is not an integer in `1..86400`.
   - `duration_sec` is validated for every type: a non-negative integer.
   - Legacy rows keep working through rule 4. Seed videos are already non-zero (15, 15, 60, 15).
6. **Existing data.** No migration is needed. Write-backs cannot be told apart from staff values. Suggest a one-off admin check for video lessons with `duration_sec < 5` or `> 86400`, and flag them to the PO and QA. Completions earned through the exploit also cannot be identified.

## Frontend impact (for frontend-developer, ux-designer)

- **Admin lesson editor:** add a visible, required **Duration** field for video lessons (seconds, or mm:ss converted to seconds). Pre-fill it from `probeDuration()` when the URL changes or an upload finishes, instead of probing silently on submit. If the probe fails (CORS, 8 s timeout, unsupported codec), the instructor types the value, and the server's 400 is shown inline. Under LMS-4 the same field is pre-filled from the vendor player's `getDuration()`. That is the ADR's design (d) with no extra server work.
- **Learner player:** when the lesson has `duration_sec = 0` or a beat returns `duration_required: true`, show a non-blocking notice: "This video can't be marked complete until your instructor sets its length." Drive the % bar from the server's `r.duration`, as it does today. Sending `duration` can stay; it is ignored.

## Tests I will add (`test/api.test.js` or a new `test/video-progress.test.js`)

- A forged small `duration` on a `duration_sec = 0` lesson does not complete it, and `lessons.duration_sec` stays 0.
- A forged huge `duration` does not change `lessons.duration_sec` or another learner's outcome.
- The burst attack: 200 rapid beats on a 600 s lesson credit at most `2.05 * wall + epsilon` and do not complete.
- A zero-duration lesson accepts beats, keeps `last_position`, returns `duration_required: true`, and completes on the next beat after staff set a duration that the stored watch time already covers.
- Create and update return 400 for a video with a missing, 0, negative or non-integer `duration_sec`. A learner gets 403 on both routes. A text lesson with 0 is still accepted.
- Honest path: beats spaced by simulated elapsed time (set `last_report_at` back, as the existing tests do) still complete at 90%.

## Requested ADR edits (tech lead)

- (c): change "Server cap holds? Yes" for the forged-client row to "Yes, after the prerequisite fix". Add the burst-heartbeat vector, and the "forged huge duration" case of the write-back bug.
- (d): change "keeps `max(client, duration_sec, lp.duration)`" to "uses `duration_sec` only; the client duration is ignored".
- Decision, prerequisite: add "remove the per-request +1 s grace from the heartbeat cap". The estimate is still about 2 points (server, tests and editor field), or 3 if the editor field is counted separately.
