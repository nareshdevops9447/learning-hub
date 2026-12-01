# LMS-9 test plan: Admin password change revokes the user's sessions and clears the lock

Owner: qa-engineer · Sprint 2 · Task T4 · Design: "Design notes (tech-lead)" under LMS-9 in `docs/scrum/backlog.md`

API only. Tests live in **`test/users.test.js`** (new, T1, backend-developer; shared with LMS-10). The file runs in its own process with its own temp `LMS_DB` (in-process server, as `test/auth.test.js` does). Every test uses **fresh users** created with `POST /api/users`; seeded accounts are only used to obtain the admin token and are never locked, edited or have their password changed. No UI change: the existing e2e journeys (`test/e2e/journeys.e2e.cjs`, Edit user) must stay green (T9 regression).

Helpers the file needs (suggested): `freshUser()`, `login(email, pw)` returning a token, `me(token)` returning the status of `GET /api/me`, `userRow(id)`, `sessionCount(id)`, `lock(u)` (5 wrong logins).

## Acceptance criteria to tests

| AC | Test case | Expected | Automated in `test/users.test.js` |
|---|---|---|---|
| 1 | Fresh user logs in twice (tokens T1, T2); admin `PUT /api/users/:id {password:"newpass1"}` | 200 `{ok:true}`; `GET /api/me` with T1 → 401 and with T2 → 401; login with `newpass1` → 200; login with old password → 401; `sessionCount(id)` = 0 before the new login | "LMS-9 AC1: admin password change revokes every session of the user" |
| 1 (edge) | Same, but the user has **no** sessions | 200, nothing else fails | same test or "LMS-9 AC1: works when the user has no sessions" |
| 1 (iso) | Another user's session (fresh user B) and the admin's own session survive a change to user A | B's token → 200; admin's token → 200 | "LMS-9 AC1: other users' sessions are untouched" |
| 2 | User locked via 5 wrong logins; admin sets new password | `GET /api/users` row `locked:false`, `locked_until:null`; DB `failed_logins = 0`, `locked_until IS NULL`; login with new password → **200** (not 423) | "LMS-9 AC2: new password clears a full lock" |
| 2 | User with 1–4 failed attempts (use 3); admin sets new password | DB `failed_logins = 0`; a further 4 wrong logins do **not** lock (counter restarted) | "LMS-9 AC2: new password resets a partial failure count" |
| 3 | Fresh **admin** (created with `role:'admin'`) logs in twice (A, B); `PUT /api/users/<own id>` with token A | 200; A → 200 on `/api/me`; B → 401; new password logs in | "LMS-9 AC3: own password change keeps the calling session only" |
| 4 | `PUT` with no `password` key (`{name:'Renamed'}`) | 200; name changed; user's token → 200; `password_hash` byte-identical; `failed_logins`/`locked_until` unchanged (start from a user with 2 failures) | "LMS-9 AC4: name/role change without password keeps sessions, hash and lock" |
| 4 | `password: ""` | same as above | same test, table-driven over `[undefined, "", null]` |
| 4 | `password: null` | same as above | same |
| 4 (edge) | Locked user, `PUT {role:'learner'}` without password | lock still present (`locked:true`), login still 423 | "LMS-9 AC4: lock is unchanged when no password is sent" |
| 5 | `{name:'X', password:'12345'}` | 400 `Password must be at least 6 characters`; name **not** 'X'; hash, session count, `failed_logins`, `locked_until` unchanged; user token → 200 | "LMS-9 AC5: short password rejects the whole request" |
| 5 (neg) | Non-string password: `123456` (number), `true`, `["abcdef"]`, `{}` | 400 same message, nothing saved | "LMS-9 AC5: non-string password is rejected" |
| 5 (edge) | Exactly 6 chars `"abcdef"` | 200 (boundary) | "LMS-9 AC5: 6 characters is accepted" |
| 5 (edge) | `false` / `0` | 400 (non-empty, non-string per design), never a silent no-op | in "non-string password" table |
| 6 | Single transaction | **Not automated** (AC says the tech lead confirms in review, T11). QA checks only that the 400 path writes nothing (AC5 test) | T11 review |
| 7 | Unknown id `PUT /api/users/999999 {password:'newpass1'}` as admin | 404 `User not found` | "LMS-9 AC7: unknown user is 404" |
| 7 (neg) | Instructor, manager, learner (fresh users of each role) | 403; target user's sessions and hash unchanged | "LMS-9 AC7: non-admins get 403 and nothing changes" |
| 7 (neg) | No token / expired (deleted) session token | 401 | "LMS-9 AC7: unauthenticated is 401" |

## Negative, security and edge cases (exploratory unless noted)

| Case | Expected |
|---|---|
| Revoked token reused on a write endpoint (e.g. `POST /api/enrollments`) after the change | 401, not just on `/api/me` (add to the AC1 test: one extra call) |
| Two concurrent `PUT`s with different passwords for one user | both 200; exactly one of the two passwords works afterwards; no 500; sessions = 0 |
| User logs in **during** the admin's change (race) | the new session either survives with the new password only, or is revoked; never a session created with the old password after the 200 |
| Re-submitting the same `PUT` twice | both 200, idempotent; second call revokes any session created in between |
| Very large password (~1.5 MB string, under the 2 MB body limit) | 200 or 400, never 500, server stays responsive (scrypt cost) |
| Body over 2 MB | 413 `Body too large` |
| Malformed JSON / array body | 400 `Invalid JSON`, nothing saved |
| Password of 6 spaces `"      "` | Accepted by the design (non-empty, length 6). See "ambiguous" below |
| Pending reset link (`POST /api/users/:id/reset-link`) issued before the admin change | Not in the AC. Record current behaviour (link still usable?) and raise with the PO if it is |
| Response bodies (`PUT`, `GET /api/users`) never contain `password_hash` or `failed_logins` | asserted in AC2 test |

## Ambiguous / untestable
- **AC6** is review-only by the AC's own wording (no fault injection). QA will not mark it covered; T11 must record it.
- Whitespace-only passwords (`"      "`) pass the 6-character rule. Register and reset behave the same today, so this is consistent, but the PO may want to decide.
- Whether an admin password change should also invalidate outstanding reset links is not stated (out of scope by omission). Exploratory only.

## Regression
`npm test` (all files) and `npm run e2e` (journeys "Edit user" path) after T1.
