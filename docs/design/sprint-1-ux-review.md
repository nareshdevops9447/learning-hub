# Sprint 1 UX review: LMS-7 (lockout and reset) and LMS-3 (due-date notifications)

Owner: ux-designer · Date: 2026-11-30 · Specs: `LMS-7-lockout-password-reset.md`, `LMS-3-due-date-notifications.md`

## Summary

| Severity | Found | Fixed in this review (CSS) | Open (needs `public/app.js`) |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 5 | 3 | 2 |
| Minor | 5 | 1 | 4 |

**There are no open Blockers.** Two Majors are still open, and both need changes in `public/app.js` from the frontend developer: **M2** (the sign-in inputs have no accessible name) and **M5** (course cards show due dates a day early for users west of UTC). Each one is a small change.

**Update (frontend-developer):** M2, M5, m2, m3 and m4 are now **Fixed (frontend)** in `public/app.js`, so no Major is open. m5 remains an accepted deviation.

Overall, both stories match their specs closely. Microcopy, states, focus handling, the dialog, the reset-page states, the bell's accessible names and the panel's layout all match. `npm run e2e` passes 28/28 after the CSS fixes.

### How this was tested
- The app ran on a temp DB (port 3994), with Playwright (Chromium) at 1280px and 375px, in light and dark `colorScheme`.
- Seeded state: Ana Silva was locked by 5 bad logins. Carl Diaz was made inactive. Leo Learner had one course overdue and one due today. Lina Lee had one overdue and one due in 2 days. The manager had one course due in 1 day plus 2 overdue reports. The admin had nothing due.
- Screens covered: sign-in (default, 401, 423), People (Locked badge, Unlock, Create reset link), the reset dialog (active user, inactive user, clipboard success and fallback), the reset page (invalid link, form, too short plus mismatch, mismatch, success), and the bell and panel (learner, manager with both sections, empty, keyboard).
- Screenshots: `/tmp/claude-0/-home-user/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/ux/`. Files ending in `-after` were taken after the CSS fixes.

---

## Major

### M1 · FIXED · The page scrolls sideways at ≤ 860px, and table pages push "Add user" off-screen
At 375px the People page was 832px wide (Reports 448px, Dashboard 493px). The whole page scrolled sideways, the **Add user** button was cut off, and `.table-wrap` never scrolled on its own. Spec 2.5 relies on the table scrolling inside its card. Cause: `main` is a grid item with the default `min-width: auto`, so it grew to the width of the table. The bug existed before this sprint, but the new Actions column made it much worse.
**Fix:** `main { min-width: 0; }`. After the fix, the page is 375px wide on all three screens and the table scrolls inside its card.

### M2 · FIXED (frontend) · Sign-in fields have no accessible name
**Fixed (frontend):** the sign-in and register labels now use `for` with input ids `authName`, `authEmail` and `authPw`. The `name` attributes are kept. Verified with Playwright `getByLabel`.
In `renderLogin`, the labels are `<label>Email</label><input …>` without `for` or `id`, and the inputs are not nested inside them. The Playwright accessibility snapshot shows two unnamed `textbox`es. After a 401, focus moves to a password field that screen readers announce only as "edit text". This fails WCAG 1.3.1, 3.3.2 and 4.1.2, and spec §4 ("every input has a visible `<label for>`"). The bug existed before this sprint, but it sits on the screen LMS-7 changes.
**Fix (frontend):** add `id="loginEmail"`, `id="loginPassword"` and `id="regName"`, plus the matching `for` attributes, in `renderLogin`. The e2e selectors use `[name=…]`, so they are not affected.

### M3 · FIXED · Input borders fail non-text contrast (WCAG 1.4.11)
The input, select and textarea border was `--border` on `--surface`: 1.26:1 in light mode and 1.30:1 in dark mode. Empty fields on the sign-in and reset pages, and the readonly link box, were barely visible.
**Fix:** a new `--input-border` token, used only for form fields. Light mode uses #858c9e (3.36:1 on surface, 3.14:1 on bg). Dark mode uses #626a7e (3.22:1 and 3.49:1). Cards, tables and buttons keep `--border`. `aria-invalid` fields still use `--bad`.

### M4 · FIXED · The "Active" badge was just below AA in light mode
`.badge.ok` (`--ok` #15803d on `--ok-soft`) measured 4.49:1. It sits next to the new **Locked** badge on every row.
**Fix:** `--ok` is now #157a3a in light mode only (4.85:1). White text on `--ok` (`.icon.done`, `.cell.done`) gets slightly more contrast. Dark mode is unchanged.

### M5 · FIXED (frontend) · Due dates are a day early on course cards for users west of UTC, and they contradict the bell
**Fixed (frontend):** every date-only `due_date` now uses `fmtDueDate()`. That covers the dashboard and my-learning cards, the course page, the course report and the people transcript. Verified with Playwright using `timezoneId: 'America/Los_Angeles'`: a due date of 2027-01-15 shows as "Jan 15, 2027" everywhere.
The bell panel formats `due_date` in UTC (`fmtDueDate`) and shows "Due Nov 25, 2026". Course cards, the course header, the transcript and the reports matrix use `fmtDate`, which reads `2026-11-25` as UTC midnight and then formats it in local time. With `TZ=America/Los_Angeles` it shows **11/24/2026**. A learner would see two different due dates for the same course, and the card would show the wrong one. In UTC the two formats also differ ("Nov 25, 2026" against "11/25/2026").
**Fix (frontend):** use `fmtDueDate()` for every date-only `due_date`: `app.js` around lines 351, 412, 766 and 895 (`fmtDate(c.due_date)`, `fmtDate(c.enrollment.due_date)`, `fmtDate(l.due_date)`, `fmtDate(c.due_date)`). Keep `fmtDate` for timestamps such as `last_activity_at`.

---

## Minor

### m1 · FIXED · The focus ring on notification items was clipped
`.notif-panel` scrolls (`overflow:auto`), so the browser's default outline on a focused `a.item` was cut off at the panel edges.
**Fix:** `.notif-panel a.item:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }`, an inset ring that is fully visible in both themes (screenshot `12b-notif-focus-item-*-after.png`).

### m2 · FIXED (frontend) · Screen readers read the "ⓘ" glyph in the reset dialog
**Fixed (frontend):** the glyph is wrapped in `<span aria-hidden="true">`.
`<div class="alert small">ⓘ Copy it now…` is read as "circled latin small letter i". Wrap it in `<span aria-hidden="true">ⓘ</span>`.

### m3 · FIXED (frontend) · The lock-expiry time is only in a `title` tooltip
**Fixed (frontend):** the Locked badge now contains `<span class="sr-only"> until HH:MM</span>`, and the badge is `position:relative` so the hidden text can't widen the page at 375px. The Unlock `aria-label` now ends with "(locked until HH:MM)". The `title` is kept.
`title="Locked until 14:32"` on the Locked badge can't be reached by keyboard, touch or most screen readers. This matches the spec, so it is not a defect against the spec, but a better option would be visually hidden text inside the badge (`<span class="sr-only"> until 14:32</span>`) or showing the time in the Unlock button's `aria-label`. Low priority, because the Unlock button already gives admins the action they need.

### m4 · FIXED (frontend) · People "Add/Edit user" form labels are not linked to their inputs
**Fixed (frontend):** every field now has `label for` plus an `id` (`uf*`). The empty spacer `<label>` is now an `aria-hidden` span.
This is the same pattern as M2 (`<label>Name</label><input name="name">`), and LMS-7 does not touch it. Fix it in the same pass as M2.

### m5 · ACCEPTED deviation · Badge placement at ≤ 480px
Spec §5 says the status badge moves under the title at ≤ 480px. The build uses `flex-wrap`, so the badge wraps only when the title doesn't fit. At 375px, short titles keep the badge on the right. That is tidier and still meets the intent (titles are never truncated). No change needed.

---

## Verified against spec (no issues)
- **Sign-in:** the 401 shows `.alert bad` "Invalid email or password", the password field is cleared and focused, and the email is kept. The 423 shows `.alert warn` with the server text word for word, plus "You can try again in about 14 minutes." The two cases differ in wording as well as colour. `#err` has `role="alert"`. The "Forgot your password?" hint is plain text and appears in sign-in mode only.
- **People:** the Status column shows Active/Inactive plus a **Locked** badge. The Actions header is labelled. The buttons are ordered Edit → Create reset link → Unlock, with unique `aria-label`s. Rows stay one line high (`nowrap`).
- **Reset dialog:** native `<dialog>` with `showModal()`. Initial focus is on **Copy link**. Esc, Done and a backdrop click all return focus to the opener ("Create reset link for Ana Silva"). Copying shows "Copied ✓" and announces "Link copied". If the clipboard is denied, the link is selected and focused and the "Press Ctrl+C (⌘C on Mac) to copy." hint appears. The inactive-user `.alert warn` appears. Expiry shows "Dec 1, 2026, 11:25 PM (in 24 hours)". At 375px the link box breaks anywhere and the dialog fits the screen.
- **Reset page:** a malformed token shows "Link not valid" straight away. The form shows the email hint and the expiry. `novalidate` is set. The inline `.field-error` messages work, with `aria-invalid` and `aria-describedby`, and focus moves to the first invalid field. Success shows `.alert ok` and a full-width **Sign in** button. Focus moves to the h1 of each result state. Light and dark modes and 375px all render correctly.
- **Bell and panel:** the bell is an inline SVG that uses `currentColor`. It is 36px on desktop and 40px on mobile. Only one bell is exposed at a time (the other copy is `display:none`). The label reads "Notifications, 2 items" or "Notifications, none", and the badge is `aria-hidden`. Enter toggles the panel and sets `aria-expanded`. Tab moves into the items. Esc closes the panel and returns focus to the bell. The manager sees the **Your courses** and **Your team** sections. The admin sees the empty state "You're all caught up". At 375px the panel fits the screen with no sideways scroll.

## Contrast (computed from the CSS tokens; text needs ≥ 4.5:1)
| Pair | Light | Dark |
|---|---|---|
| `.badge.bad` (Locked, Overdue): `--bad` on `--bad-soft` | 5.66 | 5.77 |
| `.badge.warn` (Due today / Due in N days): `--warn` on `--warn-soft` | 4.61 | 8.76 |
| `.badge.ok` (Active) | 4.49 → **4.85** (M4) | 8.22 |
| `.badge` (Inactive): `--muted` on `--surface-2` | 4.77 | 6.05 |
| `.bell-count`: `--surface` on `--bad` | 6.47 | 6.29 |
| `.alert.bad` / `.alert.warn` / `.alert.ok` / `.alert` (text on soft background) | 14.41 / 15.10 / 14.73 / 14.53 | 13.16 / 12.04 / 11.80 / 12.16 |
| `.field-error`: `--bad` on `--surface` | 6.47 | 6.29 |
| `.muted` on `--surface` | 5.34 | 6.72 |
| `.btn.primary` | 6.29 | 6.20 |
| Input border (non-text, needs ≥ 3:1) | 1.26 → **3.36** (M3) | 1.30 → **3.22** (M3) |

Light `.badge.warn` (4.61:1) passes, but with little margin. Don't lighten `--warn-soft` any further.

## CSS changes made (`public/styles.css` only)
1. `:root`: `--ok` #15803d → #157a3a; new `--input-border` token (light #858c9e, dark #626a7e).
2. A new block at the end of the file, "Sprint 1 UX review fixes": `main { min-width: 0 }`, the input border colour (keeping `aria-invalid` red), and the inset focus ring on `.notif-panel a.item`.

`npm run e2e` passed 28/28 after these changes.
