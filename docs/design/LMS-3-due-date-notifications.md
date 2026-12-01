# UX spec: LMS-3 Due-date reminders and overdue notifications

Owner: ux-designer · Status: Ready for implementation (Sprint 1) · Source: acceptance criteria 7–8 in `docs/scrum/backlog.md`

A **bell button** with a count badge sits in the app header. Clicking it opens a **notifications panel**. The panel lists:
- the user's own courses that are due soon or overdue;
- for managers, overdue courses of their direct reports.

The bell is read-only: there is no mark-as-read and no dismiss (both out of scope). An item disappears when the course is completed.

---

## API assumption
`GET /api/notifications` returns `{ count, items[] }` and sorts the items by `due_date`, earliest first (criterion 5). Each item has one of these shapes:
- `{ type: "due_soon" | "overdue", course_id, course_title, due_date }`
- `{ type: "team_overdue", user_id, user_name, course_id, course_title, due_date }`

`due_date` is assumed to be `YYYY-MM-DD`. The client computes days left in **UTC**, the same way as the existing `today()` helper and the server rule:
`days = (Date.parse(due_date) - Date.parse(today())) / 86400000`. If the tech lead changes the format, only this calculation changes.

---

## 1. Where the bell lives

The app has no desktop header today: `.topbar` appears only below 860px. The bell therefore goes in two places. CSS hides the copy that does not apply (`display:none`), so screen readers only ever find one bell.

| Viewport | Placement |
|---|---|
| > 860px (desktop) | Sidebar `.brand` row, pushed to the right: `[LH] Learning Hub ········ [🔔 3]` |
| ≤ 860px (mobile/tablet) | `.topbar`, right end: `[☰] Learning Hub ········ [🔔 3]` (add `<span class="spacer"></span>` before it) |

- Both copies share the class `.bell`. Do not use a duplicated id. The JavaScript binds every `.bell-btn` and updates every `.bell-count`.
- On desktop the bell stays visible while the page scrolls because the sidebar is `position: sticky`. On mobile the topbar is sticky too.

### 1.1 Bell button
```html
<div class="bell">
  <button class="btn sm bell-btn" aria-expanded="false" aria-controls="notifPanel" aria-label="Notifications, 3 items">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
    <span class="bell-count" hidden>3</span>
  </button>
</div>
```
- Use an inline SVG, not an emoji. The emoji 🔔 renders in different colours on each platform and ignores dark mode. The SVG uses `currentColor`, so it follows the text colour.
- Hit target: at least 36×36px (`min-width:36px; min-height:36px; justify-content:center`). On mobile use at least 40×40px.
- **Badge:** shows `count` when 1–9 and `9+` when the count is above 9. It is hidden when `count` is 0 (criterion 7).
- **Accessible name:**
  - count > 0: `Notifications, N items`, using the real number even when the badge shows `9+`, and `1 item` for one;
  - count = 0: `Notifications, none`.

  The visible badge is `aria-hidden="true"` so the number is not read twice.

### 1.2 New CSS (add to `styles.css`)
```css
.bell { position: relative; margin-left: auto; }
.bell-btn { position: relative; min-width: 36px; min-height: 36px; justify-content: center; }
.bell-count { position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px;
  background: var(--bad); color: var(--surface); font-size: .7rem; font-weight: 700; line-height: 18px; text-align: center;
  border: 2px solid var(--surface); }
.notif-panel { position: fixed; z-index: 45; width: 360px; max-height: min(70vh, 520px); overflow: auto; padding: 0; }
.notif-panel h2 { font-size: 1rem; margin: 0; padding: .8rem 1rem; border-bottom: 1px solid var(--border); }
.notif-panel .section { font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); padding: .6rem 1rem .2rem; }
.notif-panel .item { align-items: flex-start; }
.notif-panel .item .title { font-weight: 600; overflow-wrap: anywhere; }
@media (max-width: 860px) { .bell-btn { min-width: 40px; min-height: 40px; }
  .notif-panel { left: .5rem; right: .5rem; width: auto; top: 3.6rem; max-height: calc(100dvh - 4.5rem); } }
```
- **Badge contrast:** in light mode it is `--surface` #fff on `--bad` #b91c1c, about 6.5:1. In dark mode it is #171a22 on #f87171, about 6.3:1. Both pass AA. The count is a number, so the badge never relies on colour alone.
- **Desktop panel position:** set it in JavaScript from the bell's `getBoundingClientRect()`: `top = rect.bottom + 8`, `left = rect.left`. Clamp it so the panel stays inside the viewport. The panel opens over the main content, beside the sidebar.

---

## 2. Flows

### 2.1 Learner (and admin/instructor, who only get their own items)
1. The user signs in or changes route. `shell()` renders, then calls `GET /api/notifications` in the background. The call does not block the page.
2. If the count is above 0, the badge appears with the number.
3. The user clicks the bell, and the panel opens with their items.
4. The user clicks an item. The app navigates to `#/course/<course_id>` and the panel closes.
5. The user completes the course. On the next route change the item is gone and the badge goes down (criterion 6).

### 2.2 Manager
Steps 1–3 are the same. The panel shows **Your courses** (if any), then **Your team**.

4. The manager clicks a team item. The app navigates to `#/people/<user_id>`, the learner's transcript.
5. The manager follows up outside the app.

### 2.3 Refresh rules
- Fetch on every `router()` run, which covers page load and every route change (criterion 7). Do not poll.
- Opening the panel uses the data already fetched. It does **not** fetch again unless the last fetch failed.

---

## 3. Panel layout

A `div.card.notif-panel#notifPanel` with `role="region"` and `aria-labelledby="notifTitle"`. It sits in the DOM directly after the bell button that opened it. It is a disclosure, not a `role="menu"`, so Tab moves through the items in order.

```
┌──────────────── Notifications (3) ───────────────── (h2#notifTitle) ┐
│ YOUR COURSES                                       (.section)        │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ (!)  Fire Safety Basics                       [Overdue]          │ │  a.item
│ │      Due 25 Nov 2026                           .badge.bad        │ │
│ ├──────────────────────────────────────────────────────────────────┤ │
│ │ ( )  Data Protection 101                      [Due today]        │ │
│ │      Due 30 Nov 2026                           .badge.warn       │ │
│ ├──────────────────────────────────────────────────────────────────┤ │
│ │ ( )  Code of Conduct                          [Due in 3 days]    │ │
│ │      Due 3 Dec 2026                            .badge.warn       │ │
│ └──────────────────────────────────────────────────────────────────┘ │
│ YOUR TEAM                                          (.section)        │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ (AS) Ana Silva: overdue                       [Overdue]          │ │
│ │      Fire Safety Basics · Due 20 Nov 2026      .badge.bad        │ │
│ └──────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
```
- Each item is an `a.item` built from the existing `.item` component, with a `.icon` circle on the left:
  - own items show `!` for overdue and a clock for due soon;
  - team items show the person's initials.
  
  The icon is `aria-hidden`.
- **Sections:** show the headings **Your courses** and **Your team** only when both groups have items. With only one group, show no heading. Inside each group, keep the API order (earliest due date first).
- **Order of content in each item:** line 1 has the title on the left and the status badge on the right. Line 2 is `.small .muted`.

### 3.1 Item microcopy (exact)

| Type | Line 1 (bold) | Status badge (also the status text, criterion 8) | Line 2 | Opens |
|---|---|---|---|---|
| `overdue` | course title | `.badge.bad` **Overdue** | Due {date} | `#/course/:course_id` |
| `due_soon`, days = 0 | course title | `.badge.warn` **Due today** | Due {date} | `#/course/:course_id` |
| `due_soon`, days = 1 | course title | `.badge.warn` **Due in 1 day** | Due {date} | `#/course/:course_id` |
| `due_soon`, days 2–3 | course title | `.badge.warn` **Due in N days** | Due {date} | `#/course/:course_id` |
| `team_overdue` | **{user_name}: overdue** | `.badge.bad` **Overdue** | {course title} · Due {date} | `#/people/:user_id` |

- `{date}` uses the existing `fmtDate()`. **Frontend:** check that `fmtDate('2026-12-03')` gives a valid date in Chrome, Firefox and Safari. The helper appends `'Z'` to a date-only string. If it returns "Invalid Date", format with `new Date(due_date + 'T00:00:00Z').toLocaleDateString([], { timeZone: 'UTC' })`.
- **Accessible name of each link:** the visible text in reading order, e.g. "Fire Safety Basics, Overdue, Due 25 Nov 2026". The badge sits inside the link, so no extra `aria-label` is needed.
- Escape every string with `esc()`.

### 3.2 States

| State | When | Panel content | Bell |
|---|---|---|---|
| Loading | panel opened before the first fetch resolves | `<p class="muted" style="padding:1rem">Loading…</p>` | no badge yet |
| Empty | `count = 0` | centred, `padding:1.5rem 1rem`: **You're all caught up** (bold), then `.small .muted` **Nothing is due in the next 3 days.** | no badge, label "Notifications, none" |
| List | `count > 0` | items as in section 3 | badge N or 9+ |
| Error | fetch failed (not a 401, which `api()` already handles by signing the user out) | `.alert.bad` with **Couldn't load notifications.** and a `button.btn.sm` **Try again**, which fetches again and re-renders the panel | no badge (do not show a stale or invented count) |
| Many items | more items than fit | the panel scrolls inside (`max-height`); the h2 is not sticky | badge `9+` above 9 |

- The panel heading is `Notifications` followed by `(N)` when N > 0.
- A failed fetch must never break page rendering. Catch the error silently on route change and show it only in the panel.

---

## 4. Interaction and keyboard

| Action | Result |
|---|---|
| Click or Enter/Space on the bell | toggle the panel; set `aria-expanded` |
| Tab while open | moves through the panel items in order (the panel follows the button in the DOM) |
| Esc while focus is in the panel or on the bell | close the panel and return focus to the bell |
| Click outside the panel and bell | close the panel (no focus change) |
| Click an item | navigate; the shell re-renders on route change, which closes the panel |
| Route change | panel closed, badge refreshed |
| Mobile: bell tapped while the sidebar drawer is open | close the drawer first (`#sidebar.classList.remove('open')`), then open the panel |

- Opening the panel does not move focus; the user tabs into it. This is the standard disclosure pattern, with no focus trap.
- Only one panel can be open at a time. Use the `notifPanel` id on whichever copy is shown, built when the panel opens and removed when it closes, so the id is never duplicated.
- Register a cleanup in `state.cleanup` for the document click and keydown listeners, as other views already do.

---

## 5. Responsive behaviour at 375px
```
┌────────────── 375px ──────────────┐
│ [☰]  Learning Hub          [🔔 9+]│  .topbar (sticky)
├───────────────────────────────────┤
│ ┌ Notifications (12) ───────────┐ │  .notif-panel: fixed,
│ │ (!) Fire Safety Basics        │ │  left/right .5rem,
│ │     [Overdue]                 │ │  top 3.6rem,
│ │     Due 25 Nov 2026           │ │  max-height 100dvh-4.5rem
│ │ ( ) Data Protection 101       │ │
│ │     [Due today]               │ │
│ │     …scrolls inside…          │ │
│ └───────────────────────────────┘ │
```
- The panel spans the width of the screen minus 8px on each side. It does not cause horizontal page scroll.
- **Item layout on narrow screens:** at ≤ 480px the badge moves under the title instead of sitting on the right. Implement this with `flex-wrap: wrap` on the item's text column, so long course titles get the full width. Titles wrap with `overflow-wrap:anywhere` and are never truncated.
- Hit targets: each item is at least 44px tall (the existing `.item` padding gives about 48px). The bell is 40×40px.
- The topbar title "Learning Hub" plus the menu and bell buttons fit in 375px: 40 + 12 + about 110 + spacer + 40.

## 6. Light and dark mode
Only existing tokens are used (`--surface`, `--border`, `--bad`, `--warn-soft`, `--muted`). The badge border is `2px solid var(--surface)`, which keeps it distinct from the button in both themes. Screenshot both themes at 1280px and 375px for the UX review.

## 7. Accessibility checklist
- The bell is a real `<button>` with `aria-expanded`, `aria-controls` and an accessible name that includes the count.
- The panel is `role="region"`, labelled by its `h2`, and items are real links.
- The status is never shown by colour alone: each badge has a text label (Overdue / Due today / Due in N days).
- Focus is visible. The `.btn` and `a` elements use the browser default outline. **Do not** add `outline:none`.
- Count changes on route change are **not** announced. The updated label is read when the user reaches the bell, which avoids noise on every navigation.
- The SVG icon is `aria-hidden`, and so is the visible badge.

## 8. Test hooks for E2E (LMS-2 suite)
Selectors: `.bell-btn` (use the visible one: `page.locator('.bell-btn:visible')`), `.bell-count`, `#notifPanel`, `#notifPanel a.item`, and the text "You're all caught up".
Journeys:
1. A learner with a course due today sees badge `1`, then the panel shows "Due today", then clicking the item lands on the course.
2. A manager sees "<name>: overdue", and clicking it lands on `#/people/<id>`.
3. A user with nothing due sees no badge, and the panel shows "You're all caught up".
4. At a 375px viewport, the panel fits within the viewport width (no horizontal scroll).
