# ADR-0005: Fail-closed video completion and related Sprint 2 behaviour decisions

- **Status:** Accepted by the stakeholder, 2026-12-22
- **Deciders:** stakeholder (acceptance), tech lead, product owner
- **Related:** `0004-third-party-video-lessons.md` (LMS-13 spike), `0004-review-backend.md` (backend peer review), backlog LMS-16 and LMS-20

## Context

The ADR-0004 backend review reproduced two exploits in video completion:

- The progress handler wrote the client-sent `duration` back to `lessons.duration_sec`. A forged small value let everyone complete a zero-duration lesson at once. A forged huge value made it impossible for anyone to complete it.
- The heartbeat cap added a 1 s grace per request. A tight loop of beats completed a 10-minute video in 1.27 s.

LMS-20 removed the per-request grace. LMS-16 made the staff-set duration the only trusted duration. This ADR records the behaviour decisions that came with them. The stakeholder accepted these on 2026-12-22. It also confirms that the burst-heartbeat fix named in ADR-0004 is implemented.

## Decisions

### 1. Video completion fails closed

- A video lesson with `duration_sec = 0` can never complete.
- `POST /api/lessons/:id/progress` still returns 200 for such a lesson. It stores `last_position` and the capped `watched_seconds`, keeps `completed: false` and adds `duration_required: true` (`server/server.js`, progress route).
- Staff must set `duration_sec` as an integer from 1 to 86400. `checkLesson()` enforces this on every create (`POST /api/modules/:id/lessons`) and every update (`PUT /api/lessons/:id`). The check runs on the resulting row, so a legacy video lesson with no duration needs a duration on its next edit, **even a title-only edit**. The error is 400 `Video lessons need a duration (duration_sec > 0)`.
- Non-video lessons accept any non-negative integer.
- Time already watched counts on the next beat after staff set a duration. That is safe because it was capped by wall-clock time.

Alternatives rejected:

| Alternative | Why rejected |
|---|---|
| Floor taken from the client-reported duration | The client controls it, which is the exploit itself. |
| Server-side default or floor (for example 60 s) | Any fixed value is wrong for some videos. A 30-minute video completes after about 27 s, and a 15 s clip can never reach a 60 s floor. |
| 4xx on every heartbeat for a zero-duration lesson | It spams the learner with error toasts and loses resume position and watch time. |

### 2. Completions already earned are not revoked

Completions earned before the fix through the burst-heartbeat or forged-duration exploits stay as they are.

- They cannot be identified reliably after the fact. A duration written back by a client looks the same as one entered by staff.
- Revoking by guess could remove legitimate completions and certificates.
- Consequence: some past completions and certificates may be unearned. The exposure is limited to the period before the fix.
- Optional manual audit: staff or an admin can list video lessons with `duration_sec < 5` or `> 86400`, and completions with a very short `watched_seconds` against the lesson length. They can then review any of them by hand. This is not automated and needs no migration.

### 3. `POST /api/enrollments` returns 400 for a non-existent user id

- The route returns 400 `Unknown user id: N` for any id that does not exist, including for managers. The check runs before any write, and a mixed list writes nothing.
- It does not return 403. A manager does not receive a scoped 403 for an unknown id.
- Trade-off: because ids are sequential, a manager can tell "does not exist" from "exists" for an id outside their team. This is a small information disclosure.
- Accepted because the risk is low: ids are not secret, since staff lists show them. A clear 400 also helps real users who mistype an id, and the same behaviour for all three roles is simpler to test.

### 4. Staff-entered duration is authoritative

The staff-entered `lessons.duration_sec` is the only duration used for completion. This is the stakeholder's answer to ADR-0004 question 3. The server ignores the client `duration`. `lesson_progress.duration` is stored from the staff value, and a later staff correction takes effect on the next beat.

## Consequences

- Positive: the forged-duration and burst-heartbeat exploits are closed, and the design is simple to test and explain.
- Negative: any legacy video lesson with no duration blocks completion, and so certificates for that course, until staff edit it. The "No length set" badge in the course builder (LMS-22) makes these lessons visible. The demo seed is clean, because all four videos have a duration.
- Negative: editing the title of a legacy lesson is refused until a duration is entered.
- Negative: past exploit completions remain (decision 2).
- Needs documenting: the README and the CHANGELOG state these three behaviour changes.
- The same rule applies to a third-party provider under LMS-4: the duration field is pre-filled from the provider player but is always staff-confirmed.

## Tests

- `/home/user/learning-hub/test/video-integrity.test.js` covers LMS-20 AC1 to AC5 (burst, any frequency, honest 1x and 2x, concurrent, failed beat) and LMS-16 AC1 to AC7 (fail-closed, `duration_required`, write-time validation).
- `/home/user/learning-hub/test/enrollments.test.js` covers T19 n1, the unknown or unsafe user id returning 400 with no write, for all roles.
- `/home/user/learning-hub/test/e2e/video-integrity.e2e.cjs` covers the LMS-16 UI (AC8 to AC11, including 375px light and dark) and the forged 100-beat burst from the learner page.
