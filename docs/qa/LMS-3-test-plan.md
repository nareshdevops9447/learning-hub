# LMS-3 test plan: Due-date reminders and overdue notifications

Owner: qa-engineer · Sprint 1 · Task T5 · Design: ADR-0002, `docs/design/LMS-3-due-date-notifications.md`

Unit + HTTP tests live in `test/notifications.test.js` (T2/T6). UI tests go in `test/e2e/notifications.e2e.cjs` (T11). Dates are computed from the server's UTC date (`n` days from today) to avoid midnight flakiness.

## API

| AC | Test case | Expected | Automated in |
|---|---|---|---|
| 1 | Incomplete enrollments due today, +1, +3 days | one `due_soon` item each with `{type, course_id, course_title, due_date}` | notifications.test.js "AC1: …", "HTTP AC1/AC2/AC5" |
| 2 | Due yesterday | `overdue`; due today is `due_soon`, never `overdue` | "AC2: …" |
| 3 | Completed, no due date, empty string, unparseable text, due +4 days | no item | "AC3: …" |
| — | Course unpublished | no learner or team item | "unpublished courses are excluded…" |
| 4 | Manager with overdue direct report | `team_overdue` with `user_id`, `user_name`, course, due date | "AC4: …", "HTTP AC4" |
| 4 (neg) | Non-report's overdue, inactive report's overdue, report's due_soon | never in manager's list | "AC4: …" |
| 4 (neg) | Admin/instructor with "reports" get only own items; a learner never gets `team_overdue` | | "admins and instructors…", "HTTP AC4" |
| 5 | `{count, items}`, `count === items.length`, sorted by `due_date` then type, title, name | | "AC5: …" |
| 5 (neg) | No token / expired token → 401 | | "HTTP AC5: …" |
| 5 (sec) | Each user only sees own (+ direct reports') items | | "HTTP AC1/AC2/AC5", "HTTP AC4" |
| 6 | Learner completes course (lesson + quiz via API) → learner item and manager's `team_overdue` gone | | "AC6: …", "HTTP AC6: …" |
| — | Deactivating a report / changing manager is reflected immediately | | "deactivating a report…" |
| — (sec) | Course title with `<script>` is returned raw by the API and escaped by the UI | | UI test below |

## UI (T11, `test/e2e/notifications.e2e.cjs`)

| AC | Test case |
|---|---|
| 7 | As admin set relative due dates through `POST /api/enrollments`; learner page load shows bell with badge = count |
| 7 | 10+ items → badge shows `9+` |
| 7 | count 0 → bell without badge |
| 7 | Badge refreshes on route change (complete a course in another tab, navigate, badge drops) |
| 7 (edge) | Notifications request failing (route-abort) does not break the page and logs no page error |
| 8 | Click bell → panel lists course title, due date and status text: "Due today", "Due in N days", "Overdue", "<name>: overdue" |
| 8 | Learner item link → `#/course/:id`; manager `team_overdue` item → `#/people/:user_id` |
| 8 | Empty state "You're all caught up" |
| 8 | Panel closes on Escape, outside click, route change; `aria-expanded` toggles |
| all | 375px (mobile topbar bell) and desktop sidebar bell, light and dark; no duplicate ids; no page errors |
| all (sec) | Course title `<img src=x onerror=…>` renders as text in the panel |
| regression | Re-run `journeys.e2e.cjs` and `auth.e2e.cjs` |
