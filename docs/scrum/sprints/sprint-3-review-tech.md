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

---

# Delta review (T28b): 6c38fc3..02c43a4

Reviewed: `git diff 6c38fc3..02c43a4 -- server public test` on `git archive 02c43a4` (scratchpad copy; probes, mutations and test runs there). Scope: Q1 quiz settings, startup data rewrite, Q3 URL validation, Q2 frontend escaping, BUG-7, new tests.

## Verdict
Blocker 0, Major 0, **Minor 2, Info 5**. No open Blocker or Major. **Definition of Done #3 is met for the delta.** The Sprint 3 m2 finding is fixed on the server and in the UI sinks and can be closed.

## Test evidence
- `npm test` x3: `# tests 312 # pass 312 # fail 0 # cancelled 0 # skipped 0` on all three runs.
- `npm run e2e` x1: `# tests 131 # pass 131 # fail 0 # cancelled 0 # skipped 0`.
- Baseline unit tests unedited: `git diff --diff-filter=M --name-only 1a2d951..02c43a4 -- test` lists only the three e2e files already reviewed (helpers, journeys, video-integrity). The delta adds files only.

## Q1 quiz settings (`quizSettings`, server.js:504; used by POST and PUT quizzes)
Verified by probe (urlprobe.mjs against a fresh DB):
- Exact messages: `Pass mark must be a whole number from 0 to 100`, `Max attempts must be a whole number from 0 to 1000`, `Time limit must be a whole number of minutes from 0 to 1440`, `Shuffle must be true or false`, `Title is required (200 characters at most)`, `Description must be at most 2000 characters`.
- No coercion: `pass_mark` `"70"`, `70.5`, `null`, `101` all 400; `70` and `max_attempts 1000` give 200; `shuffle "yes"` 400, `shuffle 1` 200; `title ""`/`null` and `description null` 400. POST with `pass_mark:null`, `max_attempts:-1`, `title:5`, `shuffle:2` all 400.
- All-or-nothing: PUT `{pass_mark:55, max_attempts:'x'}` gives 400 and the row is unchanged (`true` from the before/after comparison). Validation runs before the UPDATE (server.js:546-548).

## Startup data rewrite (db.js:165-168): acceptable, with one request
Test: Sprint-2 DB built with `git show 1a2d951:server/db.js`, 13 odd quiz rows, new db.js loaded twice.
- Idempotent: run 1 made 11 changes, run 2 `changes total 0`.
- No-op on valid rows: `ok`, `textnum` ('70','5','30' are already stored as integers by column affinity, so text-number rows survive intact), `real70` (70.0 is stored as integer 70), `edgehi` (100/1000/1440) and `edgelo` (0/0/0) were unchanged.
- It does rewrite: `70.5`, `'abc'`, `'0x10'`, negatives, `pass_mark 150`, `max_attempts 5000` and `1500`, `time_limit_min 1e9`. All of these are now invalid under the new API rules, so the rewrite makes stored data match what the API accepts.
- **n2 (Minor).** The rewrite is silent and can loosen a setting: `time_limit_min 1000000000` becomes 0 (no limit), and a legitimate `max_attempts 1500` becomes 3 (stricter). Fix (backend-developer, small): log the number of rows changed per column with `console.warn`, as LMS-10 does for emails (db.js:166-168). No schema or logic change needed.

## Q3 URL validation (`cleanUrl`, server.js:323)
Bypass probe on POST lesson `video_url` (all 400 unless noted): `javascript:`, `JaVaScRiPt:`, `java\tscript:`, `java%09script:`, `//evil.com/x`, `/\evil.com`, `\\evil`, `http:///x`, `http://u:p@h.com/x`, `http://h.com@evil.com/`, `/a b`, `data:`, `blob:`, `http://`, `http://ex ample.com`, 2100-character value, leading space, trailing U+2028, `file:///`, `/uploads/x"onerror="`, `http://a.com/?q='`, numbers, arrays, objects. Accepted: `https://ok.example/..`, `HTTPS://...`, `/uploads/..`, `/demo/..`, a 2048-character path, `null` and `''` (stored as null), IDN and punycode hosts, `http://[::1]/x`, `/%0d%0a` (stays percent-encoded; it is only ever used client-side, so no header injection).
- Thumbnail: `x');background:url(//e` on PUT and `javascript:1` on POST both 400.
- PUT semantics: title-only PUT keeps a legacy stored `javascript:alert(1)` (by design, documented in the code); `video_url:null` clears it. The UI sinks defend against such legacy rows (below).

## Q2 frontend helpers (public/app.js:6-14)
- `safeUrl` (app.js:8): parses with the browser `URL` parser against `location.href`, so tab/newline stripping, mixed case and leading whitespace (trimmed) all resolve to `javascript:` and are rejected; `data:`, `blob:` and others are rejected; only `http:`/`https:` pass. It returns the trimmed original string, which the browser parses the same way. Protocol-relative `//host` and `/\host` resolve to http(s) and pass (same as any external host; see i1).
- `cssUrl` (app.js:14): runs on a `safeUrl` result and percent-encodes `'`, `"`, `(`, `)`, `\` and all whitespace (including newlines); the thumb then also goes through `esc()`. Nothing left can end the `url('...')` string.
- `num` (app.js:6): non-finite values render as 0.
- Re-ran my grep for `${...}` in innerHTML templates not wrapped in `esc()/num()/safeUrl()/cssUrl()`: the remaining raw ones are server-computed integers and ids, hard-coded labels, `encodeURIComponent` hrefs, `say()` (textContent) and `toast()` (textContent). Notification title and sub are escaped at construction. `md()` escapes before building links. No raw staff-controlled string remains.
- BUG-7: `prefill` returns early without probing when `safeUrl(url)` is empty (app.js ~1487), and `probeDuration` rejects unsafe URLs (app.js ~1584). Verified in `xss-sinks.e2e.cjs`.

## Tests: do they fail without the fix (mutation in the scratchpad copy)?
| Mutation | Command | Result |
|---|---|---|
| baseline | `node --test test/url-validation.test.js test/quiz-settings.test.js` | `# pass 17 # fail 0` |
| `cleanUrl` returns its input | url-validation | `# pass 4 # fail 6` |
| `cleanUrl` character class removed | url-validation | `# pass 5 # fail 5` |
| PUT `quizSettings` disabled | quiz-settings | `# pass 3 # fail 4` |
| POST `quizSettings` disabled | quiz-settings | `# pass 6 # fail 1` |
| startup UPDATEs removed | quiz-settings | `# pass 6 # fail 1` |
| baseline xss-sinks e2e | `node --test --test-concurrency=1 test/e2e/xss-sinks.e2e.cjs` | `# pass 6 # fail 0` |
| `safeUrl` returns `s` | xss-sinks | `# pass 1 # fail 5` |
| `cssUrl` encoding removed | xss-sinks | `# pass 3 # fail 3` |
| `num` is identity | xss-sinks | `# pass 2 # fail 4` |
All mutations are caught; the tests are meaningful.

## Findings
**Minor**
- **n1. `position` is still unvalidated on PUT /api/quizzes/:id.** `QUIZ_FIELDS` includes `position` but `quizSettings` does not check it (server.js:504-533, merged at server.js:548). Probe: `position:"a"` returns 200 and stores text; `position:{}` returns 500 (bind error). Fix (backend-developer): `isIntIn(b.position, 0, 100000)` with a message such as `Position must be a whole number`.
- **n2.** Silent startup rewrite (see above), db.js:166-168. Fix: log changed-row counts.

**Info**
- i1. `cleanUrl` and `safeUrl` accept any external http(s) host by design ("External hosts are not blocked here"). The no-external-embeds gate (D2/D3, consent) is a separate Sprint 4 concern.
- i2. IDN/unicode hosts and IPv6 literals are accepted; harmless for `href`/`src`.
- i3. Legacy stored unsafe URLs are left in the database (PUT keeps them if the field is absent); the UI neutralises them. A one-off cleanup is optional.
- i4. The certificate page now makes one extra `GET /api/me` when a token is stored but `state.user` is not loaded, to decide whether to show the back link. Public page stays public on 401.
- i5. The delta's CSS adds one `#root > #view:has(> .certificate)` rule (fine, modern browsers only).
