# ADR-0002: In-app notifications are computed at request time, not stored

- **Status:** Accepted, Sprint 1 planning, 2026-11-30
- **Story:** LMS-3

## Context
LMS-3 needs three kinds of in-app notification:
- `due_soon`: due within 3 days;
- `overdue`;
- `team_overdue`: a manager's direct reports.

They must disappear automatically when the course is completed. Email, push, mark-as-read and dismiss are out of scope. The app has no scheduler or background worker; it is a single Node process with SQLite.

Options:
1. **Stored**: a `notifications` table filled by a periodic job or by triggers on enrollment changes.
2. **Computed**: derive the list from `enrollments`, `courses` and `users` on every `GET /api/notifications`.

## Decision
Use option 2, **computed**:
- `server/notifications.js` exports `getNotifications(user)`, which runs two parameterised queries (own items, and team items for `role = 'manager'`). It merges them and sorts by `due_date`.
- "Today" is SQLite `date('now')` (UTC), the same rule as the existing dashboard overdue count.
- No table, no migration, no scheduler.

## Consequences
- **Positive:**
  - Always consistent with the data. Completion, unassignment, deactivating a user, changing a manager or unpublishing a course are reflected immediately with no invalidation code.
  - There is nothing to back up or migrate.
  - The logic is a pure function of the DB and easy to test.
- **Negative:**
  - There is no read/unread state and no history. Any future "mark as read" or "dismiss" needs a small per-user table, for example `notification_dismissals(user_id, kind, course_id, subject_user_id, dismissed_at)`. It would be keyed on the computed identity, not on stored notifications.
  - Delivery outside the app (email or push) would need a scheduler. That will be a separate ADR when an email server exists.
  - Cost is two indexed queries per page navigation, which is negligible at hundreds of users. Revisit if a manager has thousands of reports.
- Notifications are **not** an audit trail of what was shown to whom.
