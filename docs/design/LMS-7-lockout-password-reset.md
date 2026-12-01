# UX spec: LMS-7 Account lockout and admin-issued password reset

Owner: ux-designer · Status: Ready for implementation (Sprint 1) · Source: acceptance criteria 15–17 in `docs/scrum/backlog.md`

This spec covers three surfaces:
1. **Sign-in screen**: wrong-password and locked-account messages, plus the "Forgot your password?" hint.
2. **People screen (admin)**: the "Locked" badge, an "Unlock" action, and a "Create reset link" action that opens a dialog with a Copy button.
3. **Public reset page** at `#/reset/<token>`: form, validation, invalid/expired link, and success.

No email is sent. The admin copies the link and gives it to the user through chat or in person.

---

## API assumptions

The tech lead owns the final shapes. This spec relies only on the following:

| Call | Used for | Assumed response |
|---|---|---|
| `POST /api/auth/login` | sign-in | 401 `{ error: "Invalid email or password" }`; 423 `{ error: "Account locked. Try again later or ask your administrator to reset your password.", locked_until: "<ISO 8601 UTC>" }` |
| `GET /api/users` | People table | each user has `locked: boolean` and `locked_until: "<ISO>" \| null` (null when not currently locked) |
| `POST /api/users/:id/unlock` | Unlock button | 200 |
| `POST /api/users/:id/reset-link` | Create reset link | 201 `{ url, expires_at }` |
| `POST /api/auth/reset/check` | reset page, on load (read-only, does not use up the token) | 200 `{ valid: true, email_hint: "l•••@lms.local", expires_at: "<ISO>" }`; 400 `{ error: "Invalid or expired reset link" }` for unknown, used, expired or malformed tokens |
| `POST /api/auth/reset` | reset page | 200; 400 `{ error: "Invalid or expired reset link" }`; 400 `{ error: "Password must be at least 6 characters" }` |

These shapes are final: see the tech lead's LMS-7 design notes in `docs/scrum/backlog.md` and `docs/adr/0003-account-lockout-and-reset-tokens.md`.
- **The 423 response always includes `locked_until`.** The UI uses it to show the minutes remaining (see 1.2). Defensive rule: if it is missing or cannot be parsed, show only the criterion-2 message.
- **Token pre-check.** The reset page calls `POST /api/auth/reset/check` with the token **in the JSON body** `{ token }` as soon as it loads (see 3.1). Never put the token in a query string or an API path, because that leaks it into server logs. Any failure is a single 400, so every bad link gets one UI state. There are no 404 or 410 cases to handle.
- The existing `api()` helper does not log the user out on a 401 from `/api/auth/*`, so login errors arrive as `err.message` and `err.status`. Keep it that way.

---

## 1. Sign-in screen (`renderLogin`, sign-in mode only)

### 1.1 Layout (unchanged except where marked NEW)
```
┌──────────────── .auth > .card (max 400px) ────────────────┐
│ [LH] Learning Hub                                          │
│ Sign in                                                    │
│ Track your courses, assessments and appraisals.            │
│ ┌ #err (role="alert") ───────────────────────────────────┐ │
│ │ .alert …                                               │ │
│ └────────────────────────────────────────────────────────┘ │
│ Email      [__________________________]                    │
│ Password   [__________________________]                    │
│ [            Sign in (primary, full width)           ]     │
│ Forgot your password? Ask your administrator for a    NEW  │
│ reset link.                                   (.small .muted)│
│ New here? Create an account                                │
│ Demo accounts: …                                           │
└────────────────────────────────────────────────────────────┘
```
- The hint goes directly under the Sign in button as `<p class="small muted" id="forgotHint">`. It is plain text, not a link (criterion 17). It does not appear in register mode.
- Give `#err` the attributes `role="alert"` and `aria-live="assertive"` so screen readers announce new messages. The container stays empty until there is an error.

### 1.2 States

| State | Trigger | What the user sees | Focus / fields |
|---|---|---|---|
| Default | page load | no alert | email field (add `autofocus`) |
| Submitting | submit | button disabled, label `Signing in…` | — |
| Wrong credentials | 401 | `.alert bad`: **Invalid email or password** | clear the password field and focus it; keep the email |
| Locked | 423 | `.alert warn`, line 1 is the server message, word for word: **Account locked. Try again later or ask your administrator to reset your password.** Line 2 (`.small`), computed from `locked_until`: **You can try again in about N minutes.** (N = minutes rounded up, at least 1; use `1 minute` when N = 1) | clear the password field; keep the email |
| Network/other error | any other error | `.alert bad`: **Couldn't sign you in. Check your connection and try again.** | keep both fields |
| Success | 200 | unchanged (goes to the dashboard) | — |

- Do **not** show "N attempts left" before the lock. Criterion 1 requires the same 401 message for attempts 1 to 5.
- Do not start a live countdown on the lock message. The value is computed once when the response arrives.
- The locked alert uses `warn` (amber) and different wording from the wrong-password alert, so the two cases are told apart by text as well as colour.

---

## 2. People screen: admin actions (`#/people`)

The backlog says "Users page". In the app this is the **People** screen (`#/people`), which managers see as **My team**. Only admins get the actions below.

### 2.1 Table changes
```
Name / email        Role     Department  Manager   Status                Actions (admin)
Ana Silva           learner  Sales       Ben Ode   [Active] [Locked]     [Edit] [Create reset link] [Unlock]
ana@lms.local
Carl Diaz           manager  Ops         —         [Active]              [Edit] [Create reset link]
```
- **Status column:** keep the existing Active/Inactive badge. When `u.locked` is true, add `<span class="badge bad">Locked</span>`. When `locked_until` is not null, add `title="Locked until 14:32"` (local time, from `locked_until`). Any role that can see the page sees the badge.
- **Actions column** (admin only): wrap the buttons in `<div class="row" style="gap:.4rem;flex-wrap:nowrap">` and order them as follows:
  1. `Edit` (existing)
  2. `Create reset link`, a `button.btn.sm` with `data-reset="<id>"` and `aria-label="Create reset link for <name>"`
  3. `Unlock`, a `button.btn.sm` with `data-unlock="<id>"` and `aria-label="Unlock <name>"`. It appears only when the user is locked.
- Give the actions header cell a visible label, **Actions**, instead of the current empty `<th>`. This fixes an accessibility gap: an empty header.

### 2.2 Unlock flow (admin)
1. The admin clicks **Unlock**. No confirmation is needed because the action is not destructive.
2. The button is disabled and shows `Unlocking…`.
3. On 200, show a toast, **Ana Silva is unlocked and can sign in now.**, then re-render with `router()`. The badge and the button disappear.
4. On error, show a toast with the server message and re-enable the button.

### 2.3 Create reset link flow (admin)
1. The admin clicks **Create reset link**. The API is called immediately. There is no confirmation step: the link only lets the user set a password, and the dialog itself says that older links stop working.
2. The button is disabled and shows `Creating…`.
3. On 201, the **Reset link dialog** opens (2.4).
4. On error (403/404/network), show a toast with the server message, e.g. **User not found**, and re-enable the button.

### 2.4 Reset link dialog (NEW component)
Use a native `<dialog id="resetDialog">` opened with `showModal()`. This gives a focus trap, Esc to close and an inert background without extra code. Add a small `.dialog` style to `styles.css`. It reuses the `.card` look:
```css
dialog.dialog { border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); color: var(--text);
  padding: 1.25rem; width: min(480px, calc(100vw - 2rem)); box-shadow: var(--shadow); }
dialog.dialog::backdrop { background: rgb(0 0 0 / .45); }
.link-box { font: .85rem/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; resize: none; min-height: 0; }
```
Layout:
```
┌──────────── Reset link for Ana Silva ─────────── (h2, id=resetTitle) ┐
│ Send this link to Ana. They can use it once to set a new password.   │
│                                                                      │
│ Reset link                                         (label)           │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ http://localhost:3000/#/reset/9f2c…e41a      (readonly textarea, │ │
│ │                                               3 rows, .link-box) │ │
│ └──────────────────────────────────────────────────────────────────┘ │
│ Expires 1 Dec 2026, 14:32 (in 24 hours).                (.small)     │
│ ⓘ Copy it now — it won't be shown again. Any earlier link for this   │
│   user no longer works.                          (.alert, .small)    │
│ [Inactive note, only if user.active is false — see below]            │
│                                                                      │
│                               [Copy link (primary)]  [Done]          │
└──────────────────────────────────────────────────────────────────────┘
```
- `aria-labelledby="resetTitle"` and `aria-describedby` point to the intro sentence.
- The textarea has `id="resetUrl"`, `readonly`, `rows="3"` and the label **Reset link**. Select all text on focus.
- Expiry: format `expires_at` with `new Date(expires_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })`. Do not use `fmtDate`, which drops the time.
- Inactive user: add `.alert warn`: **Ana's account is inactive. They can set a password but can't sign in until you reactivate them.**
- **Initial focus:** the **Copy link** button.
- **Copy link** behaviour:
  1. Call `navigator.clipboard.writeText(url)`.
  2. On success, change the label to **Copied ✓** for 2 s, then back to **Copy link**. Announce it through a visually hidden `aria-live="polite"` span: "Link copied".
  3. If the Clipboard API is missing or rejected (for example plain HTTP on a LAN IP), focus and select the textarea and show `.small` text under it: **Press Ctrl+C (⌘C on Mac) to copy.** The button label stays the same.
- **Done**, Esc or a click on the backdrop closes the dialog and returns focus to the **Create reset link** button that opened it. Closing the dialog does not re-render the table.
- The dialog is built with `esc()` for the name and URL. Set the URL through `textarea.value` instead of interpolating it into HTML.

### 2.5 Responsive (375px)
- The table already scrolls horizontally inside `.table-wrap`. The actions cell does not wrap (`flex-wrap:nowrap`), so each row stays one line high. This is acceptable at 375px because the table already scrolls.
- The dialog is `calc(100vw - 2rem)` wide (343px). The buttons sit on one row aligned right. If they do not fit, `.row` wraps them and **Copy link** comes first.
- The link textarea breaks anywhere (`word-break: break-all`), so a 64-character token never forces horizontal scroll.

---

## 3. Public reset page (`#/reset/:token`)

Register the route with `{ public: true, bare: true }`. It reuses the `.auth > .card` layout from sign-in, so the page has no sidebar even when someone is signed in on this browser.

### 3.1 Flow (person with a link)
1. The user opens the link from the admin. The client runs the format check (below).
   - If the format check passes, the page shows the **Checking your link…** state and calls `POST /api/auth/reset/check { token }`.
   - On 200, the **Set a new password** form appears with the account hint. On 400, the **Link not valid** state appears and no form is shown.
2. They type a new password twice and press **Set password**.
3. The client checks the passwords (3.3). If they fail, an inline error appears and the API is **not** called (criterion 16).
4. The client sends `POST /api/auth/reset { token, password }`.
5. On 200, the **Password updated** state appears. The user presses **Sign in**, which goes to the sign-in screen, and signs in with the new password.
6. On `Invalid or expired reset link`, the **Link not valid** state appears. This can still happen after a successful check, for example if the link expires while the page is open, or if the admin issues a newer link.

Client-side format check: the token must be **exactly 64 lowercase hex characters** (`/^[0-9a-f]{64}$/`). If it is not, show **Link not valid** straight away and call neither endpoint. The most common cause is a link that was cut short or changed when pasted.

### 3.2 Form state (default)
```
┌──────────────── .auth > .card ────────────────┐
│ [LH] Learning Hub                              │
│ Set a new password                    (h1)     │
│ For l•••@lms.local · Use at least 6   (.muted) │
│ characters. Link expires 1 Dec, 14:32.         │
│ #resetErr (role="alert")                       │
│ New password                                   │
│ [__________________________]                   │
│ ↳ inline error slot (#pwErr)                   │
│ Confirm new password                           │
│ [__________________________]                   │
│ ↳ inline error slot (#pw2Err)                  │
│ [        Set password (primary, full)     ]    │
│ Back to sign in                    (.small a)  │
└────────────────────────────────────────────────┘
```
- Inputs: `name="password"` and `name="password2"`, both `type="password"`, `autocomplete="new-password"`, `minlength="6"` and `required`. Each has a real `<label for>`.
- Intro line (`.muted`) text: **For {email_hint}. Use at least 6 characters.** Then a second sentence, **Link expires {expires_at}.** Format the date with `toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })`. The hint confirms which account is being reset, which matters when an admin hands out several links.
- Focus the **New password** field once the form appears (after the check returns 200).
- **Back to sign in** links to `#/dashboard`. The router then shows sign-in when no one is signed in.
- Add a small reusable class for inline field errors:
  `.field-error { color: var(--bad); font-size: .85rem; margin-top: .25rem; }`. Contrast on `--surface` is about 6.5:1 in light mode and about 6.3:1 in dark mode.

### 3.3 Validation (client, on submit; clear each error as soon as its field changes)

| Check | Field marked | Microcopy |
|---|---|---|
| password shorter than 6 characters | New password (`#pwErr`) | **Use at least 6 characters.** |
| password2 ≠ password | Confirm new password (`#pw2Err`) | **Passwords don't match.** |

- Set `aria-invalid="true"` on the field and `aria-describedby` to its error id. Move focus to the first invalid field.
- Use `novalidate` on the form so these messages replace the browser bubbles, which look different in every browser.
- If the server returns `Password must be at least 6 characters`, show it in `#pwErr` and keep the form. The token is still usable (criterion 13).

### 3.4 All states

| State | Heading (h1) | Body | Actions |
|---|---|---|---|
| Checking link (on load, while `reset/check` is in flight) | Reset password | `.muted` **Checking your link…** | none |
| Form (check returned 200) | Set a new password | For {email_hint}. Use at least 6 characters. Link expires {expires_at}. | **Set password** (primary), *Back to sign in* |
| Mismatch / too short | (unchanged) | inline `.field-error` under the field (3.3) | form stays |
| Submitting | (unchanged) | button disabled, label **Saving…**; inputs `readonly` | — |
| Invalid, expired or used link (format check fails, `reset/check` returns 400, or `reset` returns 400 `Invalid or expired reset link`) | Link not valid | `.alert bad`: **This reset link is invalid or has expired. Ask your administrator for a new one.** (exact text from criterion 16) | **Go to sign in** (`a.btn`, links to `#/dashboard`). The form is removed. |
| Check failed: network/other error (not 400) | Reset password | `.alert bad`: **Couldn't check your link. Check your connection and try again.** | **Try again** (`button.btn`), which repeats the check |
| Network/other error on submit | (unchanged) | `#resetErr` `.alert bad`: **Couldn't update your password. Check your connection and try again.** | form stays, button re-enabled |
| Success (200) | Password updated | `.alert ok`: **Your password has been changed. Sign in with your new password.** | **Sign in** (`a.btn.primary`, full width). The form is removed. |

- **Expired**, **used**, **unknown** and **malformed** links share one message on purpose. Neither endpoint tells them apart: each returns one 400 (criterion 12, ADR 0003).
- **Success → Sign in:** before navigating, clear any stored session: `state.token = null; state.user = null; localStorage.removeItem('lms_token')`. Then go to `#/dashboard`, which shows sign-in. This matters because the reset revokes all of that user's sessions (criterion 11), so a stale token would otherwise cause an extra "Please sign in again". Side effect: an admin who tests a link in their own browser is signed out. That is accepted.
- After a result state renders, move focus to its `h1` (`tabindex="-1"`) so screen readers read the new state.
- Set `document.title` to `Reset password · Learning Hub` while on this route. Optional.

### 3.5 Responsive (375px)
The `.auth` card is already fluid (padding 1rem, max 400px). Nothing extra is needed. The buttons are full width, and the alert text wraps.

---

## 4. Accessibility checklist
- Every input has a visible `<label for>`. That includes the readonly link textarea.
- Every action is a real `<button>`, except navigation, which uses `<a>`.
- Messages are never shown by colour alone: lock, error and success are each told apart by their wording and heading.
- The live regions are the login `#err` (`role="alert"`), the reset page `#resetErr` (`role="alert"`) and the dialog's "Link copied" text (polite).
- Focus order on the reset page: New password → Confirm → Set password → Back to sign in.
- Dialog tab order follows the DOM: link textarea → Copy link → Done. Initial focus is on Copy link. The dialog traps focus and returns it to the button that opened it.
- Contrast: `.badge bad`, `.alert warn` and `.alert bad` use existing tokens, which pass 4.5:1 in light and dark mode. The new `.field-error` uses `--bad` on `--surface` and passes in both modes.
- `aria-label`s give each table action a unique name, e.g. "Unlock Ana Silva", so a screen-reader list of buttons is not 30 identical "Unlock" entries.

## 5. Test hooks for E2E (LMS-2 suite)
Selectors: `#forgotHint`, `#err .alert`, `[data-reset]`, `[data-unlock]`, `#resetDialog`, `#resetUrl`, `#copyLink`, `#resetForm`, `#pwErr`, `#pw2Err`, and `h1` text for the reset states.
Journey: admin creates a link → reads `#resetUrl` value → opens it in a new page → mismatch error appears (no request sent) → sets the password → sees "Password updated" → signs in with the new password.
