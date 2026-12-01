# LMS-10 test plan: Validate email format on registration and user create

Owner: qa-engineer · Sprint 2 · Task T4 · Design: "Design notes (tech-lead)" under LMS-10 in `docs/scrum/backlog.md`; UX: `docs/design/LMS-10-email-validation.md`

- **API tests:** `test/users.test.js` (T2, backend-developer; shared with LMS-9). In-process server, own temp `LMS_DB`, fresh users only. Unique addresses per test (`<tag><seq>@test.local`).
- **Migration tests:** same file, re-running `server/db.js` in a child process on the same `LMS_DB` (pattern of the LMS-7 idempotency test in `test/auth.test.js`).
- **E2E tests:** `test/e2e/validation.e2e.cjs` (T9, qa-engineer), via `startServer()` in `test/e2e/helpers.cjs`; `--trace off`; no `pageerror` on any page.

Rule under test: after trimming, valid = at most 254 chars and `^[^\s@]+@[^\s@]+\.[^\s@]+$`.

## Acceptance criteria to tests (API)

| AC | Test case | Expected | Automated in `test/users.test.js` |
|---|---|---|---|
| 1 | Table over **both** `POST /api/auth/register` (no token) and `POST /api/users` (admin): `ana`, `@lms.local`, `ana@`, `ana@lms`, `ana @lms.local`, `ana@lms .local`, `a@b@lms.local`, 255-char address (`'a'.repeat(245)+'@lms.local'`), `5`, `["a@b.co"]` | 400 `Enter a valid email address`; `users` row count unchanged | "LMS-10 AC1: register rejects <value>" / "LMS-10 AC1: admin create rejects <value>" |
| 1 (extra) | `{}` (object), `true`, `null` with other fields present, tab/newline inside (`"ana\t@lms.local"`, `"ana@lms\n.local"`) | 400 `Enter a valid email address` (`null` → required message) | "LMS-10 AC1: extra invalid values" |
| 1 (boundary) | Exactly 254 chars after trim (`'a'.repeat(244)+'@lms.local'`), and 254 chars + surrounding spaces | 201 (limit applies to the trimmed value) | "LMS-10 AC1: 254 characters is accepted" |
| 1 (required) | email missing, `""`, `"   "` (whitespace only), on both routes | today's messages unchanged: register `Name, email and a password of 6+ characters are required`; admin `Name, email and password are required` | "LMS-10 AC1: missing or empty email keeps the required message" |
| 1 (order) | Register with invalid email **and** a 3-char password | required message (the required check runs first, per design) | same test |
| 2 | `"  Ana.Silva+x@LMS.Local "` on register and on admin create | 201; response `user.email` / created user = `ana.silva+x@lms.local`; `GET /api/users` shows it; DB row equals it | "LMS-10 AC2: email is trimmed and lower-cased on register" / "... on admin create" |
| 2 (login) | Then log in with the original mixed-case spaced string | 200 | same tests |
| 3 | Fresh user `case3@test.local`; login with `" CASE3@TEST.LOCAL "` | 200 | "LMS-10 AC3: login ignores case and surrounding spaces" |
| 3 (lockout) | 5 wrong-password logins alternating `CASE4@test.local`, ` case4@TEST.local `, `case4@test.local` | 5th → account locked; 6th with right password in any case → 423; one DB row with `failed_logins` ≥ 5 | "LMS-10 AC3: lockout counts every case variant against one account" |
| 3 (neg) | Login with `email: 5` / `[]` / missing | 401 `Invalid email or password` (no 500, no 400) | "LMS-10 AC3: non-string login email is a plain 401" |
| 4 | Insert `Mixed@Case.Test` straight into the DB (with a hashed password via `hashPassword`) | login with `mixed@case.test` and `MIXED@CASE.TEST` → 200 | "LMS-10 AC4: legacy mixed-case row can log in in any case" |
| 4 | Register `mixed@case.test`; admin create `MIXED@case.test` | 409 `Email already registered` / 409 `Email already exists`; no new row | "LMS-10 AC4: legacy mixed-case row blocks a case-variant duplicate" |
| 5 | Existing `dup5@test.local`; register / create `DUP5@test.local`, `" dup5@test.local "`, `" DUP5@TEST.LOCAL\t"` | 409 with the route's text; row count unchanged | "LMS-10 AC5: case or space variants of an existing email are 409" |
| 5 (race) | Two concurrent registers of the same new address (`Promise.all`), one upper-case | exactly one 201, the other 409 (never 500) | "LMS-10 AC5: concurrent duplicate registration returns 409, not 500" |
| design | `emailHint` guard: insert a legacy row `legacy-no-at` (no `@`), issue a reset link, `POST /api/auth/reset/check` | 200 with `email_hint` = `'•••'`-style, no 500 | "LMS-10 m8: email hint survives an address without @" |

## Migration (design, AC4 mechanism)

| Case | Expected | Test name |
|---|---|---|
| Insert `' pad@x.test '` straight into the DB; re-run `server/db.js` in a child process | stored as `pad@x.test`; child exits 0 | "LMS-10 migration: trims stored emails" |
| Run it again | no-op, exit 0, rows identical | "LMS-10 migration: is idempotent" |
| Collision: `'coll@x.test'` and `' coll@x.test'` both present | startup does **not** throw; the padded row is left unchanged; stderr has a count-only warning that contains no address (`assert(!stderr.includes('coll@'))`) | "LMS-10 migration: a colliding pair is left alone" |
| Collision by case: `'Coll2@x.test'` and `' coll2@x.test'` | Same as above (NOCASE makes them collide after trim) | same test |

## Acceptance criteria to tests (E2E, T9)

All in `test/e2e/validation.e2e.cjs`. Forms: **Create account** (`renderLogin('register')`, `#authEmail`, `#authEmailErr`) and People → **Add user** (`#uf`, `#ufEmail`, `#ufEmailErr`), signed in as admin.

| AC | Test case | Expected | Test name |
|---|---|---|---|
| 6 | Register form: fill Name, `ana@lms` (via `getByLabel('Email')`), password; record requests with `page.on('request')`; submit | **no** request to `/api/auth/register`; `#authEmailErr` text `Enter a valid email address`; email input `aria-invalid="true"`, `aria-describedby="authEmailErr"`; `document.activeElement` is the email input; all typed values kept (email exactly as typed, password kept); no browser validation bubble (form has `novalidate`: assert `form.noValidate === true`); `#err` alert empty | "LMS-10 AC6: register form blocks an invalid email without calling the API" |
| 6 | Add user form, same checks with `#ufEmail` / `#ufEmailErr`, no request to `POST /api/users`, form stays open, no **Saved** toast | | "LMS-10 AC6: Add user form blocks an invalid email without calling the API" |
| 6 (API 400) | `page.route('**/api/auth/register', …400 {error:'Enter a valid email address'})` with a client-valid email | same inline treatment as the client error | "LMS-10 AC6: an API 400 is shown inline the same way" (both forms) |
| 6 (clear) | Type in the email field after an error | error text cleared, `aria-invalid` and `aria-describedby` removed; no validation while typing or on blur | "LMS-10 AC6: editing the email clears the error" |
| 6 (empty) | Submit with email empty | no inline error; request **is** sent; server "required" message in `#err` / toast as today | "LMS-10 AC6: empty email keeps the server required message" |
| UX 409 | Register an existing address (`ADMIN@lms.local`) | inline `Email already registered` under Email (Add user: `Email already exists`) | "LMS-10 UX: 409 is shown inline under Email" |
| UX success | Register `"  New.User@Test.Local "` | signed in, dashboard shown; People (admin) lists `new.user@test.local` | "LMS-10 UX: valid mixed-case email registers and is listed lower-case" |
| 7 (label, retro item 8) | `page.getByLabel('Email')` on both forms | exactly one match each (`exact: true` if a "Email" substring elsewhere would collide) | in each AC6 test |
| 7 (375px) | Viewport 375×812, `colorScheme` light and dark, error showing on each form | no horizontal overflow; error below the input, not overlapping the next label (bounding boxes); screenshots to the scratch output dir | "LMS-10 AC7: both forms work at 375px in light and dark with the error showing" |
| 7 (TZ, retro item 8) | Run the register flow once in a `timezoneId: 'America/Los_Angeles'` context | same result (no date logic in this story; cheap guard, shares the LMS-11 TZ context) | in the TZ context of the file |
| regression | Sign-in form: no format check, ` LEARNER@LMS.LOCAL ` with the right password signs in; wrong password still clears the password field (LMS-7) | | "LMS-10 regression: sign-in accepts case and spaces" |

## Security and robustness (exploratory)

| Case | Expected |
|---|---|
| XSS: register name `<img src=x onerror=alert(1)>` and email `<b>x</b>@x.co` (valid by the regex: no space or `@` in the local part) | stored; People and any email display render as text; no dialog, no `pageerror` |
| Email error message rendered via `esc()` (forced 400 with `error:'<img src=x onerror=alert(1)>'` through `page.route`) | shown as text |
| 2 MB+ body | 413 |
| 100 KB email string | 400 quickly, no 500 |
| Non-ASCII local part (`Ä@x.co`) | stored as sent except ASCII folding (IDN out of scope); record behaviour only |
| Register while signed in / repeated double-click on submit | one user created, second response 409; button disabled while pending |
| `PUT /api/users/:id {email:'x'}` | ignored (email not editable; out of scope) — confirm no change |

## Demo-seed data check (T4 deliverable)

Fresh seed (temp `LMS_DB`, `server/db.js` imported, no server started) at commit `ea44d45`, 2026-12-01T14:36Z, 5 users:
- `SELECT COUNT(*) FROM users WHERE email <> trim(email)` → **0** untrimmed emails.
- `SELECT COUNT(*) FROM users WHERE email <> lower(email)` → 0 mixed-case.
- `SELECT COUNT(*) FROM users WHERE email NOT LIKE '%_@_%._%'` → 0 obviously malformed.

## Ambiguous / untestable
- **Story title says "create/edit"** but the notes put `PUT /api/users/:id` out of scope. Tests cover create only; the title could mislead the PO at acceptance.
- **Trailing dot / dot right after `@`** (`ana@lms.local.`, `ana@.local`, `a@b..c`) pass the AC's regex. The AC defines the rule exactly, so these are accepted by design; QA records them, does not file bugs.
- **"A 400 from the API is shown the same way"** (AC6) cannot be reached with real input, because client and server use the same rule; only testable with `page.route`.
- **AC4** is "a live database that already holds a mixed-case email": NOCASE already guarantees this, so the test simulates it by direct insert. The idempotency and collision behaviour of the trim migration is not in any AC (design only) but is tested because it runs at every startup.
- **AC7 "work at 375px"**: same objective proxy as LMS-11 (no overflow, not clipped, operable); visual quality belongs to the UX review (T10).
- Tab/newline in the **surrounding** whitespace: JS `trim()` removes them, SQLite `trim()` in the migration removes spaces only. A stored `'x@y.z\t'` would survive the migration. The API stored raw input before this sprint, so such rows are possible on a live DB; the seed has none. Flagged for the tech lead (use `trim(email, ' ' || char(9,10,13))` if it matters).
