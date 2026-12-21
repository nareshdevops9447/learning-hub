# UX note: LMS-16 Duration field and learner notice

Owner: frontend-developer (T17), for ux-designer review · Source: LMS-16 criteria 8–11 in `docs/scrum/backlog.md`. Reuses the LMS-7/10/11 inline field-error pattern.

## 1. Lesson editor: Duration field

Course builder → a course → **+ Lesson** or **Edit** on a lesson (`#lf` in `public/app.js`). Shown only when Type is `video`, under the video URL/upload row.

- `<label for="lfDuration">Duration</label>` + `<input id="lfDuration" aria-required="true">`. It is a **text input**, not `type="number"`, so that both forms below work. When Type is not `video`, the field is hidden **and disabled**, so it is not sent and not checked.
- **Accepted formats.** Whole seconds (`270`), `m:ss` (`4:30`; minutes may be above 59, e.g. `90:00`), or `h:mm:ss` (`1:04:30`). The range is 1 s to 24 h (86400 s, the server limit). The client always sends an integer `duration_sec`.
- **Why text rather than a number input:** staff read lengths off players as `4:30`, not `270`. A number input would force a conversion, and a three-box h/m/s widget is heavier at 375px and with screen readers. A text field plus a live "Will be saved as…" hint shows exactly what is sent, so there is no doubt.
- **Hint** (`#lfDurHint`, `.field-hint`, in `aria-describedby`, not a live region):
  - empty: *Seconds (270) or minutes:seconds (4:30).*
  - valid: *Will be saved as 270 seconds (4:30).*
  - not parseable: *Use seconds (270), m:ss (4:30) or h:mm:ss (1:04:30).*
  - out of range: *Between 1 second and 24 hours.*
- **Pre-fill.** When the video URL changes (`change`) or an upload finishes, the browser probes the video's metadata and fills the field as `m:ss`/`h:mm:ss`. A probe status line (`#lfDurStatus`, `role="status"`) says *Reading the length from the video…*, then *Filled in from the video. Check it before saving.* or, on failure, *Couldn't read the length from this video. Enter it yourself.* (the field stays empty). A failed probe clears only a value that the probe itself filled, never one the instructor typed. When a newer URL is probed, the older result is dropped.
- **Edit.** The field is pre-filled from the stored `duration_sec`. For a legacy video lesson with `duration_sec = 0`, the probe runs once when the form opens, so staff only need to confirm the value.
- The probe is no longer run at save time: the saved `duration_sec` is exactly the field's value.

### Errors (inline, `#lfDurErr`, `setFieldError`: `aria-invalid="true"`, error id first in `aria-describedby`, focus moves to the field, no request sent for client errors)

| Case | Text |
|---|---|
| Empty | Enter the video length, for example 4:30. |
| Not parseable | Enter the length as seconds (270), m:ss (4:30) or h:mm:ss (1:04:30). |
| `0` | The video length must be at least 1 second. |
| Above 86400 | The video length must be 24 hours (86400 seconds) or less. |
| Server 400 mentioning duration | The server message as is, e.g. *Video lessons need a duration (duration_sec > 0)*. No "Lesson saved" toast, values kept. |

The error clears on the next `input`. Other API errors stay toasts. **Save lesson / Add lesson** shows **Saving…** and is disabled while the request runs.

## 2. Learner player: notice

When a video lesson has `duration_sec = 0` (and is not already complete), or a progress heartbeat returns `duration_required: true`, show under the watch-progress card:

> This video can't be marked complete until your instructor sets its length.

- `.alert.warn` inside a persistent `#durNotice` (`role="status"`), so a notice that appears after a heartbeat is announced politely. It is text, not colour only.
- Non-blocking: the video keeps playing, progress keeps saving, no error toast. Shown once per page view.

## 3. Responsive and themes

Colours come only from the theme variables (`--warn-soft`, `--text`, `--muted`, `--bad`), so light and dark both work. The Duration input is capped at 12rem wide; at 375px nothing scrolls sideways.
