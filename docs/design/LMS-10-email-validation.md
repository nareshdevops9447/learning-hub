# UX note: LMS-10 Validate email format

Owner: ux-designer · Status: Ready for implementation (Sprint 2) · Source: LMS-10 criteria 6–7 in `docs/scrum/backlog.md`

A short note, not a full spec. It reuses the inline field-error pattern from the LMS-7 reset page (`.field-error`, `aria-invalid`, `aria-describedby`, focus the field). No new components and no new CSS are needed.

## 1. Affected forms

| Form | Where | Email input | Error slot to add |
|---|---|---|---|
| Create account | `renderLogin('register')` | `#authEmail` | `<div class="field-error" id="authEmailErr"></div>` directly under the input, inside the same `.field` |
| New user (admin) | People → **Add user** (`#uf`) | `#ufEmail` | `<div class="field-error" id="ufEmailErr"></div>` directly under the input |

Not affected:
- **Sign in**: no format check. Login accepts any case and surrounding spaces (criterion 3), and blocking on format could lock out a legacy address. Keep today's 401 alert.
- **Edit user**: the email field is disabled and `PUT` is out of scope. Render no error slot, or leave it empty.

## 2. Input attributes

- Keep `type="email"` and `required` (they give the right mobile keyboard and the semantics).
- Add `novalidate` to both `<form>` elements, so the browser bubble never replaces our inline message (criterion 6).
- Add `autocapitalize="none"` and `spellcheck="false"` to both email inputs. On phones this stops "Ana@…" being auto-capitalised and red-underlined.
- Keep the visible label text exactly **Email** with `for`, so `getByLabel('Email')` finds it (criterion 7).

## 3. Validation behaviour

**Client, on submit (before any API call):**
1. Trim the value. If it is empty, do not show an inline error. Send the request as today, so the server's existing "required" message appears in the form's alert, unchanged.
2. If it is not empty and fails the rule (at most 254 characters and `^[^\s@]+@[^\s@]+\.[^\s@]+$`), show the inline error, set `aria-invalid="true"` and `aria-describedby="<errId>"` on the input, move focus to the input, and **make no API call**.
3. Clear the inline error, `aria-invalid` and `aria-describedby` as soon as the email input changes (`input` event). Do not validate while the user types and do not validate on blur. Errors appear on submit only.

**Server responses:**

| Response | Where it shows | Exact text |
|---|---|---|
| Client check fails | inline, under Email | **Enter a valid email address** |
| 400 for the email format | inline, under Email (same treatment as above) | **Enter a valid email address** |
| 409, register | inline, under Email | **Email already registered** |
| 409, Add user | inline, under Email | **Email already exists** |
| 400 "required" (empty fields) | unchanged: `#err` alert on register, toast on People | server message as today |
| Other errors | unchanged: `#err` alert on register, toast on People | server message as today |

- Show the server's message text (`err.message`), not a hard-coded copy, so the client and server cannot drift. The table gives the text the e2e tests should expect.
- Map to the inline slot by status: a 409 always goes inline under Email. A 400 goes inline only when the message is the email message (match `/valid email/i`). Every other 400 keeps its current place.
- When an inline error shows, clear the register form's `#err` alert so one problem is never reported twice.
- Tip (optional, not in the AC): on the register 409, a link under the message, **Sign in instead**, which switches to the sign-in form with the email filled in. Skip it if it costs more than a few lines.

## 4. Entered values on error

- Keep **every** value exactly as typed, including the invalid email, so the user can fix one character instead of retyping. Do not replace the field with the trimmed or lower-cased value.
- Register: keep the password as well. The password was not the problem, and clearing it forces a retype on a phone. (Sign in still clears the password on 401, as in LMS-7.)
- Add user: keep the form open with all values. Do not show the **Saved** toast and do not re-render the page.
- Re-enable the submit button and restore its label (register already does this: "Creating account…" back to "Create account").

## 5. Success

No change. Register signs in and goes to the dashboard. Add user shows the **Saved** toast and the list re-renders. The list shows the stored (lower-case, trimmed) address, which is expected and needs no message.

## 6. Mobile (375px)

- Both forms are already one column at 375px (`.auth .card`, and `.form-grid` collapses at `minmax(200px, 1fr)`). The error sits in normal flow under the input and wraps; it must not be clipped or overlap the next label.
- Focusing the email input opens the email keyboard (`type="email"`) and scrolls the field into view. On People the form sits above the table, so this happens without extra code.
- Check in light and dark mode: `--bad` on `--surface` is about 6.5:1 (light) and 6.3:1 (dark), so it passes AA.

## 7. Accessibility

- The error is text, not just a red border, so colour is never the only signal (WCAG 1.4.1).
- `aria-describedby` makes screen readers read "Email, invalid entry, Enter a valid email address" when focus lands on the field. Do **not** also put the message in a live region: the focus move announces it, and a live region would read it twice.
- Focus order is unchanged: Name → Email → Password → button (register), and the existing grid order on Add user.
- The error id must be unique on the page (`authEmailErr`, `ufEmailErr`).
- The e2e test should check: no request was sent on a client failure (`page.on('request')`), the inline text, `aria-invalid`, `aria-describedby` = the error's id, `document.activeElement` = the email input, and a 375px screenshot in light and dark mode with the error showing.
