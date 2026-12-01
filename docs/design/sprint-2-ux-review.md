# Sprint 2 UX review: LMS-10 (email validation) and LMS-11 (due-date validation)

Owner: ux-designer · Task: T10 · Date: 2026-12-01 · Specs: `LMS-10-email-validation.md`, `LMS-11-due-date-validation.md`

## Summary

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 1 | 0 | 1 (pre-existing, needs `public/app.js`) |
| Minor | 5 | 1 | 4 |

**There are no open Blockers, and no open Major for LMS-10 or LMS-11 behaviour.** All three forms match their specs: labels, microcopy, inline errors, `aria-invalid`, `aria-describedby`, focus moves, kept values, the past-date hint, **Assigning…**, and the plural toast. The one Major (**M1**: toasts are not announced to screen readers) is older than this sprint and affects every toast in the app. It touches LMS-11 because the spec routes "Select at least one learner" and the success message to a toast. The fix is small and belongs to the frontend developer.

The frontend's question about the focus ring hiding the `--bad` border is decided in **m1**: keep the browser's ring and offset it by 2px on invalid fields. This is fixed in `public/styles.css`.

### Snapshot reviewed (retro item 3)
- Commit `50aaef7` on `sprint-2`. `public/app.js` and `server/*` were unmodified against that commit when the review ran. The only working-tree change made by this review is the m1 rule at the end of `public/styles.css`.
- The backend already returns the real responses. Register and Add user produced real 409s ("Email already registered", "Email already exists"). Register produced a real 400 ("Enter a valid email address") when Playwright `page.route` rewrote the request body to `bad@@x`, which skips the client check. The due-date 400 is the real server response: `page.route` rewrote `due_date` to `2026-13-45`, because Chromium's date picker cannot produce a malformed date. No response was faked.

### How this was tested
- Temp DB server on port 3992, started with the cleanup trap from `docs/qa/temp-servers.md`. `pgrep` confirmed no leftover servers afterwards.
- Playwright (Chromium) at 1280px and 375px, with light and dark `colorScheme`. Contrast was computed from the rendered colours.
- Screenshots: `/tmp/claude-0/-home-user-learning-hub/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/ux2/`. Files are named `<screen>-<state>-<width>-<scheme>.png`. Files ending in `-after` were taken after the CSS fix.

## Spec conformance

| Check | Register | Add user | Assign learners |
|---|---|---|---|
| Visible `<label for>` (`getByLabel`) | Email ✓ | Email ✓ | Learners ✓, Due date (optional) ✓ |
| Client check: no request sent, inline text, focus on the field | ✓ "Enter a valid email address" | ✓ | n/a |
| `aria-invalid="true"` + `aria-describedby` = error id | ✓ `authEmailErr` | ✓ `ufEmailErr` | ✓ `assignDueErr assignDueHint` (error first) |
| Cleared on the next `input` | ✓ | ✓ | ✓ (hint stays, `aria-describedby="assignDueHint"`) |
| 409 inline | ✓ "Email already registered" | ✓ "Email already exists", form stays open, no "Saved" toast | n/a |
| Server 400 inline | ✓ | (same code path as register) | ✓ "Due date must be a valid date (YYYY-MM-DD)" |
| Empty email goes to the server's "required" message | ✓ in `#err` alert, no inline error | ✓ | n/a |
| Values kept on error | ✓ email as typed and password | ✓ all fields | ✓ learner selection and date, `<details>` open, no toast, no re-render |
| Busy state | ✓ "Creating account…" | none (m4) | ✓ "Assigning…", button disabled, then restored |
| Past-date hint | n/a | n/a | ✓ exact text, not shown for today, no `aria-invalid`, not a live region |
| Plural toast | n/a | n/a | ✓ "Assigned to 1 learner" / "Assigned to 2 learners" |
| 375px: no sideways scroll | ✓ 375 | ✓ 375 | ✓ 375; date input is as wide as the select (306px) |

### Contrast (WCAG 1.4.3, measured)

| Text | Light | Dark | Result |
|---|---|---|---|
| `.field-error` (`--bad` on `--surface`) | 6.47:1 | 6.29:1 | Pass |
| `.field-hint` (`--muted` on `--surface`) | 5.34:1 | 6.72:1 | Pass |

An invalid input's border (`--bad`) is above 3:1 in both themes (1.4.11). The error and the hint are always text, so colour is never the only signal (1.4.1).

---

## Major

### M1 · OPEN (frontend, pre-existing) · Toasts are not announced to screen readers (WCAG 4.1.3)
`toast()` in `public/app.js` appends a plain `<div class="toast">` with no live region. Screen reader users never hear "Assigned to 2 learners", "Saved", "Select at least one learner", or any error routed to a toast, such as a 403 or a network error on Assign. LMS-11 relies on toasts for its success message, for the no-learner error and for other failures, so a non-sighted user gets no feedback after **Assign course**. This is older than Sprint 2 and affects every toast in the app.
**Fix (frontend, about 3 lines):** add one persistent container that exists from page load, for example `<div id="toasts" role="status" aria-live="polite">`, and append each toast to it. Do not put `role="status"` on each new toast: a live region added together with its content is often not announced. Keep the visual position unchanged.

## Minor

### m1 · FIXED (CSS) · The focus ring hid the red border on invalid fields (the frontend's question)
Chromium draws its `auto` focus ring at offset 0, on top of the 1px border. Focus is moved to the invalid field at the moment the error appears, so the `--bad` border was never visible while the error was fresh (`register-invalid-focus-crop-375-light.png`, `assign-400-375-dark.png`). This is not an accessibility failure, because the error text is always shown, but it loses the second cue.
**Decision:** keep the browser's own focus ring, which every other field in the app uses, and do not recolour it red. Offset it so that the ring and the red border both show:
```css
input[aria-invalid="true"]:focus-visible { outline-offset: 2px; }
```
Verified at 375px in light and dark mode (`register-invalid-focus-crop-375-*-after.png`). Valid fields keep offset 0. A red ring was rejected because it would make focus look like a second error.

### m2 · OPEN (frontend, pre-existing) · The Assign learners list has no empty state
When every active user is already enrolled, the Learners `<select>` renders as an empty box with no explanation. If the user presses **Assign course**, they get "Select at least one learner", which they cannot do.
**Fix:** when the filtered list is empty, replace the select with `<p class="muted small">Everyone is already enrolled in this course.</p>` and disable **Assign course**.

### m3 · OPEN (frontend, pre-existing) · The multi-select gives no hint on how to choose several learners
There is no instruction for Ctrl-click, Cmd-click or Shift-arrow, so keyboard and first-time users may assign one learner at a time. Suggested hint under the select, linked with `aria-describedby`: **Hold Ctrl (Cmd on Mac) to select more than one.** On touch devices the native picker already handles multiple selection.

### m4 · OPEN (frontend) · Add user has no busy state
The **Save** button stays enabled with no "Saving…" label during the request. A double click can send two `POST /api/users` requests, and the second gets the 409 inline error even though the first succeeded. Register and Assign already use the busy pattern. Apply the same pattern here: disable **Save**, show **Saving…**, and restore on error.

### m5 · ACCEPTED (copy, Sprint 3 candidate) · "(YYYY-MM-DD)" does not match what the user sees
The date input shows the user's locale format, such as `01/15/2020`, so an error that names `YYYY-MM-DD` can confuse them (`assign-400-1280-light.png`). This copy came from my spec and the server, and the error is rare in Chromium, so it is accepted for this sprint. Sprint 3 candidate: **Enter a valid due date, or leave it empty.** This needs a server message change and matching test updates, so it is not changed here.

## Not done (optional in the spec, not a finding)
- The register 409 **Sign in instead** link (spec LMS-10 §3, marked optional) was not built. That is acceptable.
