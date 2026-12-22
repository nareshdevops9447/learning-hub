# UX spec: LMS-17, LMS-18, LMS-25 (and LMS-19) Add user / Edit user

Owner: ux-designer · Sprint 3 · Screen: People → **Add user** / **Edit** (`#uf` in `public/app.js`) · Pattern: LMS-10 inline errors · Validation order (LMS-25 AC4): required → email → password → role

## 1. Flows
**Add user (admin):** People → **Add user** → fill in the form → **Save**. Client errors appear inline with no request sent. Server 400s on email, password or role appear inline under that field. Success shows the `Saved` toast and closes the form.
**Edit user (admin):** People → **Edit** on a row → optionally type a **New password** → a warning appears under it → **Save**. On success, the toast says what happened to the user's sessions and links.

## 2. Password field (`#ufPw`), LMS-17 and LMS-19
Add an error and a hint element after the input. Today there are none:
```html
<label for="ufPw">Password</label>            <!-- Edit: "New password (optional)" -->
<input id="ufPw" name="password" type="password" autocomplete="new-password" aria-describedby="ufPwHint">
<div class="field-error" id="ufPwErr"></div>
<div class="field-hint" id="ufPwHint">At least 6 characters.</div>
```
- Hint (always shown, both forms): **At least 6 characters.** On Edit: **At least 6 characters. Leave empty to keep the current password.**
- **Client check** (no request, focus on the field, `aria-invalid`, `ufPwErr` first in `aria-describedby`):
  - Add, 1–5 characters, or only spaces (LMS-19): **Use at least 6 characters.** This is the same text as the reset page today, so one rule has one message.
  - Edit, non-empty and 1–5 characters or only spaces: same text.
  - Add, empty: no client error. The server's **Name, email and password are required** goes to the form-level path it uses today (LMS-17 AC3 unchanged).
- **Server 400** `Password must be at least 6 characters`: shown inline under the password field, as is (a crafted request, or the client check bypassed).
- Passwords are never trimmed (LMS-19 AC2). The client check is `!pw.trim()` for "only spaces", but the value is sent exactly as typed.
- The error clears on the next `input`.
- Register form and reset page (LMS-19 AC3): same client check and same **Use at least 6 characters.** text, in their existing `authPwErr` / `pwErr` slots.

## 3. Role select (`#ufRole`), LMS-25
- Today the select has the raw values `learner`, `manager`, `instructor`, `admin`. Keep the values, but show readable text: `<option value="learner">Learner</option>`, **Manager**, **Instructor**, **Admin**. Add `<div class="field-error" id="ufRoleErr"></div>`.
- The UI can't produce an invalid role, so the client does no check. A **server 400** `Role must be learner, instructor, manager or admin` (crafted or stale form) shows inline under the select (`aria-invalid` on the select, focus). Nothing is saved, and the form stays open with its values.
- No warning for an admin demoting themselves: out of scope (A9).

## 4. Admin sets a new password (Edit user), LMS-9 and LMS-18 consequences
**Decision: an inline warning, not a modal.** It appears while the admin types, before they commit. A modal would add a step to every password change and would hide toasts until LMS-21 lands.

When `#ufPw` on the **Edit** form becomes non-empty, show, directly under the hint:
```html
<div class="alert warn small" id="ufPwWarn">
  Saving signs {first name} out on every device and cancels any reset link you sent them.
  They'll need this new password to sign in.
</div>
```
- Add `ufPwWarn` to `#ufPw`'s `aria-describedby` while it is shown, and remove it when the field is emptied. It is not a live region: screen readers hear it with the field description, not interrupting typing.
- Editing **yourself**: **Saving signs you out on your other devices. You stay signed in here.** (LMS-9 AC3; no reset-link text, admins don't send themselves links).
- **Save** label while the warning is shown: **Save and sign out {first name}**. Busy: **Saving…** (existing m4 guard). Editing yourself: the label stays **Save**.
- Success toast (in `#toasts`):
  - other user: **Password changed. {Name} is signed out everywhere, and any reset link you sent them no longer works.**
  - yourself: **Password changed. Your other sessions are signed out.**
  - Edit without a password: **Saved** (unchanged).
- The user is unlocked too (LMS-9 AC2). If the row showed **Locked**, the toast adds **{Name} is unlocked.** after the first sentence.

## 5. States
| State | Behaviour |
|---|---|
| Several errors at once | Only the first by the LMS-25 order is shown (required → email → password → role), which matches the server. Client checks follow the same order: email first, then password. |
| Saving | **Save** disabled, label **Saving…**. Cancel stays enabled. |
| 403 / 404 | toast with the server text, form stays open |
| Success | toast, form closes, table re-renders (existing) |

## 6. 375px, themes, accessibility
- The form is already one column at 375px. The warning `.alert.warn` wraps. Text is `--text` on `--warn-soft`, above 12:1 in both themes. Hints are `--muted` (5.34:1 / 6.72:1). Errors are `--bad` (6.47:1 / 6.29:1).
- Every field keeps `label for` (fixed in Sprint 1). New ids: `ufPwErr`, `ufPwHint`, `ufPwWarn`, `ufRoleErr`.
- Focus moves to the first invalid field. The invalid field keeps the 2px focus-ring offset from Sprint 2 m1. Add the same rule for `select[aria-invalid="true"]:focus-visible`, which the frontend adds next to the existing input rule.
- Information is never by colour alone: every error and warning is text.

## 7. Test hooks
`getByLabel('Password')` / `getByLabel('New password (optional)')`, `#ufPwErr`, `#ufPwWarn` text and its presence in `aria-describedby`, `#ufRoleErr` after a `page.route` body rewrite to `role: "root"`, the Save button name **Save and sign out {first}**, and the toast texts above.
