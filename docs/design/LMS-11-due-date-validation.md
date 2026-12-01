# UX note: LMS-11 Validate due dates when assigning

Owner: ux-designer · Status: Ready for implementation (Sprint 2) · Source: LMS-11 criteria 5–7 in `docs/scrum/backlog.md`; stakeholder decision 2 (2026-12-01): past dates are allowed and show as overdue straight away.

A short note, not a full spec. It reuses the inline field-error pattern from the LMS-7 reset page.

## 1. Affected form

Reports → a course → **Assign learners** (`<details class="card">`, `#assignForm` in `public/app.js`). Persona: admin, instructor or manager.

Fix the labels while in this form (retro action item 8):
- `<label for="assignUsers">Learners</label>` + `<select id="assignUsers" …>`
- `<label for="assignDue">Due date (optional)</label>` + `<input id="assignDue" type="date" name="due_date">`. The label text must stay exactly **Due date (optional)** (criterion 6).
- Add under the date input, inside the same `.field`, in this order:
  - `<div class="field-error" id="assignDueErr"></div>`
  - `<div class="field-hint" id="assignDueHint"></div>`

The form stays a native `type="date"` input. No `required` (the date is optional), no `min` (past dates are allowed), no `max` (out of scope).

## 2. Past-date hint (non-blocking)

**Recommendation: add it.** Past dates are allowed on purpose (back-dating a missed assignment), but most past dates in practice are slips: the wrong year in the picker, especially around New Year, or the wrong month. Today a slip is silent until the learner gets an overdue alert. A one-line hint catches it at the moment of choice and costs nothing when the past date is intended, because it never blocks submit.

- **When:** on the date input's `input` and `change` events, if the value is a full date and `value < today()`. `today()` is the UTC date already used for the overdue badges, so the hint agrees with what the report and the bell will show. A date equal to today is **not** past (it is "Due today"), so no hint.
- **Text (exact):** **This date is in the past, so the course will show as overdue straight away.**
- Clear the hint when the date is cleared or changed to today or later.
- **Style:** neutral help text, not an error and not a warning: `.field-hint { color: var(--muted); font-size: .85rem; margin-top: .25rem; } .field-hint:empty { display: none; }`. `--muted` on `--surface` passes 4.5:1 in both themes. Do not set `aria-invalid`, do not use `--bad`, and do not move focus.
- **Submit:** goes through unchanged. The success toast is unchanged.

## 3. Error on 400

The server rejects malformed dates with 400 **Due date must be a valid date (YYYY-MM-DD)**. Chromium's date picker cannot produce one, but other browsers, autofill or a pasted value can, and the e2e test will force it with request interception (criterion 7).

On a 400 whose message matches `/due date/i`:
1. Show `err.message` inline in `#assignDueErr`. Expected text: **Due date must be a valid date (YYYY-MM-DD)**.
2. Set `aria-invalid="true"` on `#assignDue`, and `aria-describedby="assignDueErr"` (or `"assignDueErr assignDueHint"` if the hint is also showing, with the error first).
3. Move focus to `#assignDue`.
4. Show **no** "Assigned" toast and do not re-render (`router()` is not called).
5. Clear the error, `aria-invalid` and the error id in `aria-describedby` on the next `input` or `change` of the date.

When the hint alone is showing, `aria-describedby="assignDueHint"`.

Other failures (403, 404, network, any other 400): show `err.message` in a toast, as the rest of the app does. Today the handler has no `try/catch`, so an error is silently dropped. Wrap it.

## 4. Entered values on error

- Keep the **learner selection** exactly as it was (criterion 7) and keep the date value. Never re-render the form on an error.
- Keep `<details>` open.
- While the request runs, disable the **Assign course** button and show **Assigning…**. Restore **Assign course** after an error.

## 5. Microcopy summary

| Situation | Where | Text |
|---|---|---|
| Field label | label | **Due date (optional)** |
| Past date picked | under the field, muted | **This date is in the past, so the course will show as overdue straight away.** |
| 400 malformed date | under the field, `.field-error` | **Due date must be a valid date (YYYY-MM-DD)** |
| No learner selected | toast (unchanged) | **Select at least one learner** |
| Success | toast (unchanged) | **Assigned to N learner(s)** |

Optional (Minor, not in the AC): pluralise the toast correctly: **Assigned to 1 learner** / **Assigned to 3 learners**.

## 6. Mobile (375px)

- `.form-grid` collapses to one column, so the date field sits under the learner list at full width. The hint and error wrap under the input and must not overflow the card.
- On iOS and Android the native date picker opens as a sheet; nothing extra is needed. Check that the date input keeps its `--input-border` and is not narrower than the other fields.
- Check light and dark mode with the hint showing and with the error showing.

## 7. Accessibility

- The hint and the error are text, so colour is never the only signal. The error also changes the border to `--bad` (already in the CSS for `aria-invalid`).
- Do not put the hint in a live region and do not use `role="alert"`. It is linked by `aria-describedby`, so screen readers read it with the field, and announcing it on every date change would be noisy. The error is announced by the focus move plus `aria-describedby`.
- Focus order: Learners → Due date → Assign course. Unchanged.
- The e2e test should find the input with `getByLabel('Due date (optional)')` and check the hint after filling a past date, as well as the forced-400 checks in criterion 7.
