# UX spec: LMS-51 "Sign in with Microsoft" and linked accounts

Owner: ux-designer · Epic: Microsoft Entra ID single sign-on · Story: LMS-51 (depends on LMS-50) · Date: 2026-12-23
Patterns reused: the login card (`.auth .card`), the `#err` alert region, `dialog.dialog` (LMS-7), `#toasts` live region (Sprint 2 M1, LMS-21), `.badge`, the house inline-error pattern.

User-facing text never says "OIDC", "SSO", "tenant", "token" or "Entra". Users see **Microsoft** and **organisation**.

Names the tech lead may still change in the ADR: the error code names in §3 and the hand-off route `#/sso`. The client keeps the **allow-list shape** whatever the names are.

---

## 1. Login page: "Sign in with Microsoft"

### 1.1 When it shows
- On load, the login screen calls `GET /api/auth/sso/config`.
  - `{ enabled: true }`: render the Microsoft block below.
  - `enabled: false`, any error, or no answer within 3 s: render nothing. No button, no divider, no placeholder. The page is byte-for-byte today's login (AC1).
- The **register** screen never shows the button (SSO never creates accounts).
- The reset-password page never shows it either.

### 1.2 Placement
The block goes **under** the existing **Sign in** button, so none of the existing fields move (AC2). Password sign-in stays the first thing on the card, because most demo and current users have a password.

```
[LH] Learning Hub
Sign in
Track your courses, assessments and appraisals.
[#err alert region]
Email        [______________]
Password     [______________]
[            Sign in             ]   ← .btn.primary, unchanged
──────────────  or  ──────────────   ← .sso-divider (decorative)
[ ▦ Sign in with Microsoft       ]   ← a.btn.btn-ms, full width
Forgot your password? Ask your administrator for a reset link.
New here? Create an account
Demo accounts: …
```

- **Divider:** `<div class="sso-divider" aria-hidden="true"><span>or</span></div>`. It is hidden from assistive technology because the button's own name already says what it is. It has two `--border` lines with `or` in `--muted` (5.34:1 light / 6.72:1 dark).
- **Button markup:** a **link**, because it navigates. The browser goes to `/api/auth/sso/start`, and no script builds a Microsoft URL (AC2):
  ```html
  <a class="btn btn-ms" id="ssoBtn" href="/api/auth/sso/start?returnTo=%2F%23%2Fcourse%2F3">
    <!-- optional mark, see 1.4 --><span class="btn-ms-text">Sign in with Microsoft</span></a>
  ```
  - `returnTo` is included only when the user arrived at the login screen from a deep link (`#/course/3`). It is always a relative path that starts with a single `/`, and the server re-checks it (LMS-50 AC6). On a plain visit, there is no `returnTo`.
  - Accessible name: "Sign in with Microsoft". There is no `aria-label`: the visible text is the name.

### 1.3 Visual style (Microsoft's published sign-in button guidance, in spirit)
| | Light | Dark |
|---|---|---|
| Background | `#FFFFFF` | `#2F2F2F` |
| Text | `#5E5E5E`, 600 weight, 15px (6.4:1) | `#FFFFFF` (13.0:1) |
| Border | 1px `#8C8C8C` (3.4:1 against the card, which meets WCAG 1.4.11) | 1px `#8C8C8C` (on `--surface` `#171a22`, 5.6:1) |
| Height / radius | 41px min, our 8px radius | same |
| Hover | background `#F3F3F3` | `#3B3B3B` |

- The button keeps these fixed colours in both of our themes. It follows `prefers-color-scheme` and `data-theme`, like the rest of the app.
- Focus: the global focus ring (`outline: 2px solid var(--primary); outline-offset: 2px`), visible on both backgrounds.
- Width: full card width, like **Sign in**. At 320px the label still fits on one line (about 200px of text plus the mark).
- **No external images.** Any mark is an inline SVG in our own markup. The `no-external-hosts` e2e test stays green.

### 1.4 Logo: decision needed (see "Decisions for the human")
Microsoft's guidance shows its four-square logo on the button. That logo is a Microsoft trademark.
- **Default until decided:** the button is **text only**, "Sign in with Microsoft", in the colours above. It is fully usable and accessible.
- **If approved:** an inline SVG of the four squares (`#F25022`, `#7FBA00`, `#00A4EF`, `#FFB900`), 21×21px, 12px left padding, `aria-hidden="true"` and `focusable="false"`. We author the SVG markup. It is never loaded from a Microsoft host.

### 1.5 Keyboard and focus
- Tab order: Email → Password → **Sign in** → **Sign in with Microsoft** → "Create an account" link → demo-account buttons. The button is not `autofocus`: Email keeps first focus, as today.
- Enter activates it (native link behaviour). It stays a real `<a href>`: no `role="button"` and no keyboard handlers (the only script is the busy-state click listener in 1.6), so it navigates even if that script fails and needs no CSP change. Screen readers announce it as "link, Sign in with Microsoft", which is correct because it navigates away.

### 1.6 Redirecting state (after click)
- On the first click, the link gets `aria-disabled="true"` and the class `is-busy`, and its text becomes **Opening Microsoft sign-in…**. Further clicks are ignored. Navigation continues to Microsoft.
- The text change is not in a live region: the page is about to leave. The busy text is for users who see a slow redirect.
- If the user comes back with the Back button (`pageshow` with `persisted`), restore the normal label and remove `aria-disabled`.
- Disabled look: opacity .6 and `cursor: progress`. It must not fall below 3:1 for the border.

### 1.7 After sign-out (LMS-50 AC22, LMS-51 AC5)
When a user whose session was started with Microsoft signs out, the login screen shows an **info** message once. It is a neutral `.alert` placed above `#err`, in its own `<div id="ssoNote" role="status">`, so it is not announced as an error:
> **You're signed out of Learning Hub.** You may still be signed in to Microsoft in this browser. On a shared computer, also sign out of your Microsoft account or close the browser.

The client knows this from a flag it stores at hand-off (`sessionStorage.lms_sso = '1'`). It reads and clears the flag at sign-out. No server call is needed.

---

## 2. Coming back from Microsoft

### 2.1 Hand-off (success path), `#/sso`
The callback redirects to a fixed page that carries only a short-lived, single-use code (LMS-50 AC19). The user sees:

```html
<div class="auth"><div class="card" aria-busy="true">
  <div class="brand"><span class="logo">LH</span> Learning Hub</div>
  <h1 tabindex="-1">Signing you in…</h1>
  <p class="muted" role="status">This only takes a moment.</p>
</div></div>
```

- `#/sso` is a **public, bare** route. The router must not call `renderLogin()` first, so the password form never flashes.
- Steps:
  1. Read the code.
  2. **Immediately** `history.replaceState` to a clean URL (no code in the address bar, history or a reload).
  3. `POST /api/auth/sso/session`.
  4. On `{ token, user }`, store the session exactly as password login does (one place only; ADR-0008), set `sessionStorage.lms_sso = '1'`, and go to `returnTo` or `#/dashboard`.
  5. Focus moves to the new page's `h1` (router rule from S3 T21 m2).
- Slow: after 8 s, replace the status text with **Still signing you in… If nothing happens, [go back to sign in](#/login).**
- Failure: a 400 or 410 (code expired or already used), a network error or a missing code. Render the login page with the `sso_handoff` message (§3) and nothing else. No session is stored.

### 2.2 Errors, `sso_error`
The callback sends refusals back to the login page with one code, `?sso_error=<code>` (or `#/login?sso_error=<code>`; the tech lead picks one and the client reads both).

**Rendering rules (security and accessibility):**
1. The message comes **only** from a fixed client-side map:
   ```js
   const SSO_ERRORS = Object.freeze({ sso_unknown_user: '…', … });   // §3
   const code = new URLSearchParams(…).get('sso_error');
   const msg = Object.hasOwn(SSO_ERRORS, code) ? SSO_ERRORS[code] : SSO_ERRORS.sso_failed;
   ```
   - Use `Object.hasOwn`, never `SSO_ERRORS[code]` on its own: `__proto__`, `constructor` and `toString` must fall to the generic message.
   - The raw value is **never** put in the page, a `title`, an attribute or the console. It is only compared.
2. Output: `$('#err').innerHTML = `<div class="alert bad" tabindex="-1" id="ssoErr">${esc(msg)}</div>``. Messages are constants, but they still go through `esc()` (house rule). The provider's `error_description` is never read.
3. Right after rendering: `history.replaceState` removes `sso_error` (and any `error`, `error_description`, `state` or `code` in the URL) from the address bar (AC4).
4. Focus moves to `#ssoErr`. On a fresh page load, a live region doesn't announce content that is already there, so moving focus is what makes screen readers read it. `#err` keeps `role="alert"` for messages added later.
5. The Microsoft button and the password form stay available under the message. The message says which to use.
6. A second sign-in attempt clears the message (`#err` is emptied on submit or on the Microsoft click, as today).

---

## 3. Copy table (exact strings; QA asserts these)

### 3.1 Login page and hand-off
| Id | Where | Exact text |
|---|---|---|
| `sso.button` | button label | Sign in with Microsoft |
| `sso.button.busy` | button while redirecting | Opening Microsoft sign-in… |
| `sso.divider` | divider (aria-hidden) | or |
| `sso.handoff.title` | `#/sso` h1 | Signing you in… |
| `sso.handoff.status` | `#/sso` status | This only takes a moment. |
| `sso.handoff.slow` | after 8 s | Still signing you in… If nothing happens, go back to sign in. ("go back to sign in" is the link text) |
| `sso.signedout` | login, after a Microsoft-session sign-out | You're signed out of Learning Hub. You may still be signed in to Microsoft in this browser. On a shared computer, also sign out of your Microsoft account or close the browser. |

### 3.2 Error codes (allow-list; any other value → `sso_failed`)
| Code | Case (LMS-50 AC) | Exact message |
|---|---|---|
| `sso_unknown_user` | no matching account (AC14) | No Learning Hub account exists for this Microsoft account. Ask your administrator to create one. |
| `sso_inactive` | account deactivated (AC15) | Your Learning Hub account is turned off. Ask your administrator to turn it back on. *(see decision D2)* |
| `sso_locked` | account locked (AC17) | Account locked. Try again later or ask your administrator to unlock your account. |
| `sso_unverified_email` | email missing or unverified (AC16) | Your Microsoft account's email could not be verified. Ask your administrator. |
| `sso_wrong_org` | token from another tenant (AC10) | This Microsoft account belongs to a different organisation. Use your work account for this organisation, or sign in with your password. |
| `sso_cancelled` | user cancelled / `access_denied` (AC8) | Sign-in with Microsoft was cancelled. Try again, or sign in with your password. |
| `sso_expired` | state missing, unknown, used, expired or other browser (AC7) | That sign-in attempt expired. Choose Sign in with Microsoft to try again. |
| `sso_handoff` | hand-off code expired, used or missing (AC19) | Your sign-in took too long to finish. Choose Sign in with Microsoft to try again. |
| `sso_rate_limited` | 429 (AC23) | Too many sign-in attempts. Wait a minute, then try again. |
| `sso_not_configured` | SSO turned off between page load and click (AC1) | Sign-in with Microsoft isn't available right now. Sign in with your password. |
| `sso_failed` | generic; token exchange or validation failure (AC9, AC10, AC11) **and every unknown code** | Sign-in with Microsoft failed. Try again or use your password. |

Code mapping for the coordinator's provisional names: `sso_disabled_account` → `sso_inactive`, `sso_state` → `sso_expired`. If the ADR keeps the provisional names, rename the keys. The texts stay.

### 3.3 Admin (People page) and account area
| Id | Where | Exact text |
|---|---|---|
| `sso.badge` | Status column, linked users | Microsoft (+ sr-only " sign-in linked") |
| `sso.unlink.btn` | row action | Unlink Microsoft (aria-label "Unlink Microsoft sign-in for {name}") |
| `sso.unlink.title` | dialog h2 | Unlink Microsoft sign-in for {name}? |
| `sso.unlink.body` | dialog text | {First} will be signed out of Learning Hub on every device. Their password still works. The next time they choose Sign in with Microsoft, their account is linked again if their Microsoft email matches {email}. |
| `sso.unlink.confirm` | dialog primary | Unlink |
| `sso.unlink.busy` | while the request runs | Unlinking… |
| `sso.unlink.cancel` | dialog secondary | Cancel |
| `sso.unlink.ok` | toast | Microsoft sign-in unlinked for {name}. They've been signed out. |
| `sso.unlink.404` | toast | {Name} isn't linked to Microsoft any more. |
| `sso.unlink.403` | toast | You don't have access to that. |
| `sso.unlink.err` | toast, other errors | Couldn't unlink Microsoft sign-in. Try again. |
| `sso.edit.hint` | Edit user, under Email, linked users | Microsoft sign-in is linked. It keeps working if this email changes. |
| `sso.me.method` | sidebar user box, Microsoft session | Signed in with Microsoft |
| `sso.me.logoutnote` | sidebar user box, under Sign out, Microsoft session | Signing out here doesn't sign you out of Microsoft. |

`{name}`, `{First}` and `{email}` always go through `esc()`.

---

## 4. Admin → People: linked accounts (AC6–AC8)

Shown **only when SSO is enabled** (the page reads `GET /api/auth/sso/config`). When it is off, there is no badge and no Unlink, and stored links are untouched.

### 4.1 Badge
- In the **Status** cell, after Active/Inactive and Locked:
  ```html
  <span class="badge info"><svg aria-hidden="true" focusable="false" class="ico-link">…chain-link icon…</svg>Microsoft<span class="sr-only"> sign-in linked</span></span>
  ```
- The icon is a generic link (chain) icon we author, **not** the Microsoft logo. The word "Microsoft" carries the meaning, so it is not colour-only.
- `.badge.info` contrast: 5.55:1 light, 4.85:1 dark (measured in Sprint 3).
- The list API sends only `sso_linked: true|false`. The UI never shows an id or claim.

### 4.2 Unlink
- Row action (admins only, linked rows only), after **Create reset link** and before **Unlock**: `<button class="btn sm" data-unlink="{id}" aria-label="Unlink Microsoft sign-in for {name}">Unlink Microsoft</button>`. The row keeps `flex-wrap:nowrap`, and the table scrolls inside `.table-wrap` at 375px.
- **Dialog** (`dialog.dialog`, `showModal()`, the same component as the reset-link dialog):
  - `aria-labelledby` points to the h2 **Unlink Microsoft sign-in for {name}?** and `aria-describedby` points to the body text (§3.3).
  - Buttons, right-aligned: **Cancel** (`.btn`) and then **Unlink** (`.btn.danger`). **Initial focus goes to Cancel**, the safe choice.
  - Focus stays inside the dialog (native modal). Esc, Cancel or a backdrop click closes it and returns focus to the row's **Unlink Microsoft** button.
- Confirm:
  - **Unlink** shows **Unlinking…** and is disabled while `DELETE /api/users/:id/sso` runs.
  - On 200, the dialog closes, the table re-renders (the badge and button are gone) and the toast **Microsoft sign-in unlinked for {name}. They've been signed out.** appears.
  - Focus then goes to that row's **Edit** button, or to the page `h1` if the row has gone.
- Errors close the dialog and show a toast, so the toast is never hidden behind the modal (LMS-21):
  - 404: the `sso.unlink.404` toast, and re-render.
  - 403: the `sso.unlink.403` toast. Non-admins never see the button. The 403 matters only for a stale page or a crafted request.
  - Network or 5xx: the `sso.unlink.err` toast, and the button returns to its normal state.
- Unlinking yourself (an admin linked to Microsoft) is allowed. The body text uses "You" instead of the name: **You'll be signed out of Learning Hub on every device, including this one.** After 200, the app treats it as a sign-out and shows the login page.

### 4.3 Edit user (AC8)
On a linked user's Edit form, add the hint **Microsoft sign-in is linked. It keeps working if this email changes.** under Email, as `.field-hint` in `aria-describedby`. Today the Edit form disables the Email field (`#ufEmail` is `disabled` for existing users), so the hint goes under it now and still makes sense if email editing is enabled later. *(Tech lead: confirm whether LMS-51 AC8 expects email editing to be turned on.)*

---

## 5. Should a learner see that their account is linked? Recommendation

**Yes, but show the sign-in method of the current session, not a "linked" setting.** There is no profile page today. The sidebar user box is the account area for every role.
- In the user box, under the email line: **Signed in with Microsoft** (`.muted.small`), shown when the current session came from Microsoft (the `sessionStorage.lms_sso` flag from §2.1, or a `via: 'microsoft'` field on `/api/me` if the tech lead prefers server truth).
- Under **Sign out**: **Signing out here doesn't sign you out of Microsoft.** (AC5, LMS-50 AC22).
- Don't show learners a "linked / not linked" status or any unlink control. Unlinking is an admin task (LMS-50 notes), and showing a status that learners can't change only creates support questions.

---

## 6. Accessibility checklist (WCAG 2.1 AA) and the e2e assertions

**Checklist**
- 1.1.1: decorative SVGs have `aria-hidden="true"`. The divider is `aria-hidden`. The badge has sr-only text.
- 1.3.1 / 4.1.2:
  - The button's accessible name is "Sign in with Microsoft".
  - The dialog has `aria-labelledby` and `aria-describedby`.
  - The row action names include the user.
- 1.4.1: the badge is a word. Errors are text.
- 1.4.3: button text 6.4:1 light and 13:1 dark. Badge, hints and alerts as measured.
- 1.4.11: the button border is at least 3:1 in both themes. The focus ring is visible on both button backgrounds.
- 2.1.1 / 2.4.3:
  - Tab order as in §1.5.
  - The dialog traps focus, starts on Cancel and returns focus to the opener.
  - After the hand-off, focus is on the new page's `h1`.
  - After an error, focus is on the message.
- 2.4.7: the focus ring is visible on the Microsoft button in light and dark mode.
- 3.3.1: refusals say what happened and what to do next. None blames the user.
- 4.1.3: the hand-off status is in `role="status"`. Toasts go through `#toasts`. Errors are focused.

**QA e2e must assert (Playwright, 1280 + 375px, light and dark)**
1. SSO off: no `#ssoBtn`, no `.sso-divider`. The login page DOM is otherwise identical to today's, and the existing journeys pass.
2. SSO on:
   - `getByRole('link', { name: 'Sign in with Microsoft' })` is visible.
   - Tab order Password → Sign in → Sign in with Microsoft.
   - `scrollWidth <= innerWidth` at 375px (and at 320px).
   - Computed colours match §1.3 in each theme.
3. Click: the label becomes "Opening Microsoft sign-in…", `aria-disabled="true"` (the one small script the button gets: a click listener that only sets the busy state and never changes the href). The whole journey against the fake provider lands on the dashboard (or `returnTo`), and the URL has no code or token after the hand-off.
4. `#/sso` shows "Signing you in…" and never renders `#authForm` during the hand-off. A replayed code shows the `sso_handoff` message.
5. Every code in §3.2 shows its exact text in `#err`. Focus is on `#ssoErr`. `sso_error` is gone from `location.href`.
6. Hostile codes: `<img src=x onerror=alert(1)>`, `__proto__`, `constructor` and a 2 kB string all show the generic `sso_failed` text, no dialog or alert fires, and no `<img>` is added.
7. People page (SSO on):
   - A linked row shows the **Microsoft** badge with the sr-only text, and an unlinked row doesn't.
   - The Unlink dialog opens with focus on Cancel. Esc returns focus to the opener.
   - Confirming gives the exact toast, the badge disappears, and the user's old session gets 401.
   - A learner calling the DELETE route gets 403.
8. People page (SSO off): no badge, no Unlink.
9. User box shows **Signed in with Microsoft** after an SSO journey and not after a password login. After sign-out, the login page shows the `sso.signedout` notice once.
10. No external host is contacted (the existing `no-external-hosts` guard stays green, which means no Microsoft logo URL).

---

## 7. Decisions for the human (stakeholder)
- **D1 · Microsoft logo on the button.** Microsoft's guidance uses its four-square logo, which is a trademark. Options: (a) text-only button, which is the **default in this spec** and needs no trademark review; (b) an inline SVG logo we author, following Microsoft's brand rules for sign-in buttons, which needs your OK that the organisation may use it. Either way, nothing is loaded from Microsoft.
- **D2 · Message for a deactivated account.** LMS-50 AC15 says SSO should use "the same message class" as password login. For an inactive account, password login says only "Invalid email or password". With Microsoft the person has already proved who they are, so this spec tells them plainly: "Your Learning Hub account is turned off. Ask your administrator to turn it back on." If you prefer no disclosure, use the generic `sso_failed` text instead. The PO and tech lead must align AC15 with whichever you choose.
