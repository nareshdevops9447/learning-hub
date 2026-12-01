// LMS-3: in-app due-date notifications, computed at request time (ADR-0002).
// "Today" is SQLite date('now') (UTC), the same rule as the dashboard overdue count.
import { db } from './db.js';

const OWN_SQL = `
  SELECT CASE WHEN date(e.due_date) < date('now') THEN 'overdue' ELSE 'due_soon' END AS type,
         c.id AS course_id, c.title AS course_title, e.due_date
  FROM enrollments e JOIN courses c ON c.id = e.course_id
  WHERE e.user_id = ? AND e.completed_at IS NULL AND e.due_date IS NOT NULL AND e.due_date <> ''
    AND c.published = 1 AND date(e.due_date) <= date('now', '+3 days')`;

const TEAM_SQL = `
  SELECT 'team_overdue' AS type, u.id AS user_id, u.name AS user_name,
         c.id AS course_id, c.title AS course_title, e.due_date
  FROM enrollments e JOIN users u ON u.id = e.user_id JOIN courses c ON c.id = e.course_id
  WHERE u.manager_id = ? AND u.active = 1 AND e.completed_at IS NULL AND e.due_date IS NOT NULL AND e.due_date <> ''
    AND c.published = 1 AND date(e.due_date) < date('now')`;

const cmp = (a = '', b = '') => (a < b ? -1 : a > b ? 1 : 0);

/** Sort by due_date ASC, then type, course_title, user_name (deterministic tiebreak). */
function byDueDate(a, b) {
  return cmp(a.due_date, b.due_date) || cmp(a.type, b.type)
    || cmp(a.course_title, b.course_title) || cmp(a.user_name, b.user_name);
}

/**
 * Compute a user's notifications from the given database.
 * Own due_soon/overdue items for every role; team_overdue items only for managers
 * (active direct reports). Only incomplete enrollments on published courses.
 * @returns {{ count: number, items: object[] }}
 */
export function computeNotifications(database, user) {
  const items = database.prepare(OWN_SQL).all(user.id).map(r => ({ ...r }));
  if (user.role === 'manager') items.push(...database.prepare(TEAM_SQL).all(user.id).map(r => ({ ...r })));
  items.sort(byDueDate);
  return { count: items.length, items };
}

/** Notifications for `user` from the app database. Used by GET /api/notifications. */
export function getNotifications(user) {
  return computeNotifications(db, user);
}
