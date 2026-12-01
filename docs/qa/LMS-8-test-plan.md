# LMS-8 test plan: Bind the manager scope as a SQL parameter (dashboard and course report)

Owner: qa-engineer · Sprint 2 · Task T4 · Design: "Design notes (tech-lead)" under LMS-8 in `docs/scrum/backlog.md`

Tests live in **`test/sql-scope.test.js`** (new, T1, backend-developer): one static source check plus API scope tests, in-process server with its own temp `LMS_DB`. Data setup uses fresh users via `POST /api/users` (admin token): manager **M** (role `manager`), report **R** (`role:'learner', manager_id:M`), non-report **N** (`role:'learner'`, no manager or another fresh manager **M2**), a fresh instructor **I**, and one course (seeded published course or one created by the admin). Admin enrols R and N with `POST /api/enrollments`.

Note: the seeded DB also contains learners (some reporting to the seeded manager). Assertions must be on the presence/absence of R and N by id, not on exact list lengths, except where noted.

## Acceptance criteria to tests

| AC | Test case | Expected | Automated in `test/sql-scope.test.js` |
|---|---|---|---|
| 1 | Read every `server/*.js` with `fs` (glob the directory, do not hard-code file names) | no match for `/'\s*\+\s*Number\(/`; no match for `/manager_id = '\s*\+/` | "LMS-8 AC1: no SQL is built by concatenating a value" |
| 1 (guard) | The test must fail on the current (pre-fix) source | Assert inside the test that both regexes match a string-literal copy of the old line (`"'WHERE u.manager_id = ' + Number(u.id)"`), so the guard is proven to bite without editing source | "LMS-8 AC1: the guard regex catches the old pattern" |
| 1 (pos) | The two sites use `?` with the id bound | Source contains `u.manager_id = ?` in both the dashboard and the report query (weak check; behaviour is proven by AC2-AC4) | part of AC1 test (optional) |
| 2 | M calls `GET /api/dashboard` | `team` contains R's id, not N's id | "LMS-8 AC2: manager dashboard team is scoped to direct reports" |
| 2 (edge) | M2 (fresh manager with **no** reports) calls `GET /api/dashboard` | `team` is **empty** (`[]`). Guards against the scope collapsing to "no WHERE" and leaking every learner | "LMS-8 AC2: manager with no reports sees an empty team" |
| 3 | M calls `GET /api/reports/courses/:id` | `learners` contains R, not N | "LMS-8 AC3: manager course report is scoped to direct reports" |
| 3 (edge) | M2 calls the same report | `learners` is empty | "LMS-8 AC3: manager with no reports sees no learners" |
| 4 | Admin calls both routes | `team` and `learners` contain R **and** N | "LMS-8 AC4: admin still sees all learners" |
| 4 | Fresh instructor I calls both routes | contains R and N | "LMS-8 AC4: instructor still sees all learners" |
| 4 | Existing tests | `npm test` green (`test/api.test.js` unchanged) | regression |

## Negative, security and edge cases

| Case | Expected | Where |
|---|---|---|
| Learner calls `GET /api/reports/courses/:id` | 403 (unchanged) | add to AC4 test or exploratory |
| Learner `GET /api/dashboard` | no `team` key | exploratory |
| Manager's `team` counts (`enrolled`, `completed`, `overdue`) for R are the same before and after the fix | figures match a direct DB query for R | AC2 test (assert `enrolled >= 1` for R) |
| Manager M asks for the report of an **unpublished** or unknown course | 404 unchanged | exploratory |
| Re-parenting: admin moves N to M (`PUT /api/users/N {manager_id:M}`) | N now appears for M on both routes | exploratory (proves the bound value is live, not cached) |
| Broader static sweep: grep `server/*.js` for `${` inside SQL strings that interpolate `req.`, `b.`, `p.` or `.id` | only code constants interpolated | exploratory grep, report in QA verdict |

## Ambiguous / untestable
- AC1's regexes are narrow by design (they catch the two known patterns). A different concatenation style (template literal with `${u.id}`) would pass AC1. QA covers it with the exploratory sweep, not an automated test; the PO has put a general SQL linter out of scope.
- The AC references line numbers (`:256`, `:580`) that will move; the test must not depend on them.
