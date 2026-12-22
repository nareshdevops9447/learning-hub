# LMS-17, LMS-25 and LMS-19 (STRETCH) test plan: user form validation

Owner: qa-engineer · Sprint 3 · Task T0 (plan), T7 (e2e) · Design: "Design notes (tech-lead)" under LMS-17, LMS-25 and LMS-19 in `docs/scrum/backlog.md`; UX: `docs/design/LMS-17-18-25-user-forms.md`; answer 4 in `docs/scrum/sprints/sprint-3-tasks.md` (exact messages).

- **API tests:** `test/user-validation.test.js` (new; T2 LMS-17, T3 LMS-25, T4 LMS-19, backend-developer A). One `describe` per story. In-process server, own temp `LMS_DB`, fresh users with unique emails. "Nothing saved" is checked in the DB: `SELECT COUNT(*) FROM users WHERE email = ?` for create, and the full row (name, role, `password_hash`, `failed_logins`, `locked_until`), the user's session count and unused `password_resets` count for edit.
- **E2E:** `test/e2e/account-security.e2e.cjs` (new, T7, qa-engineer): `describe('LMS-17 …')`, `describe('LMS-25 …')`, and `describe('LMS-19 (stretch)')` added only after T4 + T5b.
- Messages used below: `REQ` = `Name, email and password are required`; `EMAIL` = `Enter a valid email address`; `PW` = `Password must be at least 6 characters`; `ROLE` = `Role must be learner, instructor, manager or admin`; `REG` = `Name, email and a password of 6+ characters are required`; client text `Use at least 6 characters.`

---

## LMS-17: 6-character minimum on admin create (committed)

| AC | Test case | Expected | Automated test (`test/user-validation.test.js`, `describe('LMS-17')`) |
|---|---|---|---|
| 1 | `POST /api/users` with password `"1"`, `"12345"`, `"     "` (5 spaces, see note), `123456`, `true`, `false`, `0`, `["abcdef"]`, `{}` (one subtest per value) | 400 `PW`; no row with that email | "LMS-17 AC1: password <label> returns 400 PW and creates no user" |
| 2 | Exactly 6 characters `"abcdef"`; also 7 and a 200-character password | 201; login with the same string → 200 | "LMS-17 AC2: a 6-character password creates the user and signs in" |
| 3 | Password omitted, `null`, `""` | 400 `REQ` (unchanged) | "LMS-17 AC3: missing, null or empty password keeps the required message" |
| 4 | Add user form, password `abc`, Save | inline `Use at least 6 characters.` in `#ufPwErr`; `aria-invalid="true"`, `ufPwErr` first in `aria-describedby`, focus on `getByLabel('Password')`; **no** `POST /api/users` sent; no user created | e2e "LMS-17 AC4: a short password is refused inline on Add user without a request" |
| 4 (server) | Client check bypassed: `page.route` rewrites the body to `password: "12345"` so the **real** server answers | `PW` shown inline under Password, as is; no toast; form keeps its values; nothing created | e2e "LMS-17 AC4: a server 400 PW is shown inline under Password" |
| 4 (clear) | Typing after the error | error, `aria-invalid` and the describedby entry are cleared | e2e (same test, extra asserts) |

Note on `"     "` (5 spaces): too short, so `PW` under LMS-17. Six or more spaces is LMS-19 (stretch) and is accepted until T4 ships.

**Edge and security (LMS-17):**
| Case | Expected | Test |
|---|---|---|
| `0` and `false` (falsy non-strings) | `PW`, not `REQ` (design note: "missing" is only `== null` or `""`) | in the AC1 table |
| Password with leading/trailing spaces `" abcde"` (6 chars) | 201, stored untrimmed: login with `"abcde"` → 401, with `" abcde"` → 200 | "LMS-17: passwords are never trimmed on create" |
| Emoji / non-BMP `"😀😀😀"` (JS length 6, 3 visible characters) | 201 (length counts UTF-16 code units; see Ambiguities) | "LMS-17 edge: length counts UTF-16 code units" |
| Very large password (1 MB string, under the 2 MB body limit) | 201 or 400, never 500, response under 5 s | "LMS-17 edge: a 1 MB password does not crash the server" |
| Edit form client check (UX §2): non-empty 1–5 characters | inline `Use at least 6 characters.`, no `PUT` sent | e2e "LMS-17 UX: Edit user refuses a short new password inline" |
| Register, reset page and `PUT` unchanged by T2 (separability) | register with `123456` (number) still behaves as before T2 (accepted); reset with a number still coerced | "LMS-17 separability: register and reset are untouched until LMS-19" (remove/flip when T4 ships) |

---

## LMS-25: role validation (committed; AC5 declined → LMS-38)

| AC | Test case | Expected | Automated test (`describe('LMS-25')`) |
|---|---|---|---|
| 1 | `POST /api/users` (otherwise valid) with `role` `"root"`, `"Admin"`, `" admin"`, `""`, `5`, `null`, `true`, `[]`, `["admin"]`, `{}` | 400 `ROLE`; no user created | "LMS-25 AC1: POST with role <label> returns 400 and creates no user" |
| 1 | `PUT /api/users/:id` with `{ name: "Changed", role: <each value above> }` | 400 `ROLE`; DB row unchanged (name still the old one, role unchanged) | "LMS-25 AC1: PUT with role <label> returns 400 and saves no field" |
| 1 (cross LMS-18/9) | `PUT { password: "newpass1", role: "root" }` | 400 `ROLE`; password hash, lock, sessions and unused reset links all unchanged | "LMS-25 AC1: a bad role with a new password changes nothing (no session revoked, no link cancelled)" |
| 2 | `POST` with each of `learner`, `instructor`, `manager`, `admin`, and with `role` omitted | 201; stored role as sent, omitted → `learner` | "LMS-25 AC2: valid roles (and omitted → learner) create the user" |
| 2 | `PUT` with each valid role; `PUT` without `role` | 200; role as sent / unchanged | "LMS-25 AC2: PUT with a valid or omitted role behaves as before" |
| 2 | Instructor, manager, learner call `POST` and `PUT` with a bad role; no token | 403 (401 with no token) — authorisation before validation; nothing changes | "LMS-25 AC2: non-admins get 403 (not the role 400) and unauthenticated 401" |
| 3 | Full `npm test` | green; baseline files unedited | regression run (×3 by the orchestrator) |
| 4 | Validation-order table below, `POST` and `PUT` | first failing check by the order | "LMS-25 AC4: POST <case> returns <message>" / "LMS-25 AC4: PUT <case> returns <message>" (one subtest per row) |

### LMS-25 AC4: validation-order table

`POST /api/users` (order: required → email → password → role → 409 duplicate). "valid" = a fresh unique address; "dup" = an existing user's email.

| # | name | email | password | role | Expected |
|---|---|---|---|---|---|
| P1 | — | — | — | — | 400 `REQ` |
| P2 | — | `bad` | `1` | `x` | 400 `REQ` (name missing beats everything) |
| P3 | `N` | `"   "` (blank) | `1` | `x` | 400 `REQ` (blank email = missing, LMS-10) |
| P4 | `N` | `bad` | `""` | `x` | 400 `REQ` (empty password = missing) |
| P5 | `N` | `bad` | `1` | `x` | 400 `EMAIL` |
| P6 | `N` | `bad` | `abcdef` | `x` | 400 `EMAIL` |
| P7 | `N` | valid | `1` | `x` | 400 `PW` |
| P8 | `N` | valid | `123456` (number) | `x` | 400 `PW` |
| P9 | `N` | valid | `abcdef` | `x` | 400 `ROLE` |
| P10 | `N` | dup | `1` | `x` | 400 `PW` (400s before 409) |
| P11 | `N` | dup | `abcdef` | `x` | 400 `ROLE` (role before 409) |
| P12 | `N` | dup | `abcdef` | `learner` | 409 `Email already exists` |
| P13 | `N` | valid | `abcdef` | `manager` | 201 |

After every 4xx row: user count unchanged and no row with that email.

`PUT /api/users/:id` (order: authorisation → 404 → password → role → `tx`; PUT has no required fields and does not accept `email`).

| # | Caller / id | password | role | Expected |
|---|---|---|---|---|
| U1 | learner token, valid id | `1` | `x` | 403 |
| U2 | admin, unknown id | `1` | `x` | 404 `User not found` (current code looks the user up first; see Ambiguities) |
| U3 | admin | `1` | `x` | 400 `PW` |
| U4 | admin | `123456` (number) | `x` | 400 `PW` |
| U5 | admin | `abcdef` | `x` | 400 `ROLE` |
| U6 | admin | `""` (no change) | `x` | 400 `ROLE` |
| U7 | admin | omitted | omitted, `name: "Z"` | 200, only name changed |
| U8 | admin | `abcdef` | `admin` | 200; LMS-9 effects (sessions revoked, lock cleared) and LMS-18 (links cancelled) |

After every 4xx row: the row, sessions and unused reset links are unchanged.

### LMS-25 E2E (T7)
| Case | Test |
|---|---|
| Role select options read Learner / Manager / Instructor / Admin, values unchanged (`learner`…) | "LMS-25 UX: readable role labels, raw values sent" |
| `page.route` rewrites the body to `role: "root"`; the **real** server answers 400 → `ROLE` inline in `#ufRoleErr`, `aria-invalid` on the select, focus on it, form stays open with its values, no toast, nothing saved (Add and Edit) | "LMS-25: a server role 400 is shown inline on the select (Add and Edit)" |
| Several errors: client shows email first, then password (matches server order) | "LMS-25 AC4 UI: the first error by the order is the one shown" |
| 375px light/dark with the role error showing; `select[aria-invalid]` focus ring visible | "LMS-25 UX: role error fits at 375px in light and dark" |

---

## LMS-19: reject whitespace-only passwords (**STRETCH**: tasks T4 + T5b; if cut, this section is dropped and the separability test above stays)

Whitespace values `WS` = `"      "` (6 spaces), `"\t\t\t\t\t\t"`, `" \t \n  "`, `"\u00a0".repeat(6)`, `"\u2003".repeat(6)` (em space).

| AC | Test case | Expected | Automated test (`describe('LMS-19')`) |
|---|---|---|---|
| 1 | `POST /api/auth/register` with each `WS` | 400 `REG`; no user | "LMS-19 AC1: register refuses <label> with its own message and creates nothing" |
| 1 | `POST /api/users` with each `WS` | 400 `PW`; no user | "LMS-19 AC1: admin create refuses <label>" |
| 1 | `PUT /api/users/:id` with each `WS` | 400 `PW`; hash, sessions, lock, links unchanged | "LMS-19 AC1: admin edit refuses <label> and changes nothing" |
| 1 | `POST /api/auth/reset` with each `WS` | 400 `PW`; `/reset/check` with the same token still 200; then a valid reset succeeds | "LMS-19 AC1: reset refuses <label> and the token stays usable" |
| 2 | `" abc def "` on all four routes | accepted; login with `" abc def "` → 200, with `"abc def"` → 401 | "LMS-19 AC2: surrounding spaces are kept exactly, on every route" |
| 3 | Register form and reset page, password of 6 spaces | inline `Use at least 6 characters.` (`authPwErr` / `pwErr`), no API call | e2e "LMS-19 AC3: whitespace-only is refused inline on register and reset without a request" |
| side effect | register and reset with a number `123456` | now 400 (PO informed) | "LMS-19: register and reset refuse a non-string password" (replaces the LMS-17 separability test) |
| edge | 5 spaces + `"a"` (`"     a"`) | accepted (has a non-space) | in the AC2 test |

---

## Regression guard (baseline, must stay green and unedited)
- `test/users.test.js`: all "LMS-9 AC1…AC7" and "LMS-10 AC1…AC5", "LMS-10: a UNIQUE violation on the insert (concurrent duplicate) returns 409, not 500", "LMS-10 migration…".
- `test/auth.test.js`: all LMS-7 tests (AC1–AC14, "AC13: short password returns 400 and the token stays usable", "reset check: …").
- `test/api.test.js` "auth: bad password rejected, good one accepted".
- `test/e2e/validation.e2e.cjs`: all "LMS-10 …" tests, incl. "LMS-10 robustness: double-clicking Save on Add user creates one user…" (LMS-24 will turn its diagnostic into an assertion).
- `test/e2e/auth.e2e.cjs`: "AC15 + AC16 …", "AC16 at 375px …", "security: a user name with HTML is escaped…".

## Ambiguities / flags
1. **"6 characters" vs UTF-16 code units.** `p.length >= 6` counts code units, so `"😀😀😀"` (3 visible characters) passes. The plan asserts current behaviour; PO to confirm if "characters" means code points.
2. **`PUT` 404 vs validation order.** AC4 lists only validation steps; the code returns 404 before validation (U2). The plan pins 404 first.
3. **`PUT` ignores `email`.** AC4 names "email" for both routes, but `PUT` neither validates nor saves an email; the PUT table has no email row. Confirm that is intended (the Edit form's email field, if any, is not saved).
4. **Name not validated beyond presence.** `name: "   "` or `name: 123` passes the required check on `POST`. Out of scope for these stories; recorded for the backlog, not a test failure.
5. **Very large passwords** are accepted up to the 2 MB body limit (`scryptSync`). The edge test only asserts no 500 and a bounded time; a maximum length is a PO decision.
6. LMS-19 AC1 "for reset, the token stays usable" is tested by `/reset/check` 200 plus a successful later reset.

## Sprint 2 retro rules applied to this plan
- "Green" is accepted only after the **orchestrator** re-runs `npm test` ×3 and `npm run e2e`.
- Timing assertions use the **server's clock** (stored timestamps), never a test-side `Date.now()`.
- Mutation checks (for example: drop the role check and confirm the AC1 tests fail) run **only in scratchpad copies** (`git archive` into the scratchpad), never in the working tree.
- Temp servers only in-process, through the e2e harness, or a shell with `trap 'kill $PID' EXIT`; no stray `server/server.js`.
- Baseline files are never edited to make these stories pass; new tests go in `test/user-validation.test.js` and `test/e2e/account-security.e2e.cjs`.
