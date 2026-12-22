# ADR-0007: Learning paths and path certificates (data model, permissions, issuance)

- **Status:** Proposed (tech lead, Sprint 3 planning, 2026-12-22). It becomes Accepted when the stakeholder approves the Sprint 3 plan.
- **Deciders:** tech lead (design), product owner (the behaviour choices marked **PO** below), stakeholder (plan approval)
- **Related:** backlog LMS-5a, LMS-5b (assumptions A4–A7), UX spec `docs/design/LMS-5-learning-paths.md`, ADR-0005 (fail-closed video completion: a path follows whatever makes a course "complete", 5b AC9)

## Context

Staff want to group published courses into an ordered programme, assign it in one step, and track it as a whole. Learners who finish every course in the programme get a certificate. The existing pieces are:

- `enrollments`, with `UNIQUE (user_id, course_id)`.
- `POST /api/enrollments`, which holds the team rule, the LMS-11 due-date rule and the Sprint 2 unknown-user 400.
- `recomputeProgress`, which issues the course certificate at 100%.
- `certificates`, with `UNIQUE (user_id, course_id)`.
- The public `GET /api/certificates/verify/:code`.

Constraints:

- Zero runtime dependencies and bound parameters (LMS-8; the m1 guard scans every `server/*.js`).
- Server-side authorisation on every route.
- The rules of `POST /api/enrollments` must be **reused, not copied** (5a notes).
- None of the baseline behaviour may change (Sprint 3 baseline constraint).

## Decision

### 1. Data model (idempotent migrations in `server/db.js`, after the LMS-6 columns)

```sql
CREATE TABLE IF NOT EXISTS paths (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,                       -- 1..120 chars after trim (UX maxlength 120)
  description TEXT NOT NULL DEFAULT '',      -- optional, ≤ 2000 chars (UX "Description (optional)": kept)
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS path_courses (
  path_id INTEGER NOT NULL REFERENCES paths(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,  -- deleting a course drops it from every path
  position INTEGER NOT NULL,                                            -- 1..n, rewritten on every save
  PRIMARY KEY (path_id, course_id)                                      -- a course appears once per path
);
CREATE INDEX IF NOT EXISTS idx_path_courses_course ON path_courses(course_id);
CREATE TABLE IF NOT EXISTS path_assignments (
  id INTEGER PRIMARY KEY,
  path_id INTEGER NOT NULL REFERENCES paths(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  due_date TEXT,                                                        -- the last due date given on assignment, for display
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (path_id, user_id)                                             -- idempotent assignment (5a AC6)
);
CREATE INDEX IF NOT EXISTS idx_path_assignments_user ON path_assignments(user_id);
CREATE TABLE IF NOT EXISTS path_certificates (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  path_id INTEGER REFERENCES paths(id) ON DELETE SET NULL,              -- the certificate outlives the path
  path_title TEXT NOT NULL,                                             -- snapshot at issue time
  courses TEXT NOT NULL,                                                -- snapshot JSON [{ "id", "title" }] of the published courses covered
  code TEXT NOT NULL UNIQUE,
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, path_id)                                             -- issued once (5b AC2)
);
```

- **Path progress is computed when it is read and never stored** (same approach as ADR-0002 notifications). For a user and a path, take the path's **published** courses. Progress is `round(avg(COALESCE(enrollments.progress, 0)))` over them. A course the user is not enrolled in counts as 0. The path is **complete** when there is at least one published course and every published course has `enrollments.completed_at IS NOT NULL`. A path with no published courses has progress 0 and is never complete (5b AC5). This keeps a single source of truth (`enrollments`), and there is no extra state to fall out of sync.
- **A separate `path_certificates` table** rather than reusing `certificates`, because `certificates.course_id` is `NOT NULL` with `UNIQUE (user_id, course_id)` (5b notes). The title and course snapshot let the verify page still say what was certified after a path is edited or deleted, or a course is renamed.
- **Code format:** `'P' + crypto.randomBytes(6).toString('hex').toUpperCase()` (13 characters, for example `P3FA91C0B7D2E`). Course codes are 12 hex characters with no `P`, so the two never collide and verify can tell them apart. Verify upper-cases its input as today, so **codes are not case-sensitive**. The UX copy "Codes are case-sensitive" must change to "Check the code and try again." (frontend task note).

### 2. `tx()` becomes re-entrant

Path certificates are issued inside `recomputeProgress`, and assignment calls `recomputeProgress` inside its own transaction. So `tx(fn)` in `server/db.js` becomes `if (db.isTransaction) return fn();` followed by the existing BEGIN/COMMIT/ROLLBACK. `DatabaseSync#isTransaction` is available on our Node: `node -e` on v22.23.5 prints `'isTransaction' in db === true`. An inner throw still propagates and rolls back the whole outer transaction, which is the semantics we want. No existing caller nests today, so nothing else changes.

### 3. Module boundaries

- **`server/paths.js` (new)** holds every path route and the issuance logic.
  - It imports `db` and `tx` from `./db.js` and receives the HTTP helpers through `mountPaths({ route, auth, roles, fail, send, readJson, isStaff, assignment, recomputeProgress })`, which avoids a circular import.
  - It exports `mountPaths`, `issuePathCertificates(userId, courseId?)`, `onCourseChanged(courseId)`, `listPathCertificates(userId)` and `verifyPathCertificate(code)`.
  - It writes literal SQL only. Sets of ids are passed as `WHERE id IN (SELECT value FROM json_each(?))` with `JSON.stringify(ids)` bound. There is no `${…}` in SQL, because the m1 allow-list has no entry for this file.
- **`server/server.js`** keeps one wiring call, `mountPaths({...})`, plus these hooks (5b):
  - `issuePathCertificates(userId, courseId)` at the end of `recomputeProgress` when `pct === 100`.
  - `onCourseChanged(c.id)` after `PUT /api/courses/:id` (when `published` changed) and after `DELETE /api/courses/:id`.
  - The certificate list and verify routes merge in the path rows.
- **Shared assignment helper (reused, not copied).** The body of `POST /api/enrollments` is split into `assignment.checkAssignees(actor, user_ids)` (shape → 400, unknown ids → 400 `Unknown user id: …`, manager team → 403), `assignment.parseDue(due_date)` (LMS-11 → 400) and `assignment.upsertEnrollment(userId, courseId, actorId, due, { keepDueWhenNull })` (no transaction of its own). `POST /api/enrollments` calls them in the same order with the same messages, and its baseline tests (`test/enrollments.test.js`) are not edited.

### 4. API (all JSON; every route behind `auth` or `roles`; unknown path → 404 `Path not found`)

| Method, path | Who | Behaviour |
|---|---|---|
| `GET /api/paths` | any signed-in user | Staff and managers: every path (managers need them to assign). Learners: only paths assigned to them. Each item: `{ id, title, description, course_count, assigned, progress, completed, due_date, certificate_code, team }`. `course_count` counts published courses. `progress`, `completed` and `due_date` are the caller's own and are `null` if the caller is not assigned. `certificate_code` is set once issued (5b). `team` is `{ assigned, completed }` over the caller's direct reports (managers) or all assignees (staff), and is `null` for learners. |
| `GET /api/paths/:id` | staff and managers: any path; others: only if assigned (otherwise 404, not 403, so ids don't leak) | `{ …the list fields, courses: [{ id, title, position, published, enrolled, progress, completed_at, due_date }] }` in path order. **Unpublished courses are shown only to staff** (`published: false`, "Draft" badge). |
| `POST /api/paths` | admin, instructor | Body `{ title, description?, course_ids }` → 201 with the `GET /api/paths/:id` shape. |
| `PUT /api/paths/:id` | admin, instructor | Partial: `title`, `description`, `course_ids` (the full new order). The path and its courses are replaced in one `tx`. Removing a course never deletes an enrolment (AC2). Then `issuePathCertificates` runs for every assignee (5b AC5: removing the last unfinished course completes the path). |
| `DELETE /api/paths/:id` | admin, instructor | Deletes the path. `path_courses` and `path_assignments` cascade. Enrolments are untouched. Issued `path_certificates` stay (`path_id` → NULL) and still verify. → `{ ok: true }` |
| `POST /api/paths/:id/assign` | admin, instructor, manager (own direct reports only) | Body `{ user_ids, due_date? }` → `{ ok: true, assigned, enrolled }`. Details below. |
| `GET /api/paths/:id/assignments` | staff: every assignee; manager: direct reports only; learner: 403 | `[{ user_id, name, email, assigned_at, due_date, progress, completed, courses: [{ course_id, progress, completed_at }] }]` over published courses (5a AC4). |
| `GET /api/certificates` (changed, 5b) | any | Existing course rows plus `kind: 'course'` (existing fields unchanged), followed by path rows `{ kind: 'path', id, path_id, path_title, courses: [{ id, title }], code, issued_at }`. Path rows come first, then course rows, each newest first. Own rows only. |
| `GET /api/certificates/verify/:code` (changed, 5b) | public | Course codes: the response is unchanged byte for byte. Path codes: `{ kind: 'path', code, issued_at, name, path_title, courses: [{ id, title }] }` from the snapshot. Unknown code → 404 `Certificate not found` (unchanged). |

**Validation messages (400; checked in this order; nothing written on any 400):**
- `POST` and `PUT` path:
  - title missing, blank or not a string → `Path title is required`; over 120 characters → `Path title must be 120 characters or fewer`.
  - description not a string → `Description must be text`; over 2000 characters → `Description must be 2000 characters or fewer`.
  - `course_ids` not an array or empty → `Add at least one course to the path`; any element not a positive safe integer → `course_ids must be an array of course ids`; more than 50 → `A path can have at most 50 courses`.
  - duplicate → `A course can appear only once in a path`.
  - unknown → `Unknown course id: 7, 9`.
  - unpublished → `Only published courses can be added: 7`. On `PUT`, a course that is **already** in the path may stay even though it is now unpublished; only newly added courses must be published.
- `assign`: path 404 → due date (the LMS-11 message, from the shared helper) → `user_ids` shape and unknown ids (the shared helper's messages) → manager team 403 `You can only assign your own team` → `This path has no published courses` (400).

### 5. Assignment semantics (5a AC3, AC6; A6)

- Assignment runs in **one `tx`**: for each user and each **published** path course, `upsertEnrollment`; then `INSERT … ON CONFLICT(path_id, user_id) DO UPDATE SET due_date = COALESCE(excluded.due_date, path_assignments.due_date)`; then `recomputeProgress` for each new enrolment; then `issuePathCertificates(user)` (5b AC8 / A7). A rejected request writes nothing for any user.
- **Due dates (A6, accepted by the PO on 2026-12-22).**
  - With a `due_date`, every path course enrolment gets that date, as `POST /api/enrollments` does.
  - **Without** one, existing enrolments **keep** their due date (`keepDueWhenNull`) and new enrolments get none. `POST /api/enrollments` overwrites the date with NULL in that case, but A6 says assigning a path never removes or reduces anything.
- **Unpublished courses** in the path are not enrolled. If one is published again later, it counts again (it shows as 0% until the user enrols or the path is re-assigned).
- **A course added to a path later does not auto-enrol existing assignees** (decision, kept small).
  - It counts as 0% for them until they self-enrol from the path page (the existing `POST /api/courses/:id/enroll`) or staff re-assign the path. Re-assigning is idempotent and enrols only the missing courses.
  - *Rejected:* auto-enrolling every assignee on `PUT`. That is a fan-out write on an edit screen, with no due date to apply and no manager scope. It can be a later story.
- Assigning an inactive user follows `POST /api/enrollments` (allowed). Manager scope: managers assign to, and see assignments of, only users with `users.manager_id = ?` (the caller's id, bound as a parameter, LMS-8).

### 6. Path certificate issuance (5b)

`issuePathCertificates(userId, courseId?)` does the following, with no transaction of its own (it always runs inside the caller's):
1. For each path that is **assigned** to the user (and contains `courseId`, if given) with no certificate yet, compute "complete" as in §1.
2. If complete, `INSERT OR IGNORE INTO path_certificates (user_id, path_id, path_title, courses, code) VALUES (?,?,?,?,?)`.

The `UNIQUE (user_id, path_id)` constraint plus `INSERT OR IGNORE` makes it idempotent under re-completion and re-assignment (AC2). A learner without an assignment never gets one (AC8).

It is triggered by:

| Trigger | Where | Same transaction as |
|---|---|---|
| A course reaches 100% | end of `recomputeProgress` (server.js), when `pct === 100` | the completing write. Heartbeat: already a `tx`. Quiz submit: wrapped by LMS-6. `POST /api/lessons/:id/complete`: wrapped by 5b. |
| Assignment | `POST /api/paths/:id/assign` | the assignment `tx` (A7) |
| A course removed from a path | `PUT /api/paths/:id` | the path update `tx` |
| A course unpublished or deleted | `onCourseChanged(courseId)` after `PUT`/`DELETE /api/courses/:id` | its own `tx` (those routes have none today) |

Certificates are **never revoked** (5b out of scope; ADR-0005 decision 2 applies too): unpublishing, re-publishing, removing a course or deleting the path leaves an issued certificate as it is.

### 7. Rejected alternatives

- **Storing path progress in `path_assignments`:** every course progress change would have to update it, so it could drift, and the stored value would add nothing over computing it.
- **Reusing `certificates` with a nullable `course_id` plus a `path_id`:** this needs a table rebuild in SQLite (the `NOT NULL` cannot be dropped with `ALTER`), and the course certificate rules and queries would become two-faced.
- **Locking path courses in order:** out of scope (5a notes); the order is a recommendation.

## Consequences

- **Positive:**
  - One source of truth for progress (`enrollments`).
  - Certificates stay valid and verifiable after edits.
  - The enrolment rules are shared, so the team rule, the due-date rule and the unknown-id rule cannot diverge.
  - The path code lives in one module.
  - `tx` re-entrancy makes "same transaction as the completion" easy to keep correct.
- **Negative / risks:**
  - Read-time progress is one query per path per user. That is fine at our scale (tens of paths, hundreds of users). If it becomes slow, add an index or cache; no schema change is needed.
  - `recomputeProgress` gains a hook, so every course completion pays one extra query (paths assigned to the user that contain the course).
  - The assignment fan-out (users × courses) runs in one synchronous `tx`; cap it with the existing body limit plus `course_ids ≤ 50`.
  - The `keepDueWhenNull` difference from `POST /api/enrollments` must be documented in the README.
- **Follow-ups (not Sprint 3):** auto-enrol on course added, a path due date per course, path notifications, revocation, PDF.
- **Atomic completion (review m1, decided 2026-12-22).** Path-certificate issuance runs inside the learner's completion transaction and has no savepoint. If the insert throws, the whole lesson/quiz completion rolls back and the request returns 500 (consistency over availability; no course or path certificate is ever half-issued). Operator recovery: the 500 is logged by the server's catch-all (`console.error` of the original error, naming the failing `path_certificates` statement); fix the cause (for example a corrupt row or a DB trigger/constraint), then the learner simply retries the same action. Nothing is lost or duplicated, because the retry re-runs the completion and issuance is idempotent (`INSERT OR IGNORE`, UNIQUE (user_id, path_id)).

## Tests (owners per `docs/scrum/sprints/sprint-3-tasks.md`)

- `test/paths.test.js` (5a AC1–AC6):
  - 403 for learners and managers on the builder routes.
  - The manager team rule on `assign`.
  - Idempotent `assign`.
  - Due dates, both A6 cases:
    - **(a) without `due_date`:** a user already enrolled in a path course with due date D keeps D after assignment, and a newly created enrolment has `due_date` NULL.
    - **(b) with `due_date` X:** every path course enrolment of each user, existing or new, has X, and `path_assignments.due_date` = X.
    - **Re-assigning:** without a date after (b), X is kept; with a new date Y, Y is set everywhere.
    - **Invalid date:** 400 with the LMS-11 message, and nothing written.
  - An unpublished course excluded from progress.
  - `DELETE` keeps enrolments.
- `test/path-certificates.test.js` (5b AC1–AC5, AC8):
  - Issued once.
  - Issued in the same `tx`: a mutation in a scratch copy that throws after the insert leaves no row.
  - Issued at assignment.
  - Issued by removing a course or unpublishing one.
  - `GET /api/certificates` merge.
  - verify for path codes, course codes (unchanged) and 404.
  - The re-entrant `tx` unit test.
- e2e: `test/e2e/learning-paths.e2e.cjs` and `test/e2e/path-certificates.e2e.cjs` (QA).
- The m1 SQL guard scans `server/paths.js` automatically.
