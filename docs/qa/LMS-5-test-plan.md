# LMS-5a / LMS-5b test plan: Learning paths and the path certificate

Owner: qa-engineer · Sprint 3 · Task T0 (plan), T22 (5a e2e), T26 (5b e2e) · Design: **ADR-0007** (`docs/adr/0007-learning-paths.md`: schema §1, re-entrant `tx` §2, modules §3, API and messages §4, assignment §5, issuance §6); "Design notes (tech-lead)" under LMS-5a/5b in `docs/scrum/backlog.md`; UX: `docs/design/LMS-5-learning-paths.md`.

- **API tests:** `test/paths.test.js` (new, T18/T19, backend-developer B) for 5a AC1–AC6; `test/path-certificates.test.js` (new, T23) for 5b AC1–AC5, AC8. In-process server, own temp `LMS_DB`, fresh users and courses made through the API; DB reads with `DatabaseSync` for "nothing written" checks (row counts of `paths`, `path_courses`, `path_assignments`, `enrollments`, `path_certificates`).
- **E2E:** `test/e2e/learning-paths.e2e.cjs` (T22) for 5a AC7; `test/e2e/path-certificates.e2e.cjs` (T26) for 5b AC6. Harness `startServer()`, no page errors, XSS payloads in path, course and user names.
- **Baseline proof of the extraction (T19):** `test/enrollments.test.js` stays **unedited and green**.

Fixture: admin **A**, instructor **I**, manager **M** with direct reports **R1**, **R2**, another learner **X** (not M's report), inactive learner **Z** (M's report, `active = 0`); published courses **C1**, **C2**, **C3**, draft course **D**; each course has one text lesson (so a course completes with one `POST /api/lessons/:id/complete`) unless a case needs more.

## Permissions matrix (5a AC1, AC2, AC4, AC8)

| Route | admin | instructor | manager | learner | no token |
|---|---|---|---|---|---|
| `GET /api/paths` | all paths | all paths | all paths (to assign); own progress fields; `team` over direct reports | only own assigned paths; `team` null | 401 |
| `GET /api/paths/:id` | any (drafts shown with `published:false`) | any (drafts shown) | any; drafts hidden | only if assigned, else **404** | 401 |
| `POST /api/paths` | 201 | 201 | **403** | **403** | 401 |
| `PUT /api/paths/:id` | 200 | 200 | **403** | **403** | 401 |
| `DELETE /api/paths/:id` | 200 | 200 | **403** | **403** | 401 |
| `POST /api/paths/:id/assign` | anyone | anyone | **own direct reports only** (else 403 `You can only assign your own team`, nothing written) | **403** | 401 |
| `GET /api/paths/:id/assignments` | every assignee | every assignee | direct reports only | **403** | 401 |
| `GET /api/certificates` (5b) | own | own | own | own | 401 |
| `GET /api/certificates/verify/:code` (5b) | public | public | public | public | public (200/404) |

Automated: "LMS-5a AC8: permissions matrix <route> as <role>" (one subtest per cell, `test/paths.test.js`); 403 cells also assert that nothing was written. Unknown path id on every `:id` route → 404 `Path not found` ("LMS-5a: unknown path id is 404 on every route").

---

## LMS-5a acceptance criteria to tests (`test/paths.test.js`)

| AC | Test case | Expected | Automated test |
|---|---|---|---|
| 1 | Admin and instructor `POST /api/paths { title: "New hire onboarding", course_ids: [C3, C1, C2] }` | 201; response has the `GET /api/paths/:id` shape with courses in order C3, C1, C2, positions 1..3 | "LMS-5a AC1: staff create a path with courses in the given order" |
| 1 | Validation table (one subtest per row, each: 400, exact ADR §4 message, **row counts unchanged**): title missing / `""` / `"   "` / `5` → `Path title is required`; 121 chars → `Path title must be 120 characters or fewer` (120 accepted); description `5` → `Description must be text`; 2001 chars → `Description must be 2000 characters or fewer` (2000 accepted); `course_ids` missing / `{}` / `[]` → `Add at least one course to the path`; `["1"]`, `[1.5]`, `[0]`, `[-1]`, `[2**53]` → `course_ids must be an array of course ids`; 51 ids → `A path can have at most 50 courses`; `[C1, C1]` → `A course can appear only once in a path`; `[C1, 99999]` → `Unknown course id: 99999`; `[C1, D]` → `Only published courses can be added: D` | as stated | "LMS-5a AC1: <case> returns 400 <message> and saves nothing" |
| 1 | Order of checks: title blank + empty `course_ids` → title message; duplicate + unknown → duplicate message; unknown + unpublished → unknown message | first by ADR order | "LMS-5a AC1: several errors return the first by the documented order" |
| 1 | Manager and learner `POST` | 403, nothing saved | matrix |
| 2 | `PUT { title: "Renamed", course_ids: [C2, C1] }` | 200; title and order updated (C3 removed) | "LMS-5a AC2: PUT updates the title and the order" |
| 2 | Assignee R1 enrolled in C3 with progress; C3 removed from the path | R1's C3 enrolment, progress and due date unchanged | "LMS-5a AC2: removing a course from a path never deletes an enrolment" |
| 2 | `PUT` keeps a course that became a draft after it was added; `PUT` adding a **new** draft course | first 200; second 400 `Only published courses can be added: …` and nothing changed | "LMS-5a AC2: an existing draft may stay, a new draft may not be added" |
| 2 | `PUT` partial (`description` only) | other fields unchanged | "LMS-5a AC2: PUT is partial" |
| 2 | `DELETE` | 200 `{ ok: true }`; `path_courses` and `path_assignments` gone; **every enrolment unchanged** | "LMS-5a AC2: DELETE removes the path and assignments but never enrolments" |
| 2 | `PUT`/`DELETE` unknown id | 404 `Path not found` | "LMS-5a: unknown path id is 404 on every route" |
| 3 | Admin assigns path [C1, C2, C3] to `[R1, R2]` | 200 `{ ok: true, assigned: 2, enrolled: 6 }`; 6 enrolment rows; 2 `path_assignments` rows | "LMS-5a AC3: assigning enrols every user in every published course" |
| 3 | R1 already enrolled in C1 with progress 100 and due date D0 | C1 progress and `completed_at` kept | "LMS-5a AC3: an existing enrolment keeps its progress" |
| 3 (A6a) | Assign **without** `due_date` where R1 has C1 due D0 | R1's C1 keeps D0; new enrolments get `due_date` NULL; `path_assignments.due_date` NULL | "LMS-5a A6: no due date keeps existing course due dates" |
| 3 (A6b) | Assign **with** `due_date` X | every path course enrolment of R1 and R2 (existing and new) = X; `path_assignments.due_date` = X | "LMS-5a A6: a due date is set on every path course" |
| 3 (A6c) | After A6b, re-assign without a date; then with a new date Y | X kept everywhere; then Y everywhere | "LMS-5a A6: re-assigning without a date keeps X, with Y sets Y" |
| 3 (A6d) | Past date `2025-01-15`; today (UTC, from the server) | 200; courses show as overdue at once (notifications `overdue`) / today is due, not overdue | "LMS-5a A6: past dates are allowed and overdue at once" |
| 3 (LMS-11) | `due_date` `"2026-13-01"`, `"2026-02-30"`, `"2026/12/01"`, `20261201`, `true` | 400 `Due date must be a valid date (YYYY-MM-DD)`; nothing written for any user | "LMS-5a AC3: an invalid due date returns the LMS-11 400 and writes nothing" |
| 3 (shape) | `user_ids` `"45"`, `{}`, `[]`, `["x"]`, `[0]`, `[1.5]`, omitted | 400 `user_ids must be a non-empty array of user ids` (shared helper, BUG-3 rule) | "LMS-5a AC3: a malformed user_ids list returns the shared 400" |
| 3 (unknown) | `[R1, 99999]` | 400 `Unknown user id: 99999`; R1 not enrolled | "LMS-5a AC3: an unknown user id rejects the whole request" |
| 3 (team) | Manager M assigns `[R1]` → 200; `[R1, X]` → 403 `You can only assign your own team`, **R1 gets nothing** | as stated | "LMS-5a AC3: a manager may assign only their own team; a mixed list writes nothing" |
| 3 (order) | Assign: unknown path → 404 before a bad date; bad date before bad `user_ids`; bad `user_ids` before team 403; team 403 before `This path has no published courses` | per ADR §4 | "LMS-5a AC3: assign checks run in the documented order" |
| 3 (no published) | Every path course unpublished | 400 `This path has no published courses`; nothing written | "LMS-5a AC5: a path with no published courses cannot be assigned" |
| 3 (atomic) | Rollback: scratch-copy mutation throwing inside the assignment `tx` after the second user | 500; no enrolment, assignment or certificate for any user | scratch-copy mutation (QA, T22 report) |
| 3 (inactive) | Assign inactive Z | allowed (same as `POST /api/enrollments`) | "LMS-5a AC3: inactive users can be assigned, as with course assignment" |
| 4 | Learner R1 `GET /api/paths` | only R1's assigned paths; each with `progress`, `completed`, `course_count`, courses in order with R1's progress | "LMS-5a AC4: a learner lists only their own paths with progress" |
| 4 | R1 `GET /api/paths/:id` for a path not assigned to R1 | **404** (not 403; ids don't leak) | "LMS-5a AC4: an unassigned learner gets 404 for a path" |
| 4 | Manager `GET /api/paths/:id/assignments` | only R1, R2 (not X even if assigned by admin); each with `progress` and per-course progress | "LMS-5a AC4: a manager sees only direct reports in assignments" |
| 4 | Staff `/assignments` | everyone; learner → 403; unknown path → 404 | matrix |
| 4 | Manager `GET /api/paths` `team.{assigned, completed}` | counts over direct reports only | "LMS-5a AC4: team counts cover direct reports only" |
| 5 | Courses at 100%, 50%, 0% | `progress` 50 | "LMS-5a AC5: progress is the average of course progress" |
| 5 (rounding) | 33% and 34% (avg 33.5) | 34 (round half up, as `Math.round`); 0..100 integer | "LMS-5a AC5: progress rounds to a whole percent" |
| 5 (missing enrolment) | Course added to the path after assignment, user not enrolled | counts as 0 (no auto-enrol); re-assign enrols only the missing course | "LMS-5a AC5: an unenrolled course counts 0 and re-assign fills the gap" |
| 5 (unpublish) | Unpublish C3 (progress 0) after C1 100, C2 50 | `progress` 75; C3 gone from the learner's list; staff still see it with `published:false`; path still assignable (C3 not enrolled for new assignees) | "LMS-5a AC5: an unpublished course is left out of progress and the learner list" |
| 6 | Assign the same path to R1 twice (sequential and concurrent `Promise.all`) | both 200; one `path_assignments` row; one enrolment per course | "LMS-5a AC6: assigning twice is idempotent (also concurrently)" |
| 8 | `npm test` incl. `test/enrollments.test.js` unedited | green ×3 | orchestrator re-run |

### Security cases (5a)
| Case | Expected | Test |
|---|---|---|
| Manager reaches another team's data: `/assignments` and `team` counts | never include non-reports; the manager id is a bound parameter (LMS-8) | "LMS-5a AC4: a manager sees only direct reports in assignments" |
| SQL guard | `server/paths.js` has no `${…}` in SQL; ids passed via `json_each(?)` | baseline `test/sql-scope.test.js` "LMS-8 AC1: …" scans it automatically |
| Very large input: 50 courses × 200 users in one assign | 200 within a bounded time; 51 courses → 400 | "LMS-5a: a large assignment completes in one transaction" |
| XSS in path title/description, course and user names | e2e: rendered as text everywhere (`window.__xss` undefined) | T22 "LMS-5a security: HTML in names renders as text" |

## LMS-5a E2E (T22, `test/e2e/learning-paths.e2e.cjs`, AC7)
| Case | Test |
|---|---|
| Staff: create with labelled fields (`getByLabel('Title')`, `'Description (optional)'`, `'Add a course'`), add 3 courses, Move up/down and Remove by keyboard; focus rule (focus follows the moved item; disabled end button → the other move button; after Remove → next Remove or `#pfAdd`); `#pfLive` announces "{title} moved to position {p} of {n}." | "LMS-5a AC7: staff build and reorder a path with the keyboard" |
| Client errors: blank title "Enter a title for the path.", no courses "Add at least one course." (focus `#pfAdd`), inline with `aria-invalid`/`aria-describedby`, no request; server 400 shown as is | "LMS-5a AC7: path form errors are inline" |
| Edit, save ("Path saved"), delete with confirm ("Path deleted"; enrolments kept) | "LMS-5a AC7: edit and delete a path" |
| Assign learners: select + due date (past-date hint), "Assigned to 2 learners…" toast; Learners table updates; no-selection inline "Select at least one learner."; manager sees only reports | "LMS-5a AC7: staff and a manager assign a path" |
| Learner "My paths" with progress bars and course links; path page course list with status words | "LMS-5a AC7: a learner sees My paths with progress" |
| 375px light/dark for builder, path page and My paths; no sideways scroll; ↑/↓ ≥ 40×40 px | "LMS-5a AC7: paths screens at 375px in light and dark" |

---

## LMS-5b acceptance criteria to tests (`test/path-certificates.test.js`)

| AC | Test case | Expected | Automated test |
|---|---|---|---|
| 1 | R1 assigned [C1, C2, C3], completes C1 and C2, then the last lesson of C3 | exactly one `path_certificates` row (user, path); code matches `^P[0-9A-F]{12}$`; `issued_at` set; course certificate for C3 issued too | "LMS-5b AC1: completing the last course issues exactly one path certificate" |
| 1 (same tx) | **Scratch-copy mutation:** throw right after the `INSERT OR IGNORE INTO path_certificates` → the completing request returns 500 and the lesson completion, `enrollments.completed_at`, course certificate and path certificate are **all** absent | rollback proven | scratch-copy mutation (T23 + QA T26 report) |
| 1 (each trigger) | The last course completed via (a) lesson complete, (b) quiz submit, (c) video heartbeat | certificate issued in each case | "LMS-5b AC1: every completion route issues the path certificate" |
| 1 (re-entrant tx) | `tx(() => tx(fn))` runs `fn` once; an inner throw rolls back the outer writes | as ADR §2 | "LMS-5b: tx is re-entrant and an inner error rolls back the outer transaction" |
| 2 | Re-complete a course (new lesson added → 100% again), re-assign the path, `PUT` the path | still one row, same code | "LMS-5b AC2: re-completion and re-assignment never issue a second certificate" |
| 2 (concurrency) | Last two courses completed concurrently (`Promise.all`), and two concurrent assigns of an already-complete user | one row | "LMS-5b AC2: concurrent triggers issue one certificate" |
| 3 | R1 `GET /api/certificates` | course rows (existing fields unchanged + `kind: 'course'`) and path rows `{ kind: 'path', id, path_id, path_title, courses, code, issued_at }`; path rows first, each newest first | "LMS-5b AC3: the list merges course and path certificates with kind" |
| 3 | R2 and a manager | see only their own rows (never R1's) | "LMS-5b AC3: users see only their own certificates" |
| 4 | Verify a path code (no auth), also lower-case input | 200 `{ kind: 'path', code, issued_at, name, path_title, courses: [{id, title}] }`; no email, user id or other personal data | "LMS-5b AC4: verify returns the path snapshot for a path code" |
| 4 | Verify a course code | response **byte-identical** to the baseline shape `{ code, issued_at, name, course_title }` (same keys, same order, no `kind`) | "LMS-5b AC4: course certificate verification is unchanged byte for byte" |
| 4 | Unknown code, `P` + 12 non-hex, empty, very long code | 404 `Certificate not found` | "LMS-5b AC4: unknown codes return 404" |
| 5 | C3 unpublished after R1 completed C1, C2 | certificate issued on the unpublish (`onCourseChanged`); snapshot lists C1, C2 only | "LMS-5b AC5: unpublishing the last unfinished course issues the certificate" |
| 5 | C3 removed from the path (`PUT`) | issued in the path-update `tx` | "LMS-5b AC5: removing the last unfinished course issues the certificate" |
| 5 | C3 **deleted** (`DELETE /api/courses/C3`) | issued; snapshot without C3 | "LMS-5b AC5: deleting the last unfinished course issues the certificate" |
| 5 | Path whose every course is unpublished | never a certificate; progress 0 | "LMS-5b AC5: a path with no published courses never issues one" |
| 5 (no revoke) | After issue: re-publish C3, add a course, delete the path | certificate kept; verify still returns the snapshot | "LMS-5b: certificates are never revoked by later edits" |
| 8 (A7) | R2 already completed C1..C3; staff assign the path | certificate issued in the assignment `tx`, once | "LMS-5b AC8: assigning a path to someone already done issues it once" |
| 8 | X completed C1..C3 but has no assignment | no path certificate, ever (also after unpublish/remove triggers) | "LMS-5b AC8: no assignment, no path certificate" |
| 9 | Completion follows course completion (LMS-16 fail-closed video, ADR-0005) | a path containing a video lesson with `duration_sec = 0` never completes, so no certificate | "LMS-5b AC9: a path follows whatever completes a course" |

### Deleted path / course snapshot cases
| Case | Expected | Test |
|---|---|---|
| Path renamed after issue | verify and list show the **old** title (snapshot) | "LMS-5b snapshot: renaming the path does not change the certificate" |
| Course renamed / unpublished / deleted after issue | snapshot course list unchanged | "LMS-5b snapshot: course edits do not change the certificate" |
| Path deleted after issue | `path_id` NULL; list and verify still work with the snapshot | "LMS-5b snapshot: a deleted path's certificate still verifies" |
| Deleted path, then a new path with the same courses assigned | a second, separate certificate for the new path (different path) | same test (extra step) |
| User deleted | their path certificates are removed (FK cascade) → verify 404 (see Ambiguities) | "LMS-5b: deleting a user removes their path certificates" |

## LMS-5b E2E (T26, `test/e2e/path-certificates.e2e.cjs`, AC6)
| Case | Test |
|---|---|
| Certificates list: kind badges "Learning path" / "Course", path first | "LMS-5b AC6: the certificates list shows kind badges" |
| `#/certificate/:code` path variant: path title, `ul.cert-courses` list, code; also signed-out (public) | "LMS-5b AC6: the path certificate view and public verify page" |
| Path page banner "You completed this path. View your certificate" | "LMS-5b AC6: the path page shows the completion banner" |
| Unknown code: "Certificate not found" + "Check the code and try again." (no "case-sensitive") | "LMS-5b AC6: unknown code copy" |
| 375px light/dark of the certificate (padding rule under 480px), XSS in path/course titles rendered as text | "LMS-5b AC6: certificate at 375px in light and dark, escaped" |
| Existing course certificate journey | baseline `journeys.e2e.cjs` "certificate: …" stays green |

## Regression guard (baseline, must stay green and unedited)
- `test/enrollments.test.js` (all): "LMS-11 AC1/AC2 …", "LMS-11 AC2: the date is checked before the course lookup and the manager team check", "LMS-11 AC3 …", "LMS-11 AC4 …", "LMS-11 AC5 …", "LMS-11: learners still cannot assign (403)…", "BUG-3: …", "T19 n1: …" (proof the shared helper changed nothing).
- `test/sql-scope.test.js`: "LMS-8 AC1 …" (scans `server/paths.js`), "LMS-8 AC2/AC3/AC4" (manager scope).
- `test/api.test.js`: "full course journey: locking, video anti-skip, quiz grading, certificate", "reports: manager sees own team only".
- `test/notifications.test.js`: "HTTP AC6 …", "AC4: a manager sees team_overdue only for active direct reports…" (path due dates produce course-level items).
- `test/video-integrity.test.js`: "LMS-16 AC1…AC4", "LMS-20 AC1…AC5" (heartbeat completion path now hooks `recomputeProgress`).
- `test/users.test.js` / `test/auth.test.js`: LMS-7/9/10 (unchanged routes, guard against `tx` re-entrancy side effects).
- e2e: `journeys.e2e.cjs` "certificate: learner views the certificate, and its public verify page works signed-out", "quiz: …", "manager report: …"; `validation.e2e.cjs` "LMS-11 …".

## Ambiguities / flags
1. **Unassigned learner on a path page: 404 or 403?** ADR §4 says 404 (ids don't leak); the UX states table says 403 → "You don't have access to this path." Tests follow the ADR (404); UX copy needs reconciling (the 404 copy "This path no longer exists." would show instead).
2. **UX example message** "Course 7 is not published" differs from the ADR string `Only published courses can be added: 7`. The UI shows server text as is, so only the UX example is wrong; tests use the ADR string.
3. **5a AC5 "left out of … the list"** vs ADR "staff still see it as Draft". The plan applies "left out" to learners and managers only.
4. **`PUT /api/paths/:id`: 404 vs validation order** is not stated for `PUT`/`DELETE`; the plan assumes 404 first, as for `assign`.
5. **Rounding** of progress at .5 is not stated; the plan pins round half up (33.5 → 34).
6. **User deletion** cascades `path_certificates` (ADR schema), so a deleted learner's path certificate stops verifying, while course certificates follow their own FK. Confirm this is intended.
7. **AC1 "same transaction"** is only provable white-box: by review plus the scratch-copy mutation.
8. Assigning **inactive users** is allowed (ADR §5 follows `POST /api/enrollments`); not in the AC, pinned by a test.

## Sprint 2 retro rules applied to this plan
- "Green" is accepted only after the **orchestrator** re-runs `npm test` ×3 and `npm run e2e`.
- Timing assertions (`issued_at`, `assigned_at`, overdue at once) use the **server's clock** (stored values and the server's UTC "today"), never a test-side `Date.now()`.
- Mutation checks (assignment rollback, issuance rollback, `tx` re-entrancy) run **only in scratchpad copies** (`git archive` into the scratchpad), never in the working tree.
- Temp servers only in-process, through the e2e harness, or a shell with `trap 'kill $PID' EXIT`; no stray `server/server.js`.
- Baseline files (`test/enrollments.test.js` above all) are never edited to make these stories pass.
