# Sprint 3: tech-lead code review (T28)

Reviewed: frozen snapshot **commit 6c38fc3** (branch sprint-3), baseline 1a2d951 (Sprint 2 head).
Method: `git archive 6c38fc3` extracted to a scratchpad; every command below ran there (temp DBs, ports 3997 and e2e ports), so concurrent edits could not affect it.
Delta since the snapshot (not covered): docs, one CSS rule, and one pending frontend change (hide the "Certificates" back link for signed-out visitors on the verify page).

## Verdict
Blocker 0, Major 0, Minor 3, Info 5. **Definition of Done #3 is met** (no open Blocker or Major).

## Test evidence
- `npm test` x5 on the snapshot: `# tests 295 # pass 295 # fail 0 # cancelled 0 # skipped 0` on all five runs (duration 18.7 to 23.3 s). No flake.
- `npm run e2e` x2 (after `npm ci` plus `npx playwright install chromium`): `# tests 104 # pass 104 # fail 0 # cancelled 0 # skipped 0` both runs; no "network guard" lines.
- Baseline tests unedited: `git diff --diff-filter=M --name-only 1a2d951..6c38fc3 -- test` lists only `test/e2e/helpers.cjs`, `journeys.e2e.cjs`, `video-integrity.e2e.cjs`. All three edits follow from LMS-42 (Google seed host removed, self-hosted clips, explicit stubs). The unit tests for LMS-7/8/9/10/11/16/20 and `test/enrollments.test.js` are untouched.
- Zero runtime dependencies: `git diff --stat 1a2d951..6c38fc3 -- package.json package-lock.json .github Dockerfile` is empty. Only the existing playwright devDependency.
- No timing-based tests: `grep -n "Date.now\|setTimeout\|sleep\|new Date()"` over the new test files returned nothing.
- m1 SQL guard still meaningful: `test/sql-scope.test.js:33-114` scans every `server/*.js`, so `paths.js` and `quiz-draw.js` are covered. `paths.js` uses literal SQL only, with sets bound as one JSON array through `json_each(?)` (paths.js validate, `SELECT id, published FROM courses WHERE id IN (SELECT value FROM json_each(?))`). `QUIZ_FIELDS.map(f => f+'=?')` is the allow-listed constant pattern. Planted-example test still passes.

## Per story (all "verified" claims come from probes run on the snapshot: /scratchpad/probe.mjs, probe2.mjs, mig.db)

**LMS-18.** Verified: reset-link created (201), `PUT /api/users/:id` with `password:'      '` gave 400 and the open reset row count stayed 1; a valid `password:'newpass1'` gave 200 and open resets went 1 to 0. The delete is inside the same `tx` as the password UPDATE (server.js, PUT /api/users).

**LMS-17/19/25.** Verified by probe: register with `123456` (number), `['abcdef']`, six spaces, `abc12` all 400. POST /api/users role `Admin`, `admin `, `['admin']`, `null`, `1`, `root` all 400; PUT role `null` 400. Check order in POST is required, email, password, role, then 409, all before `hashPassword` and any write. Reset: `passwordOk` runs before the tx so an invalid password leaves the token usable.

**LMS-22.** Route guard is `staff: pattern.startsWith('/admin/')` (app.js:97), applied in `router()`. All new admin views are under `/admin/`. Server-side checks are independent (see authorisation below).

**LMS-6.** Verified: `draw_count` 6, -1, 2.5, "3", null, true, [] all 400; 3 gives 200; learner PUT 403. Start returns 3 questions with keys `id,text,type,options,points` (no `correct`); a second start returns the identical draw; `GET /api/quizzes/:id` as learner contains no "correct". Submit with answers for all 5 questions: `max_points 3`, review length 3, stored answers keys 3 (undrawn dropped). BUG-6: answers `"x"`, `{a:1}`, `{1:'0'}`, `{1:[1.5]}`, `[1]` all 400 and the attempt stays open (`submitted_at null`). Malformed JSON to a nonexistent attempt returns 400 (body read first, as the PO flagged). Other learner submit 404. Double submit 400. `__proto__` key in answers gave 200 without effect. Concurrent start: `start` is synchronous after `accessItem` (server.js:536 onward), so no second open attempt can be created in one process.

**LMS-5a.** `assignment.{parseDue,checkAssignees,upsertEnrollment}` extraction compared line by line against the old POST /api/enrollments body: error order is identical (due, shape, unknown id, course lookup via the `beforeTeamCheck` hook, team 403); upsert SQL with flag 0 reduces to the old `due_date = excluded.due_date`. `tx` is re-entrant via `db.isTransaction` (db.js). Baseline `test/enrollments.test.js` passes unedited. A6 verified: assign with `2030-01-01`, reassign with null: path due and enrolment dues stay `2030-01-01`; an unrelated existing due (2026-12-31) is untouched.

**LMS-5b.** Verified: path certificate issued once (count 1 after repeated completion; 10 concurrent assigns gave 10x 200 and 2 assignment rows). Code format `P` plus 12 upper-case hex (e.g. `P4CF8E6976F9B`); course codes are 12 hex, so no collision. Verify endpoint: course code response unchanged (`code,issued_at,name,course_title`), path code returns `kind:'path'` and snapshot, lower-case input works, `' OR 1=1` gives 404. Snapshot survives: after deleting a course and the path, verify still returns the full snapshot and `GET /api/certificates` still lists it with `path_id null`. Cascade on user delete: `DELETE FROM users` leaves 0 path certificates. Failing step: with `CREATE TRIGGER boom BEFORE INSERT ON path_certificates ... RAISE(ABORT)`, completing the last lesson returned 500, and the whole completion rolled back (enrolment 0, not completed, no course certificate; other course still 100). After dropping the trigger the retry returned 200 and issued both certificates. So there is no corruption, but see m1.

**LMS-42.** Verified: clips 16.0, 61.0, 16.0, 16.0 s vs seeded `duration_sec` 15/60/15/15, so the 90% rule is reachable. `test/seed-hosts.test.js` and the e2e network guard pass.

**Migrations.** Built a Sprint-2 DB with `git show 1a2d951:server/db.js` (existing user, enrolment, open attempt), then loaded the new db.js twice: both runs list the four `path*` tables, `question_ids NULL` on the legacy attempt, `draw_count 0`, `PRAGMA foreign_key_check` returns 0 rows. Idempotent.

## Authorisation matrix (probe.mjs)
Learner: GET /api/paths empty, GET path 404 (not 403), POST/PUT/DELETE/assign/assignments all 403. Manager: POST/DELETE path 403; assign to a non-team user, to self or admin, or a mixed list 403 with no partial write (assignments stayed 0); assignments list scoped by `manager_id`. No token 401. Unknown or non-numeric id 404. Bad JSON body 400.

## Findings

**Minor**
- **m1 [Status: Accepted, atomic behaviour kept; recorded in ADR-0007 Consequences]. A path-certificate failure aborts the learner's lesson/quiz completion.** `recomputeProgress` calls `issuePathCertificates` (server.js:122) inside the caller's tx, so any throw rolls back the lesson completion and returns 500 (reproduced with the trigger). Atomic and recoverable, but one broken certificate row blocks course completion for that learner. Fix (owner backend-developer, optional this sprint): wrap the call in a savepoint plus try/catch that logs, or accept as documented in ADR-0007 section 6.
- **m2 [Status: In progress, fix being verified (backend Q1 server validation, frontend Q2 escaping)]. Unvalidated `pass_mark` on PUT /api/quizzes/:id feeds an HTML attribute unescaped.** server.js:484-491 stores `b.pass_mark` with no type check; public/app.js:1569 renders `value="${q.pass_mark}"` without `esc()`. Staff-only write and pre-existing in Sprint 2 (`1a2d951:public/app.js:1224`), but a staff-stored string breaks out of the attribute. Fix: validate numeric 0-100 server-side (like `draw_count`) and `esc()` or `Number()` at the sink. Owner backend-developer and frontend-developer.
- **m3 [Status: Accepted, cosmetic]. `GET /api/certificates` is no longer sorted by date across kinds.** server.js:596-598 returns all path certificates first, then courses. Cosmetic; the UI comment documents it. Fix: sort the merged list by `issued_at` DESC.

**Info**
- i1. `PUT /api/users/:id` ignores `email` silently (probe: 200, email unchanged). PO-flagged and intended; the UI hides it.
- i2. Submit reads the body before the attempt lookup, so malformed bodies get 400 even for missing or foreign attempts. No information leak; PO-flagged.
- i3. Deleting or unpublishing a course issues path certificates to assignees who finished the remaining published courses (`onCourseChanged`, paths.js:52). Matches the "published courses only" design; flag to the PO if undesired. Every course edit re-evaluates all assignees of that course's paths (cost grows with assignees).
- i4. Existing databases keep their old external seed video URLs; LMS-42 only changes fresh seeds.
- i5. Managers can list all paths org-wide (titles, course counts); needed to assign. Learners only see assigned paths.

## Checklist coverage
Bound parameters: every `db.prepare` in `paths.js`, `quiz-draw.js` (no db) and the server.js diff is literal SQL with `?`; guard test green. XSS: every `${...}` interpolation in the new UI diff is either `esc()`'d text or a server-numeric id/percentage, `toast()` uses `textContent` (app.js:53), certificate view escapes `name`, `path_title`, course titles and code. Races: Node handlers are synchronous after the body read, so concurrent assign/start/submit/completion serialise; path certificate is additionally guarded by `UNIQUE(user_id,path_id)` plus `INSERT OR IGNORE`.

## Cleanup
Servers started for probes were stopped by name (`pkill -f snap/server/server.js`, my own processes only). No edits to server/, public/, test/; nothing committed.
