# ADR-0003: Account lockout state and admin-issued reset tokens

- **Status:** Accepted, Sprint 1 planning, 2026-11-30
- **Story:** LMS-7

## Context
LMS-7 adds two things:
- **lockout:** 5 consecutive failures lock the account for 15 minutes, with a 423 response;
- **admin-issued single-use reset links:** valid for 24 hours; the newest link wins; a reset revokes all sessions.

There is no email server, and no runtime dependencies are allowed. Bearer sessions live in the `sessions` table.

## Decision
1. **Lock state lives on `users`.** Columns: `failed_logins INTEGER NOT NULL DEFAULT 0` and `locked_until TEXT` (SQLite UTC datetime).
   - They are added through an idempotent `addColumn()` helper (`PRAGMA table_info` check), because SQLite has no `ADD COLUMN IF NOT EXISTS`.
   - The failure counter and lock are set in **one atomic `UPDATE … SET failed_logins = failed_logins + 1, locked_until = CASE …`**, so concurrent bad logins cannot skip the threshold.
   - There is no separate attempts table and no IP tracking (both out of scope).
2. **While locked, the password is not verified.** The 423 is returned without running scrypt, and the lock is not extended. The 423 body includes `locked_until` (ISO) for the UI. Unknown and inactive emails always get 401 and write nothing.
3. **Reset tokens:**
   - A token is 32 bytes from `crypto.randomBytes`, hex-encoded. Only `sha256(token)` is stored, in `password_resets.token_hash` (UNIQUE).
   - SHA-256 without salt is enough, because the token has 256 bits of entropy (scrypt is for low-entropy passwords).
   - Lookup is by hash, so there is no timing-sensitive comparison of secrets.
4. **Newest link wins.** Issuing a link deletes the user's unused rows.
5. **Single use is race-safe.** `UPDATE password_resets SET used_at = … WHERE id = ? AND used_at IS NULL` must report `changes === 1` inside the same transaction that changes the password, clears the lock and runs `DELETE FROM sessions WHERE user_id = ?`.
6. **Tokens never travel in a URL path to the server.**
   - The user-facing link is `/#/reset/<token>`. The fragment is never sent in HTTP requests.
   - The API takes the token only in JSON bodies: `POST /api/auth/reset` and `POST /api/auth/reset/check`. This keeps tokens out of reverse-proxy access logs.
   - The pre-check returns a uniform 400 for unknown, used and expired tokens.
7. **The link origin** comes from the `PUBLIC_URL` env var when set, otherwise from the request `Host` (plus `X-Forwarded-Proto`). Production should set `PUBLIC_URL`.

## Consequences
- **Positive:**
  - No new tables except `password_resets`.
  - Plaintext tokens never persist.
  - Behaviour is deterministic and testable: tests backdate `locked_until` and `expires_at` directly in the DB.
- **Negative, accepted for an internal LMS:**
  - **Lockout DoS:** anyone who knows an email can lock it for 15 minutes; the admin can unlock.
  - **Account enumeration:** the 423 response and the shorter response time for unknown emails reveal which emails exist.
  - The admin sees the plaintext link once, at issue time, and is trusted to hand it over out-of-band.
- **Follow-ups (not this sprint):**
  - Revoke sessions when an admin overwrites a password through `PUT /api/users/:id`.
  - Add an audit log.
  - Purge `password_resets` rows that are used or expired.
