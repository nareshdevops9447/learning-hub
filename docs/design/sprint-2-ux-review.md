# Sprint 2 UX review: LMS-10 (email validation), LMS-11 (due-date validation), LMS-16 (video duration) + fixes

Owner: ux-designer · Task: T10 · Date: 2026-12-01 · Specs: `LMS-10-email-validation.md`, `LMS-11-due-date-validation.md`

## Summary

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 2 | 2 (M1 fixed by frontend in T17, M2 in T22) | 0 |
| Minor | 12 | 3 in CSS (m1, m6, m7) + 3 by frontend in T17 (m2, m3, m4) + 3 in T22 (m10, m11, m12) | 2 (m8, m9; Sprint 3 backlog) + m5 accepted |

*Totals updated by T21 (LMS-16 + fixes section below). The first-pass (T10) text that follows is kept as written. Only the status tags of M1 and m2–m4 changed.*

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

### M1 · FIXED (frontend T17, verified T21) · Toasts are not announced to screen readers (WCAG 4.1.3)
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

### m2 · FIXED (frontend T17, verified T21) · The Assign learners list has no empty state
When every active user is already enrolled, the Learners `<select>` renders as an empty box with no explanation. If the user presses **Assign course**, they get "Select at least one learner", which they cannot do.
**Fix:** when the filtered list is empty, replace the select with `<p class="muted small">Everyone is already enrolled in this course.</p>` and disable **Assign course**.

### m3 · FIXED (frontend T17, verified T21) · The multi-select gives no hint on how to choose several learners
There is no instruction for Ctrl-click, Cmd-click or Shift-arrow, so keyboard and first-time users may assign one learner at a time. Suggested hint under the select, linked with `aria-describedby`: **Hold Ctrl (Cmd on Mac) to select more than one.** On touch devices the native picker already handles multiple selection.

### m4 · FIXED (frontend T17, verified T21) · Add user has no busy state
The **Save** button stays enabled with no "Saving…" label during the request. A double click can send two `POST /api/users` requests, and the second gets the 409 inline error even though the first succeeded. Register and Assign already use the busy pattern. Apply the same pattern here: disable **Save**, show **Saving…**, and restore on error.

### m5 · ACCEPTED (copy, Sprint 3 candidate) · "(YYYY-MM-DD)" does not match what the user sees
The date input shows the user's locale format, such as `01/15/2020`, so an error that names `YYYY-MM-DD` can confuse them (`assign-400-1280-light.png`). This copy came from my spec and the server, and the error is rare in Chromium, so it is accepted for this sprint. Sprint 3 candidate: **Enter a valid due date, or leave it empty.** This needs a server message change and matching test updates, so it is not changed here.

## Not done (optional in the spec, not a finding)
- The register 409 **Sign in instead** link (spec LMS-10 §3, marked optional) was not built. That is acceptable.

---

# LMS-16 + fixes (T21)

Owner: ux-designer · Task: T21 · Date: 2026-12-21 · Spec: `LMS-16-duration-field.md` (frontend's format decision, T17)

## Summary (this section)

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 1 | 1 (M2, frontend T22) | 0 |
| Minor | 7 | 5 (m6, m7 in CSS; m10–m12 frontend T22) | 2 (m8, m9) |

Earlier findings: **M1, m2, m3 and m4 are FIXED** by the frontend developer in T17, and this review verified each one (see below). m5 stays accepted for Sprint 3.

**LMS-16 meets its UX spec at 1280px and 375px in light and dark mode.** That covers the Duration field, its hint, its errors and the probe pre-fill, plus the learner notice. The only open Major (**M2**: the other lesson-editor fields have no programmatic labels) is older than this sprint. It sits on the form that LMS-16 changes, so it is logged here, in the same way as Sprint 1's M2 on the login screen. It is a small fix in `public/app.js` for the frontend developer.

### Format decision (seconds / m:ss / h:mm:ss text input): accepted
A single text input with a live parsed hint is the right call for staff, who read lengths off a player as `4:30`. It is lighter than a three-box h/m/s widget at 375px and with screen readers, and the hint removes any doubt about what will be sent. The field is 192px wide (`max-width:12rem`), `tabular-nums`, `aria-required`, and has a visible `<label for>`. It is hidden **and** disabled for text/PDF lessons.

### Snapshot reviewed
- `public/app.js` and `public/styles.css` as of `082eb20`. HEAD `7315954` only changes `test/video-integrity.test.js`. The only working-tree change made by this review is the m6/m7 block at the end of `public/styles.css`.
- Temp-DB server on port 3990 with the cleanup trap from `docs/qa/temp-servers.md`. Playwright (Chromium) used the e2e helpers' `newPage`, which serves `test/e2e/fixtures/sample.mp4` (16 s) for the seed video host, so the probe ran against a real video. A legacy lesson was made by setting `duration_sec = 0` directly in the temp DB.
- Screenshots: `/tmp/claude-0/-home-user-learning-hub/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/t21/shots/`, named `<screen>-<state>-<width>-<scheme>.png`. Files ending in `-after` were taken after the CSS fixes.

## Spec conformance (all four of 1280/375 × light/dark)

| Check | Result |
|---|---|
| Duration `getByLabel('Duration')`, `aria-required="true"`, hint in `aria-describedby` | ✓ |
| Hint: empty / valid / unparseable / out of range | ✓ "Seconds (270) or minutes:seconds (4:30)." / "Saved as 3,870 seconds (1:04:30)." / "Use seconds (270), m:ss (4:30) or h:mm:ss (1:04:30)." / "Between 1 second and 24 hours." |
| Probe on URL change | ✓ fills `0:16`, status "Filled in from the video. Check it before saving." (`role="status"`) |
| Probe on opening a legacy (`duration_sec = 0`) lesson | ✓ fills `0:16` on open |
| Failed probe | ✓ clears only the value the probe filled, status "Couldn't read the length from this video. Enter it yourself." |
| Client errors: empty, format, `0`, `> 86400` | ✓ exact spec text, `aria-invalid`, `aria-describedby="lfDurErr lfDurHint"` (error first), focus on the field, cleared on input |
| **Saving…** on Add/Save lesson | ✓ label and `disabled` during the request, then "Lesson saved" toast |
| Type = text | ✓ Duration hidden and disabled |
| Keyboard order | URL → Choose File → Duration → attachment URL → Choose File, which matches the visual order. Focus ring visible (`auto`) in both themes |
| Learner notice on a legacy lesson | ✓ exact text, `.alert.warn` inside persistent `#durNotice role="status"`, video still plays, no error toast, no page errors. Not shown on a lesson with a duration. The heartbeat path (`duration_required`) calls the same function but was not exercised separately |
| 375px: no sideways scroll | ✓ lesson editor, learner player, report/Assign |

### Contrast (WCAG 1.4.3, measured)

| Text | Light | Dark |
|---|---|---|
| Duration hint / probe status (`--muted` on `--surface`) | 5.34:1 | 6.72:1 |
| Duration error (`--bad` on `--surface`) | 6.47:1 | 6.29:1 |
| Learner notice (`--text` on `--warn-soft`) | 15.10:1 | 12.04:1 |
| Toast (`--bg` on `--text`) | 15.37:1 | 15.55:1 |
| Assign hint and empty state (`--muted`) | 5.34:1 | 6.72:1 |

All pass. The notice, the hint and the errors are text, so colour is never the only signal.

## Verification of earlier findings
- **M1 FIXED.** `#toasts` is in `<body>` from page load (checked on the sign-in screen before any toast) with `role="status" aria-live="polite"`, and every toast is appended to it. The visual position has not changed.
- **m2 FIXED.** When everyone is enrolled, the select is replaced by "Everyone is already enrolled in this course." and **Assign course** is disabled (`assign-empty-*.png`). See m12 for a small follow-up.
- **m3 FIXED.** "Hold Ctrl (Cmd on Mac) to select more than one." sits under the select as `.field-hint` and is linked with `aria-describedby="assignUsersHint"`.
- **m4 FIXED.** **Save** shows **Saving…** and is disabled. A second click during a delayed request sent no second `POST /api/users`: there was exactly one request and no false 409.

## Major

### M2 · Fixed (frontend, T22) · Lesson-editor fields other than Duration have no programmatic label (WCAG 1.3.1, 4.1.2)
In `lessonForm`, the labels are `<label>Lesson title</label><input name="title">` with no `for`/`id`. The same applies to Type, the video URL, the attachment URL and Content / notes. Both `type=file` inputs have no label at all. Screen readers announce "edit text", "combo box" and "Choose File" with no name. Duration is the only field with a name. This is the same defect Sprint 1 fixed on sign-in (M2) and Add user (m4). It predates LMS-16, but staff now come to this form to fix legacy lessons, and focus is moved into it on errors.
**Fix (frontend, markup only):** give each control an `id` and its `<label>` a `for`: `lfTitle`, `lfType`, `lfVideoUrl`, `lfAttachUrl`, `lfContent`. For the file inputs, add `aria-label="Upload a video file"` and `aria-label="Upload a document"`. `getByLabel` should then find every field.

## Minor

### m6 · FIXED (CSS) · Native "Choose File" inputs ran past the lesson card at 375px (frontend's note, pre-existing)
The file inputs keep their intrinsic width (`style="width:auto"`), and at 375px they ended 3px past the card edge and the viewport. `.module`'s `overflow:hidden` hid the overflow, so the right border was cut off (`editor-err-format-375-light.png`). Fixed: `#lf input[type="file"] { max-width: 100%; min-width: 0; }`. Both inputs now sit inside the form at every size (`editor-err-format-375-*-after.png`).

### m7 · FIXED (CSS) · The Duration hint repeated the error underneath it
On a format error, the red "Enter the length as seconds (270), m:ss (4:30) or h:mm:ss (1:04:30)." was followed by a grey "Use seconds (270), m:ss (4:30) or h:mm:ss (1:04:30)." This was the same instruction twice, which takes three extra lines at 375px. Fixed: `#lfDuration[aria-invalid="true"] ~ #lfDurHint { display: none; }`. The hint comes back on the next keystroke, when the error clears. The hint stays in `aria-describedby`, so screen reader output is unchanged. That is acceptable but redundant: the frontend developer may drop `lfDurHint` from `aria-describedby` while the field is invalid.

### m8 · OPEN (frontend, pre-existing) · Toasts are hidden behind the modal reset-link dialog (frontend's note)
`showModal()` puts the dialog and its `::backdrop` in the top layer, and no `z-index` can lift `#toasts` above it. A toast that fires or is still showing while the dialog is open sits dimmed behind the backdrop (`dialog-toast-*.png`; `elementFromPoint` on the toast returns the dialog). Everything outside a modal dialog is also inert, so screen readers will not announce it either. The impact is low today: the dialog's own copy feedback uses its own live region (`#copyLive`), and no current flow toasts while the dialog is open. Only leftover toasts from a moment earlier are affected.
**Fix (frontend):** while a modal dialog is open, move the toast region into it (`d.append(toastRegion)` after `showModal()`, and `document.body.append(toastRegion)` on `close`). This keeps it visible and announced. `.toasts` is `position: fixed`, so it renders in the same place.

### m9 · OPEN (frontend, enhancement) · The course builder does not show which video lessons are missing a length
A legacy lesson shows "Video" with no length, and a timed one shows "Video · 4:30". Staff have to open every lesson to find the ones that block completion. Suggested: in the builder's lesson meta, show `<span class="badge warn">No length set</span>` when `type === 'video' && !(duration_sec > 0)`. The badge is text, so it is not colour-only. Sprint 3 candidate if it does not fit.

### m10 · Fixed (frontend, T22) · Lengths of an hour or more are written two ways
The editor shows `1:04:30` (`fmtDuration`), but the builder and outline meta show `64:30` (`fmtTime` in `itemMeta`). Use `fmtDuration` in `itemMeta` so that one length looks the same everywhere.

### m11 · Fixed (frontend, T22) · "Saved as …" reads as already saved
The hint says "Saved as 270 seconds (4:30)." before anything has been saved. Suggested: **Will be saved as 270 seconds (4:30).** If this is changed, update `docs/design/LMS-16-duration-field.md` and the e2e assertion that matches "Saved as".

### m12 · Fixed (frontend, T22) · Assign empty state leaves a label with no control
In the empty state, the field still renders `<label>Learners</label>` with no `for` and no control. It is harmless to screen readers, but it is an orphan label, and some checkers flag it. Use the non-label pattern from the user form (a styled `<span>`) or drop the heading. Optionally link the empty-state text to the disabled button with `aria-describedby`, so that the reason the button is disabled is announced.
