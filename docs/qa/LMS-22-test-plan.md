# LMS-22 test plan: "No length set" badge in the course builder

Owner: qa-engineer · Sprint 3 · Task T0 (plan), T10 (e2e) · Design: "Design notes (tech-lead)" under LMS-22 in `docs/scrum/backlog.md` (frontend only, no API change); UX: `docs/design/LMS-22-no-length-badge.md`; builds on LMS-16 (`docs/qa/LMS-16-test-plan.md`).

- **E2E:** `test/e2e/no-length-badge.e2e.cjs` (new, T10, qa-engineer). Harness `startServer()` (free port, temp DB, parent-death watchdog), one Chromium per file, every test asserts no `pageerror`/console error and that no XSS payload ran (`window.__xss`). Toasts are recorded with a `MutationObserver` (as in `video-integrity.e2e.cjs`).
- **Data setup:** lessons are created by staff through the API with a valid `duration_sec`, then the legacy states are made by editing the harness temp DB with `node:sqlite` (`UPDATE lessons SET duration_sec = 0` / `NULL`), as allowed by AC4.
- **API:** no change, so no new API test. The rule depends on `GET /api/courses/:id` returning `type` and `duration_sec` for each lesson; one e2e asserts that contract from the page (`apiFromPage`).

Fixture course **C** (published), module **M1**: video **A** `duration_sec 0` (title contains an XSS payload), video **B** `270`, video **H** `3870` (1 h+), text **T**, PDF **P** (text and PDF also zeroed in the DB to prove they never get a badge), video **N** `NULL`. Module **M2**: video **Z** `0`.

## Acceptance criteria to tests

| AC | Test case | Expected | Test in `test/e2e/no-length-badge.e2e.cjs` |
|---|---|---|---|
| 1 | Admin opens `#/admin/course/C` | row A: meta `Video` + badge **No length set** (`getByText('No length set')` inside A's row), button **Set length** with accessible name `Set length for <A title>`, no **Edit**; row B: `Video · 4:30`, no badge, button **Edit** (`Edit <B title>`); row H: `Video · 1:04:30`; rows T and P: never a badge; row N (`NULL`): badge, same as 0 | "LMS-22 AC1: zero and null lengths show the badge and Set length; 4:30 and 1:04:30 show the length; text and PDF never" |
| 1 (summary) | Same page | `#noLengthSummary` reads **3 video lessons have no length.** Learners can't complete them until you set one. (A, N, Z) | same test |
| 1 (singular / none) | Course with exactly one zero lesson; course with none | **1 video lesson has no length.** Learners can't complete it until you set one.; no `#noLengthSummary` at all | "LMS-22 AC1: summary uses the singular, and is absent when nothing is missing" |
| 1 (instructor) | Same as admin, signed in as instructor | identical badges and summary | "LMS-22 AC1: instructors see the same badges" |
| 2 | Press **Set length** on A | lesson editor opens with focus on `getByLabel('Duration')`; type `4:30` (or accept the probe), **Save lesson** | badge on A gone, meta `Video · 4:30`, summary count drops to 2; **no full reload**: a `window.__marker` set before the click is still present after, and no `load` navigation was recorded | "LMS-22 AC2: Set length focuses Duration; saving removes the badge without a page reload" |
| 2 (last one) | Fix every affected lesson | `#noLengthSummary` disappears | "LMS-22 AC2: the summary disappears when the last length is set" |
| 3 (text) | Badge is text, not colour only | badge `innerText` is `No length set`; no icon-only or colour-only variant | in the AC1 test |
| 3 (contrast) | Compute contrast of `.badge.warn` text on its background (computed styles, WCAG formula) in light and dark | ≥ 4.5:1 in both (UX: 4.61 / 8.76) | "LMS-22 AC3: badge contrast is at least 4.5:1 in light and dark" |
| 3 (375px) | 375px, light and dark, long lesson title (120 chars) + badge + two buttons | `scrollWidth ≤ 375`; badge inside the viewport; buttons visible; screenshots `lms22-builder-375-{light,dark}.png` in `$E2E_SHOTS` | "LMS-22 AC3: no sideways scroll at 375px in light and dark" |
| 3 (learner) | Learner opens `#/admin/course/C` | existing staff-only handling (403 toast / no builder); no badge rendered | "LMS-22 AC3: a learner never sees the builder or the badge" |
| 4 | All of the above use a lesson set to `duration_sec = 0` in the temp DB | — | whole file |

## Negative, edge and security cases

| Case | Expected | Test |
|---|---|---|
| XSS in a lesson title (`<img src=x onerror="window.__xss=1">`) on an affected row | rendered as text, also inside `aria-label="Set length for …"` (attribute escaping); `window.__xss` undefined | in the AC1 test |
| Manager opens the builder | same staff-only handling as learner (no builder) | "LMS-22: a manager never sees the builder" |
| Cancel in the editor opened by **Set length** | focus returns to that row's **Set length** button (UX §6) | "LMS-22 UX: Cancel returns focus to Set length" |
| Save fails with a server 400 (body rewritten to `duration_sec: 0` with `page.route`, real server answers) | inline error under Duration (LMS-16 AC9); badge still there after Cancel | "LMS-22: a refused save leaves the badge in place" |
| Learner course outline (`#/course/C`) for the same lessons | no `No length set` text (the badge is staff-only; the learner gets the LMS-16 notice on the lesson page instead) | "LMS-22: the learner course outline shows no badge" |
| Lesson changed to another type (video → text) via the editor | badge gone (text lessons never show it) | in the AC2 test (extra step) |
| Contract | `apiFromPage('/api/courses/C')` lessons carry `type` and `duration_sec` for staff | in the AC1 test |

## Regression guard (baseline, must stay green and unedited)
- `test/e2e/video-integrity.e2e.cjs`: all "LMS-16 AC8…AC11" tests and "BUG-4: …" (the same lesson editor).
- `test/video-integrity.test.js`: "LMS-16 AC1…AC7", "LMS-20 AC1…AC5".
- `test/e2e/journeys.e2e.cjs`: "video anti-skip: …".

## Ambiguities / flags
1. **Learner outline.** AC3 only says a learner never sees the badge *in the builder*. `itemMeta()` is shared by the builder and the learner course outline, so a builder-only change could leak into the learner view. The plan asserts "no badge in the learner outline" (UX: builder only); PO to confirm if a learner hint is wanted instead.
2. **Non-integer legacy values** (e.g. `12.5` stored directly): the rule `!(duration_sec > 0)` shows no badge, and the server lets the lesson complete. Consistent, so not tested as a defect; noted only.
3. "Without a page reload" is not directly observable in the AC; the plan proves it with a window marker and the absence of a navigation event.

## Sprint 2 retro rules applied to this plan
- "Green" is accepted only after the **orchestrator** re-runs `npm test` ×3 and `npm run e2e`.
- No timing assertions here; any wait uses polling on page state, not fixed sleeps or a test-side clock.
- Mutation checks (for example: break the badge rule and confirm AC1 fails) run **only in scratchpad copies**, never in the working tree.
- Temp servers only through the e2e harness (watchdog + cleanup) or a shell with `trap 'kill $PID' EXIT`; no stray `server/server.js`.
- Existing e2e files are never edited to make this story pass.
