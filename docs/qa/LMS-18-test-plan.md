# LMS-18 test plan: An admin password change cancels the user's outstanding reset links

Owner: qa-engineer · Sprint 3 · Task T0 (plan), T7 (e2e) · Design: "Design notes (tech-lead)" under LMS-18 in `docs/scrum/backlog.md`; UX: `docs/design/LMS-17-18-25-user-forms.md` §4 (warning and toast copy).

- **API tests:** `test/reset-links.test.js` (new, T1, backend-developer A). In-process server, own temp `LMS_DB`, fresh users only. Unused-link counts read from the DB with `DatabaseSync` (`SELECT COUNT(*) FROM password_resets WHERE user_id = ? AND used_at IS NULL`).
- **E2E:** `test/e2e/account-security.e2e.cjs` (new, T7, qa-engineer), `describe('LMS-18 admin password change UI')`.
- **Review:** AC4 (single transaction) is checked by the tech lead in T28, backed by a scratch-copy mutation (below).

Setup: admin token; fresh learner **U** with two sessions (two logins); a reset link for U from `POST /api/users/:id/reset-link` (token **T1**); a second fresh learner **V** with its own link (**TV**) as a bystander.

## Acceptance criteria to tests

| AC | Test case | Expected | Automated test (`test/reset-links.test.js` unless stated) |
|---|---|---|---|
| 1 | Issue T1, then admin `PUT /api/users/U { password: "newpass1" }` | 200 `{ ok: true }`; `POST /api/auth/reset/check {token:T1}` → 400 `Invalid or expired reset link`; `POST /api/auth/reset {token:T1, password}` → 400 same message; unused rows for U = 0; login with `newpass1` → 200; old password → 401 | "LMS-18 AC1: an admin password change cancels the outstanding link (check and reset both 400); the new password works" |
| 1 (scope) | Same, with V's link TV outstanding | TV still 200 on `/reset/check`; V's unused count still 1 | "LMS-18 AC1: other users' links are untouched" |
| 1 (audit) | U has a **used** link row before the change | the used row is still there afterwards (audit trail) | "LMS-18 AC1: used reset rows are kept" |
| 1 (self) | Admin sets their **own** password while holding a link for themselves | own unused links deleted; calling session kept (LMS-9 AC3) | "LMS-18 AC1: an admin changing their own password also cancels their own links" |
| 2 | `PUT` with no `password`, with `""`, with `null` (each with a name change) | 200; `/reset/check {T1}` → 200 and `/reset` with T1 then works (fresh link per case) | "LMS-18 AC2: a PUT without a password (absent, "", null) keeps the link usable" |
| 2 (neg) | `PUT { password: "12345" }` (400) and `PUT { password: "newpass1", role: "root" }` (400, LMS-25) | 400; link still usable; password unchanged; sessions intact | "LMS-18 AC2: a rejected PUT (short password or bad role) cancels nothing" |
| 3 | After AC1, issue a new link T2, then reset with it | `/reset/check` 200, `/reset` 200, login with the reset password 200, admin password now 401 | "LMS-18 AC3: a link issued after the admin change works normally" |
| 4 | Password, lock clear, session revocation and link deletion in one `tx` | Review: the `DELETE FROM password_resets…` is inside the existing `tx` after the session delete. **Mutation (scratchpad copy only):** throw right after the reset delete → `PUT` 500; then password hash, `failed_logins`, `locked_until`, sessions and U's unused link are all unchanged | T28 review + scratch-copy mutation (QA, recorded in T7 report) |

## Negative, edge and security cases

| Case | Expected | Automated test |
|---|---|---|
| Non-admin (instructor, manager, learner) `PUT` with a password | 403; link still usable | "LMS-18: non-admins get 403 and the link survives" |
| No token / expired session | 401; nothing changes | same test |
| Unknown user id | 404 `User not found` (unchanged LMS-9 AC7) | covered by baseline `test/users.test.js` "LMS-9 AC7: unknown user id returns 404 User not found" |
| Concurrency: `PUT` new password and `POST /api/auth/reset {T1}` sent together (`Promise.all`), 10 rounds with fresh links | in every round the **admin's** password logs in afterwards (either the reset lost the race and got 400, or it ran first and was overwritten); never a 500 | "LMS-18: a reset racing an admin change never leaves the reset password in force" |
| Re-submit: same `PUT` twice | both 200; no error from an already-empty link set | "LMS-18: repeating the admin change is harmless" |
| Expired link (backdated `expires_at`) then admin change | 400 before and after (unchanged); row deleted only if unused | covered by the AC1 test (extra assert) |

## E2E (T7, `test/e2e/account-security.e2e.cjs`)
| UX item | Test |
|---|---|
| Edit user, typing a new password shows `#ufPwWarn` "Saving signs {first} out on every device and cancels any reset link you sent them…"; it is in `aria-describedby` while shown and removed when the field is emptied; Save reads "Save and sign out {first}" | "LMS-18 UX: the warning and the Save label follow the password field" |
| Editing yourself: "Saving signs you out on your other devices. You stay signed in here."; Save stays "Save" | "LMS-18 UX: self-edit warning has no reset-link text" |
| Success toast "Password changed. {Name} is signed out everywhere, and any reset link you sent them no longer works." (+ "{Name} is unlocked." when the row was Locked); the old link then shows the invalid state on the reset page | "LMS-18 UX: success toast, and the old link no longer works in the browser" |
| 375px light/dark, no page errors, HTML in the user name renders as text | "LMS-18 UX: warning fits at 375px in light and dark; names are escaped" |

## Regression guard (baseline, must stay green and unedited)
- `test/users.test.js`: all "LMS-9 AC1…AC7" tests (sessions revoked, lock cleared, own session kept, `""`/`null` = no change, short password 400, exact 6 accepted, 404, 403/401).
- `test/auth.test.js`: "AC8 + AC14", "AC10: issuing a second link invalidates the earlier unused one", "AC11", "AC12" (both), "AC13: short password returns 400 and the token stays usable", "reset check: …", "inactive user: …".
- `test/e2e/auth.e2e.cjs`: "AC15 + AC16: Create reset link -> Copy -> … old links invalid", "AC16 …" tests.

## Ambiguities / notes
- AC4 is not black-box testable; it relies on review plus the scratch-copy mutation.
- Behaviour when the admin's `PUT` races the user's reset is not specified by the AC; the plan asserts the safe outcome (the admin's password wins), which follows from the design.

## Sprint 2 retro rules applied to this plan
- "Green" is accepted only after the **orchestrator** re-runs `npm test` ×3 and `npm run e2e`; the agent's own claim is not enough.
- Timing assertions use the **server's clock** (stored timestamps such as `expires_at`, `used_at`), never a test-side `Date.now()`.
- Mutation checks run **only in scratchpad copies** (`git archive` into the scratchpad), never in the working tree.
- Temp servers only through the in-process pattern or the e2e harness (`startServer()` with the parent-death watchdog), or a shell with `trap 'kill $PID' EXIT`; no stray `server/server.js` after a run (`docs/qa/temp-servers.md`).
- Baseline files (`test/users.test.js`, `test/auth.test.js`, existing e2e) are never edited to make this story pass.
