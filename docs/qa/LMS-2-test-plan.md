# LMS-2 test plan: Browser end-to-end regression suite

Owner: qa-engineer · Sprint 1 · Task T4 · Design: backlog "Design notes (tech-lead)", ADR-0001

## Scope and set-up
- Runner: `npm run e2e` = `node --test --test-concurrency=1 test/e2e/*.e2e.cjs` (CommonJS, so `require('playwright')` resolves through the global `NODE_PATH`; no `npm install`). Tracing is never started.
- Harness: `test/e2e/helpers.cjs`
  - `startServer()`: free port from `net.createServer().listen(0)`, `fs.mkdtempSync` dir, `LMS_DB=<tmp>/e2e.db`, waits for `GET /api/health` 200 (falls back to any answer from `/api/me` if health is 404); `stop()` kills the child and removes the tmp dir.
  - `newPage(browser, base)`: fresh context per actor, `pageerror` + `console.error` collectors, auto-accepts `confirm()` dialogs, routes external hosts.
  - `routeExternal()`: `commondatastorage.googleapis.com/**` is fulfilled from `test/e2e/fixtures/sample.mp4` (16 s, 160x120, 10 fps, H.264 baseline, ~25 KB, made with `/usr/bin/ffmpeg -f lavfi -i testsrc=size=160x120:rate=10:duration=16 -c:v libx264 -profile:v baseline -pix_fmt yuv420p -crf 35 -movflags +faststart -an`), with HTTP Range (206) support so the player can seek. Every other non-local request is aborted (offline-safe).
  - `login(page, email, pw)` selects `#authForm [name=email|password]` and submits with Enter (no dependency on visible copy, which LMS-7 changes); `loginAs(page, role)`; `apiFromPage()`; `waitUntil()` polling; `assertNoPageErrors()`.
- Data: seeded demo users and courses on a fresh DB. Journeys in `test/e2e/journeys.e2e.cjs` run in order and build on each other's state.

## AC mapping

| AC | Test case | Automated in | Notes |
|---|---|---|---|
| 1 login per role | admin, instructor, manager, learner each sign in through the form; userbox shows name and role; role-specific nav (Course builder only for staff, Progress reports + "My team" for manager, none for learner); Sign out returns to the form | journeys: `login per role…` | Negative: wrong password shows `#err .alert`, no session |
| 1 enrol | Lina (not enrolled in "Effective Communication") opens it from the catalog, clicks Enroll now; card shows 0% complete; API has enrollment; course appears in My learning | `enrol: …` | |
| 1 text lesson | Leo opens "Giving feedback (SBI model)", clicks Mark as complete; button disappears, outline % > 0; API item `completed` | `text lesson: …` | Also: sequential course 1 shows exactly one unlocked item and locked items |
| 1 video anti-skip | Fixture served by interception. (a) play, scrub to end, `ended` heartbeat returns `completed:false`, `watched_seconds < 90%`, badge still "Watch 90% to complete", outline not completed. (b) seek to 0, `playbackRate = 2`, play; a heartbeat returns `just_completed:true`; badge "Completed"; outline item completed (polled) | `video anti-skip: …` | ~8 s real playback; 2x is inside the server cap (2.05x) |
| 1 pass a quiz | Leo starts "Communication Quiz", answers all questions correctly (single + multiple), submits; "Passed", 100%, course progress 100% | `quiz: …` | Integrity: `GET /api/quizzes/3` as learner has no `correct` field |
| 1 certificate | Certificates list → card → certificate shows "Certificate of Completion", learner name, course; the same URL opens signed-out (public verify) | `certificate: …` | |
| 1 manager report | Manager dashboard shows "My team" with Leo; Progress reports → course → Leo row 100%, Lina row 0%; drill-down to Leo's transcript | `manager report: …` | |
| 1 appraisal flow | Leo rates all competencies, comments, submits → "Manager review", self form locked. Manager rates, comments, goals, Save draft. Leo reloads: no manager column / feedback, API `manager_ratings` and `overall_rating` null. Manager completes (confirm) → "Completed", overall 3 / 5. Leo sees overall, acknowledges → "Acknowledged" | `appraisal flow: …` | Found BUG-1 (list endpoint leaks draft overall rating) |
| 2 page errors fail the suite | every test ends with `assertNoPageErrors`; meta-test proves the collector catches a thrown error and a `console.error` | `AC2: the harness collector…` | Only exception: the expected 401 resource-load console message in the wrong-password case is filtered explicitly |
| 3 own server, temp DB, non-default port, never `data.db` | port ≠ 3000, `LMS_DB` under `os.tmpdir()`, temp DB exists; repo `data.db` size+mtime (or absence) unchanged after the run; tmp dir removed on stop | `AC3: …` (first and last test) | Suite never uploads files, so repo `uploads/` is not written |

## Negative / edge cases covered
- Wrong password, locked sequential items, skip-to-end video, no answer leak to learners, signed-out certificate verification, employee cannot see manager draft.

## Not covered here (later tasks)
- LMS-7 UI (AC15–17): `test/e2e/auth.e2e.cjs` (T10).
- LMS-3 UI (AC7–8): `test/e2e/notifications.e2e.cjs` (T11).
- Quiz time limit / attempt limit in the browser (covered at API level in `test/api.test.js`).

## Results (Sprint 1, G1)
- `npm run e2e`: 11/11 pass, ~15–18 s locally, 3 consecutive green runs.
- `npm test`: 44/44 pass.
