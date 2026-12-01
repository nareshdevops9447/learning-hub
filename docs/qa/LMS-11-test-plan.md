# LMS-11 test plan: Validate due dates when assigning courses

Owner: qa-engineer · Sprint 2 · Task T4 · Design: "Design notes (tech-lead)" under LMS-11 in `docs/scrum/backlog.md`; UX: `docs/design/LMS-11-due-date-validation.md`; stakeholder decision 2 (past dates allowed, shown overdue at once).

- **API tests:** `test/enrollments.test.js` (new, T2, backend-developer). In-process server, own temp `LMS_DB`, fresh users only.
- **E2E tests:** `test/e2e/validation.e2e.cjs` (new, T9, qa-engineer), via `test/e2e/helpers.cjs` `startServer()` (free port, temp DB, stopped in `after`). Playwright with `--trace off`; every page asserts no `pageerror`.

Setup for API tests: admin token; fresh instructor **I**, fresh manager **M**, fresh learners **L1**, **L2** (`manager_id: M`), fresh learner **X** (not M's report); one published course **C**. Before each rejection case, assign L1 to C with a known due date `2026-12-31` so AC2 can prove it is not overwritten.

## Acceptance criteria to tests (API)

| AC | Test case | Expected | Automated in `test/enrollments.test.js` |
|---|---|---|---|
| 1 | Table-driven, each value as `due_date` with `user_ids:[L1, L2]`: `"2026-13-01"`, `"2026-02-30"`, `"2027-02-29"`, `"2026-1-5"`, `"2026/12/01"`, `"01-12-2026"`, `"2026-12-01T00:00"`, `" 2026-12-01"`, `"next friday"`, `20261201`, `true`, `["2026-12-01"]`, `{y:2026}` | 400 `Due date must be a valid date (YYYY-MM-DD)` for every value | "LMS-11 AC1+AC2: rejects <value> and writes nothing" (one subtest per value) |
| 1 | Same table as **instructor I** and **manager M** (M assigning own reports L1, L2) | 400 for every role | "LMS-11 AC1: every assigning role gets the 400" |
| 1 (extra) | `false`, `0`, `"2026-12-01 "` (trailing space), `"2026-12-1"`, `"+02026-12-01"`, `"2026-00-10"`, `"2026-12-00"`, `"2026-02-29"` (not leap), `"1900-02-29"` (century, not leap), `"２０２６-12-01"` (full-width digits) | 400 | "LMS-11 AC1: extra malformed values are rejected" |
| 2 | After each 400 above | L1's enrollment row still has `due_date = '2026-12-31'` and same `assigned_by`; L2 has **no** enrollment row for C; total `enrollments` row count unchanged | asserted inside the AC1+AC2 subtests |
| 2 (order) | Bad date **and** an unknown `course_id` / a manager assigning non-report X | Design validates the date first, so 400 (not 404/403). Assert 400 and nothing written. See "ambiguous" | "LMS-11 AC2: date is validated before any other check" |
| 3 | `"2028-02-29"` and `"2026-12-31"` | 200; `SELECT due_date` returns exactly the sent string; `GET /api/reports/courses/C` shows it | "LMS-11 AC3: valid dates are stored exactly as sent" |
| 3 (edge) | `"2000-02-29"` (400-year leap), `"0001-01-01"`, `"9999-12-31"` | 200 (no min/max is in scope) | "LMS-11 AC3: boundary years are accepted" |
| 4 | `due_date` omitted, `null`, `""` on a new assignment | 200; `due_date IS NULL` | "LMS-11 AC4: missing, null or empty date means no due date" |
| 4 | Re-assign L1 (has `2026-12-31`) with `""` | 200; L1's `due_date` now NULL | "LMS-11 AC4: re-assigning with an empty date clears it" |
| 5 | Assign L1 with a clearly past date `2025-01-15` (fixed, so the test cannot flake at UTC midnight), and a fresh learner with UTC yesterday `new Date(Date.now()-864e5).toISOString().slice(0,10)` | 200; L1's `GET /api/notifications` immediately has an item `type:'overdue'` for C; `GET /api/reports/courses/C` learner L1 counts as overdue (`due_date < today` and not completed) | "LMS-11 AC5: a past date is accepted and shows as overdue at once" |
| 5 (team) | Same, viewed by manager M | M's notifications contain a `team_overdue` item for L1 | same test (extra assert) |
| 5 (edge) | Today's UTC date | 200; `due_soon`, **not** `overdue` (today is not past) | "LMS-11 AC5: today's date is due, not overdue" |

## Acceptance criteria to tests (E2E, T9)

All in `test/e2e/validation.e2e.cjs`. Navigate as admin (and once as manager) to Reports → course C → **Assign learners** (open the `<details>`).

| AC | Test case | Expected | Test name |
|---|---|---|---|
| 6 (label, retro item 8) | `page.getByLabel('Due date (optional)')` | resolves to exactly one element, `type="date"`; `page.getByLabel('Learners')` resolves to the `<select>` | "LMS-11 AC6: due-date and learners fields are found by label" |
| 6 | Assign one learner with a future date via the label locators | toast `Assigned to 1 learner(s)` (or the plural fix); report row shows the date | same test |
| 6 (375px) | Viewport 375×812, light and dark (`colorScheme`) | form usable: no horizontal scroll (`scrollWidth <= clientWidth`), date input width equals the select's; screenshot saved to the scratch output dir, not the repo | "LMS-11 AC6: assign form works at 375px in light and dark" |
| 7 | `page.route('**/api/enrollments', r => r.fulfill({status:400, body: JSON.stringify({error:'Due date must be a valid date (YYYY-MM-DD)'})}))`, select 2 learners, fill a date, submit | text appears in `#assignDueErr` under the field; `#assignDue` has `aria-invalid="true"`; `aria-describedby` contains `assignDueErr` (first token); `document.activeElement.id === 'assignDue'`; **no** "Assigned" toast; both learners still selected; date value kept; `<details>` still open; button text back to **Assign course** and enabled | "LMS-11 AC7: forced 400 shows the inline error and keeps the selection" |
| 7 (clear) | Change the date after the error | error text empty, `aria-invalid` removed, `assignDueErr` gone from `aria-describedby` | "LMS-11 AC7: editing the date clears the error" |
| 7 (375px) | Error showing at 375px light + dark | error wraps inside the card, not clipped | in the 375px test |
| UX hint | Fill a past date (UTC yesterday) | hint text **This date is in the past, so the course will show as overdue straight away.**; no `aria-invalid`; submit still succeeds | "LMS-11 UX: past date shows the non-blocking hint" |
| UX other errors | `page.route` forcing 403 `You can only assign your own team` | toast with that message, no inline error (proves the new try/catch) | "LMS-11 UX: other errors are shown as a toast" |

## Timezone cases (retro item 8)

The client's `today()` and the server's `date('now')` are both **UTC**. A browser in a western timezone in the evening is already on "tomorrow" in UTC, which is where label/date bugs hide.

| Case | Setup | Expected | Test name |
|---|---|---|---|
| Non-UTC context | `browser.newContext({ timezoneId: 'America/Los_Angeles' })`, `page.clock.setFixedTime('2026-12-01T20:00:00-08:00')` (= 2026-12-02 04:00 UTC) | the date the user types is sent unchanged (`2026-12-05` in the request body, captured with `page.on('request')`); the report shows "5 Dec 2026", not 4 Dec | "LMS-11 TZ: date is sent and shown unchanged in America/Los_Angeles" |
| Hint at the day boundary | Same frozen clock, fill `2026-12-01` (the user's local "today") | hint **shows**, because UTC today is 2026-12-02 and the server will flag it overdue; this matches the UX note's rule. Also fill `2026-12-02` → no hint | "LMS-11 TZ: past-date hint follows the UTC day" |
| Positive TZ | `timezoneId: 'Asia/Tokyo'`, clock `2026-12-02T08:00:00+09:00` (= 2026-12-01 23:00 UTC), fill `2026-12-01` | no hint (UTC today); learner later sees `due_soon`, not overdue | optional, same test |

Note: `page.clock` controls only the browser; the server's `date('now')` uses the real clock. TZ tests must therefore assert only on client behaviour (request body, hint, rendering), never on server-computed overdue status with the frozen date.

## Security and robustness (exploratory)

| Case | Expected |
|---|---|
| Very long `due_date` string (1 MB) | 400 fast, no 500 |
| `user_ids` not an array (`"5"`, `{}`), with a valid date | no 500 (current behaviour recorded; not in the AC) |
| Re-submitting the same valid assignment twice | 200 both times, one row (ON CONFLICT) |
| Two concurrent assignments, one valid and one invalid date, same learner | the valid one wins, the invalid one writes nothing |
| Learner calls `POST /api/enrollments` | 403 unchanged |
| Manager assigns X (not a report) with a valid date | 403 `You can only assign your own team`, nothing written |
| XSS: course title / learner name `<img src=x onerror=alert(1)>` on the assign form and report | rendered as text, no `pageerror`, no dialog |

## Demo-seed data check (T4 deliverable)

Run on a fresh seed (temp `LMS_DB`, `server/db.js` imported, no server started) at commit `ea44d45`, 2026-12-01T14:36Z:

```
SELECT COUNT(*) FROM enrollments WHERE due_date IS NOT NULL AND due_date <> '' AND date(due_date) IS NOT due_date
→ 0
```
The seed has 3 enrollments: 2 with `2026-12-31`, 1 with NULL. **0 invalid stored due dates.**

## Ambiguous / untestable
- **Validation order:** the design validates the date before the course lookup and the manager check, so a manager sending a bad date for another team's learner gets 400, not 403 (and an unknown course gets 400, not 404). This is harmless (nothing is written, no data leaked) but the AC does not say it; the test pins the design's order.
- **`false` and whitespace-only strings** (`"   "`) are not in the AC list. The design rejects both (400). Today `false` is silently stored as NULL. QA tests the design's behaviour; the PO may confirm.
- **AC6 "usable at 375px"** is not objectively defined. QA uses: no horizontal overflow, all controls visible and operable, error/hint not clipped. Visual quality is the UX review's call (T10).
- **AC7** cannot be triggered with real input in Chromium; it is only testable with request interception (as the AC allows). A real server 400 from the UI is not reachable in this test suite.
