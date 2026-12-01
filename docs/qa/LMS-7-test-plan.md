# LMS-7 test plan: Account lockout and admin-issued password reset

Owner: qa-engineer · Sprint 1 · Task T5 · Design: ADR-0003, `docs/design/LMS-7-lockout-password-reset.md`

API tests live in `test/auth.test.js` (T1). UI tests go in `test/e2e/auth.e2e.cjs` (T10). Lockout tests use **fresh users** created via `POST /api/users`, never the seeded demo accounts.

## Lockout

| AC | Test case | Expected | Automated in |
|---|---|---|---|
| 1 | 5 wrong passwords for a fresh user | each 401 `Invalid email or password`; then `locked_until` ≈ now+15 min | auth.test.js "AC1: …" |
| 2 | Locked user, correct password | 423 with exact lock message + `locked_until` ISO; no session row; lock not extended; counter not incremented | "AC2: …" |
| 2 (neg) | Locked user, wrong password | still 423 (password never checked) | "AC2: …" |
| 3 | 1–4 failures then correct password | 200 + token; counter 0 | "AC3: …" |
| 4 | Lock expiry backdated in DB, correct password | 200; counter 0 | "AC4: expired lock lets…" |
| 4 (edge) | Expired lock, then a wrong password | counter restarts at 1, no instant relock | "AC4: after an expired lock…" |
| 5 | Unknown email, called many (>5) times; inactive user | always 401, never 423; nothing stored | "AC5: …" |
| — (sec) | Lock fields never leak via login response, `/api/me`, `POST /api/users` | no `failed_logins` / `locked_until` | "lock fields never leak…" |
| 6 | Admin unlock | 200, lock + counter cleared, user logs in at once; idempotent | "AC6: …" |
| 6 (neg) | Instructor/manager/learner unlock → 403; unknown id → 404 | | "AC6: …" |
| 7 | Admin `GET /api/users` | each user has boolean `locked`, `locked_until` ISO or null; no `failed_logins` | "AC7: …" |
| — (edge) | Concurrency: 10 parallel wrong logins | counter ends ≥ 5, account locked (atomic UPDATE) | exploratory / to add |

## Reset link

| AC | Test case | Expected | Automated in |
|---|---|---|---|
| 8 | Admin creates link | 201 `{url:"<origin>/#/reset/<64 hex>", expires_at ≈ now+24h ISO}` | "AC8 + AC14: …" |
| 8 (edge) | Origin from `X-Forwarded-Proto`/`Host`, or `PUBLIC_URL` (trailing `/` stripped) | | "AC8: origin comes from…" |
| 9 | Instructor/manager/learner → 403; unauthenticated → 401; unknown id → 404 | | "AC9: …" |
| 10 | Second link for same user | first token → 400, second works | "AC10: …" |
| 11 | Valid token + 6+ char password | 200; new pw logs in; old pw 401; lock + counter cleared; old bearer token → 401 on `/api/me` | "AC11: …" |
| 12 | Used / expired (backdated) / unknown / malformed token | 400 `Invalid or expired reset link`; password unchanged | "AC12: used, expired…" |
| 12 (race) | Two concurrent submits of one token | exactly one 200 | "AC12: concurrent double-submit…" |
| 13 | Valid token, 5-char password | 400 `Password must be at least 6 characters`; token still usable afterwards | "AC13: …" |
| 14 | DB `password_resets.token_hash` is 64 hex, equals sha256(token), never the plaintext | | "AC8 + AC14: …" |
| — | `POST /api/auth/reset/check` valid → 200 `{valid, email_hint, expires_at}` and does not consume; invalid → single 400 | | "reset check: …" |
| — | Inactive user: link can be issued and used, login still 401 | | "inactive user: …" |
| — | Migrations idempotent on an existing DB | | "migrations are idempotent…" |
| — (edge) | Very large password (e.g. 100 KB) / non-string token (number, object) | 400 or 200, never 500 | exploratory |

## UI (T10, `test/e2e/auth.e2e.cjs`)

| AC | Test case |
|---|---|
| 15 | Admin on People: "Create reset link" opens a dialog with read-only link input, Copy button and expiry; Copy puts the link on the clipboard (or selects the text as fallback) |
| 15 | Lock a fresh user via 5 bad logins → People shows "Locked" badge and "Unlock"; click Unlock → badge gone, user can sign in |
| 15 (neg) | Manager / instructor do not see Create reset link or Unlock |
| 16 | Open the link in a new (signed-out) context → two password fields → matching 6+ chars → success message + link to sign in → new password works |
| 16 (neg) | Mismatched passwords → inline error and **no** request to `/api/auth/reset` (asserted with `page.on('request')`) |
| 16 (neg) | Short password → client-side error, no API call |
| 16 (neg) | Invalid / used / malformed token (`#/reset/abc`) → "This reset link is invalid or has expired. Ask your administrator for a new one." straight away |
| 16 (edge) | Reset page works while another user is signed in in the same browser |
| 17 | Login page shows "Forgot your password? Ask your administrator for a reset link." |
| 17 | 6th login attempt with the right password shows the 423 lock message (+ "about N minutes") |
| all | No page errors; 375px width in light and dark mode; all user text escaped (create a user named `<img src=x onerror=alert(1)>` and open People) |
| regression | Re-run `test/e2e/journeys.e2e.cjs` after the UI change |
