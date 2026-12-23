# ADR-0010: Microsoft Entra ID single sign-on (OpenID Connect)

- **Status:** Proposed (design for LMS-50, LMS-51, LMS-52; no product code yet).
- **Date:** 2026-12-23. **Author:** tech-lead (task SSO-TL).
- **Related:** ADR-0003 (sessions, lockout, reset tokens), ADR-0008 (HttpOnly cookie sessions, LMS-41), ADR-0009 (security headers and CSP), backlog "Epic: Microsoft Entra ID single sign-on".
- **Decided by the stakeholder (not reopened here):** provider Microsoft Entra ID (a developer tenant); authorization-code flow with PKCE; SSO is an additional login method and password login stays; existing users only (SSO never creates an account); zero runtime dependencies (`node:crypto` and the global `fetch`); tests never contact Microsoft.

## Context

Verified in the repository at HEAD (27e4e4a):

- **One session function.** `createSession(userId)` makes 32 random bytes, inserts `sessions(token, user_id, expires_at = now + 7 days)` and returns the token (`server/server.js:165-169`). Password login, register and nothing else call it (`server.js:204`, `server.js:270`). `authenticate()` reads only the `Authorization: Bearer` header and requires `u.active = 1` (`server.js:49-56`).
- **Password login and lockout.** `POST /api/auth/login` selects `FROM users WHERE email = ? AND active = 1` (NOCASE column), answers 423 without verifying when `locked_until` is in the future, counts failures atomically and locks for 15 minutes after 5 (`server.js:185-205`, constants `server.js:177-179`). An expired lock is reset at `server.js:194`.
- **Users table.** `email TEXT NOT NULL UNIQUE COLLATE NOCASE`, `active`, `role` (`server/db.js:14-25`). Columns are added with the idempotent `addColumn` helper (`db.js:156`, uses at `db.js:160-161`). `PUT /api/users/:id` does not write `email` (the UPDATE at `server.js:697` lists name, role, manager, department, job title and active only), so an existing link cannot be broken by an email edit through the API today.
- **Logout** deletes the one session row (`server.js:272-275`). An admin password change or reset deletes the user's sessions (`server.js:258`, `server.js:703`).
- **Router.** `route(method, pattern, ...handlers)` with public routes simply omitting `auth` (`server.js:24-28`); handlers receive the raw `res`, so a 302 is `res.writeHead(302, {Location})` (the dispatcher only needs `res.writableEnded`, `server.js:959`). `req.query` is parsed (`server.js:958`). Modules are mounted with an injected-dependencies call, `mountPaths({ route, auth, roles, fail, send, readJson, ... })` (`server.js:944`); SSO follows the same pattern.
- **State of cookies, rate limits, headers.** The server sets no cookie, has no rate limiter (`grep 429` finds nothing in `server/`) and no CSP yet (ADR-0008 and ADR-0009 are both Proposed). Console output is limited to start-up lines and `console.error(e)` for unexpected errors (`server.js:967`, `server.js:974`).
- **Frontend.** The SPA keeps the token in `localStorage.lms_token` and sends it as Bearer (`public/app.js:44, 48, 366`). The reset page already shows the pattern for a one-time secret in a hash route that is removed from the address bar after use (`public/app.js:1719-1721`). `router()` splits `?query` off the hash (`app.js:103`).

## Decision

### 1. Shape of the solution

A new module `server/sso.js` holds everything (config, flow, token validation, JWKS, matching, handoff, rate limit). `server.js` gets one call after the other mounts: `mountSso({ route, db, tx, fail, send, readJson, createSession, publicUser, isoTime }, loadConfig(process.env))`. `createSession` is injected, not duplicated, so the session is created by exactly the function password login uses (LMS-50 AC 18). `loadConfig(env)` is a pure function that returns `{ enabled: false, missing: [...] }` or the validated config, so each "one variable missing" case is a plain unit test.

SSO is the **authorization-code flow with PKCE (S256), `response_mode=query`, `scope=openid profile email`**, a confidential client (`client_secret_post`), single tenant. No implicit or hybrid flow, no refresh tokens, no Graph calls, no `end_session_endpoint`. `response_mode=query` (GET) is deliberate: `form_post` would make Entra's redirect a cross-site POST, which a `SameSite=Lax` cookie does not accompany.

### 2. Configuration and enabling

| Variable | Required | Meaning |
|---|---|---|
| `LMS_SSO_TENANT_ID` | yes | Directory (tenant) id. Must be a GUID. `common`, `organizations`, `consumers` and domain names are rejected (single tenant only). |
| `LMS_SSO_CLIENT_ID` | yes | Application (client) id, a GUID. |
| `LMS_SSO_CLIENT_SECRET` | yes | Client secret value. Environment or secret store only. |
| `LMS_SSO_REDIRECT_URI` | yes | The exact redirect URI registered in Entra. Must be `https://<host>/api/auth/sso/callback`, or `http://localhost`, `http://127.0.0.1`, `http://[::1]` (any port) with the same path. The path must be exactly `/api/auth/sso/callback`. No query, no fragment. |
| `LMS_SSO_AUTHORITY` | no | Default `https://login.microsoftonline.com`. Any other value must be `https`, or http on loopback (this is how tests point at the fake provider; also usable for sovereign clouds). |
| `LMS_SSO_ALLOW_UNVERIFIED_EMAIL` | no | `1` accepts an `email` claim without `xms_edov` for the first link. Development tenant only, see section 7. Logs a warning at start-up. |
| `LMS_TRUST_PROXY` | no | `1` takes the client address for rate limiting from the last `X-Forwarded-For` entry. Default: socket address. |

- **SSO is enabled only if the first four are all set, non-empty and valid.** Anything less leaves SSO off (fail closed) and the process still starts. Start-up logs one line: `SSO: enabled` or `SSO: disabled` plus, for a partial or invalid setting, the **names** (never values) of the missing or invalid variables.
- **The redirect URI is never derived** from `Host`, `X-Forwarded-*` or `PUBLIC_URL`. The PO's "or derived from `PUBLIC_URL`" is dropped: one explicit exact value is easier to get right and to check against Entra's exact match.
- **Cookie `Secure`** is decided by the scheme of `LMS_SSO_REDIRECT_URI`, not by request headers, so a proxy that drops `x-forwarded-proto` cannot silently downgrade it.
- The configuration is read once at start-up. The secret is held in one module-private constant. It is never written to the database, a response, a redirect or a log line (section 12).

### 3. Endpoints

All under `/api/auth/sso/`. All are public (no `auth`). When SSO is off, only `config` answers.

| Method and path | Behaviour |
|---|---|
| `GET /config` | 200 `{ "enabled": true|false }` and nothing else. Used by the login page (LMS-51). Not rate limited (static data). |
| `GET /start?returnTo=` | Off: 404, no outbound call. On: rate limit, create an attempt, set the binding cookie, `302` to the authorize URL. |
| `GET /callback?code&state` or `?error&state` | The only place Microsoft sends the browser back to. Always answers with a `302` (never JSON, never a 500 page): to `/#/sso/<handoffCode>` on success, or to `/#/login?sso_error=<code>` on any refusal. Off: 404. |
| `POST /session` body `{ code }` | Exchanges a handoff code for the normal `{ token, user, returnTo }` login response. Off: 404. |
| `DELETE /api/users/:id/sso` (LMS-51, admin only, registered in `server.js` beside the other user routes) | Removes the link and deletes that user's sessions, in one transaction. 404 for an unknown user or one without a link. |

`GET /api/users` gains a boolean `sso_linked` per row, computed in SQL (`sso_oid IS NOT NULL`); `oid` and `tid` are never selected into API output. `publicUser()` (`server.js:63`) must also strip `sso_tid`, `sso_oid` (and `sso_linked_at`) so they cannot leak through `/api/me`, login or any `SELECT *` path; a test asserts no API response contains the substrings of a linked user's `oid`.

`sso_error` codes (a closed set, rendered from a fixed client map, LMS-51 AC 4): `not_found`, `inactive`, `locked`, `email_unverified`, `wrong_tenant`, `cancelled`, `expired` (unknown, used or expired state, or missing binding cookie, or expired handoff), `failed` (everything else, including provider and network errors).

### 4. Attempt storage, state, nonce, PKCE, binding cookie

Server-side in the database (survives a restart, works with more than one process). New table, idempotent:

```sql
CREATE TABLE IF NOT EXISTS sso_attempts (
  state_hash  TEXT PRIMARY KEY,          -- sha256(state)
  nonce       TEXT NOT NULL,
  verifier    TEXT NOT NULL,             -- PKCE code_verifier (never leaves the server)
  binder_hash TEXT NOT NULL,             -- sha256(binding cookie value)
  return_to   TEXT NOT NULL DEFAULT '/',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT NOT NULL,             -- created_at + 10 minutes
  used_at     TEXT
);
```

`start` generates `state`, `nonce` (each 32 random bytes, base64url) and the verifier (32 random bytes, base64url, 43 characters), plus a 32-byte binding value. It stores `sha256(state)`, the nonce, the verifier and `sha256(binding)`, sets the binding cookie, and redirects. `code_challenge = base64url(sha256(verifier))`, `code_challenge_method=S256`. The authorize URL is built from the authority and tenant id (`<authority>/<tid>/oauth2/v2.0/authorize`) with `response_type=code`, `response_mode=query`, `scope=openid profile email`, the configured `client_id` and `redirect_uri`, `state`, `nonce`, `code_challenge`. The verifier is never in a URL.

**Binding cookie** `lms_sso`: `HttpOnly; SameSite=Lax; Path=/api/auth/sso; Max-Age=600`, plus `Secure` when the redirect URI is https. It must be **Lax, not Strict**: Entra reaches the callback by a cross-site top-level redirect, and `Strict` cookies are not sent on it (ADR-0008 chooses Strict for the future session cookie `lms_session`, which is not needed at the callback because the user has no session yet; the two cookies are independent and LMS-41 does not have to change for SSO). A Lax cookie is sent on a top-level GET navigation, which is what `response_mode=query` produces. The cookie carries a random value only, no user data. It is path-limited to the SSO endpoints, so it is not sent with ordinary API calls. It is cleared when the exchange succeeds or the attempt fails (`Max-Age=0`).

**Single use and expiry.** At `callback`, after the rate limit: look up by `sha256(state)`. The row is **consumed first** with `UPDATE sso_attempts SET used_at = datetime('now') WHERE state_hash = ? AND used_at IS NULL AND expires_at > datetime('now')` and `changes === 1` is required, before any outbound call. A replayed callback, an expired state or an unknown state therefore reaches the token endpoint zero times (LMS-50 AC 7). The binding cookie is compared with `crypto.timingSafeEqual` on the two SHA-256 digests; a mismatch (a state started in another browser) is refused with `expired` and the row stays consumed. Expired rows are purged on each `start`. A cap of 1000 unexpired attempts makes `start` answer 429, so a flood cannot grow the table without bound.

**Open redirect.** `returnTo` is stored server-side with the attempt and never travels through Microsoft or the URL. It is accepted only if it equals `/` or matches `^/#/[A-Za-z0-9/_\-.%?=&]{0,300}$` (a hash route of this SPA); anything else (`https://evil.example`, `//evil.example`, `/\evil.example`, `javascript:`, control characters, long values) is replaced by `/`. The redirect URI sent to Microsoft is only the configured one.

### 5. Callback sequence

1. Rate limit (section 11). 2. If `error` is present: validate `state` as above (without needing it to succeed for the message): `access_denied` maps to `cancelled`, everything else to `failed`; **`error_description` is never read or echoed**; no token call. 3. Consume the attempt and check the binding cookie (above). 4. Exchange the code: `POST <authority>/<tid>/oauth2/v2.0/token`, `application/x-www-form-urlencoded` body with `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, `client_secret`, `code_verifier`. `AbortSignal.timeout(10000)`, `redirect: 'error'`, response body capped at 256 KB. Non-200, a network error, a timeout, a body without `id_token`: `failed`. 5. Validate the id_token (section 6). 6. Match the account (section 8). 7. Check user state (section 9). 8. Create the handoff (section 10) and redirect. Every outcome writes one audit line (section 12). Any exception is caught, logged as `internal` (message only, no body) and answered with `/#/login?sso_error=failed`.

### 6. id_token validation (exact checks)

Implemented with `node:crypto` only. Each check is a separate fake-provider test that must end in refusal with no session, no link and no user change.

1. Size at most 16 KB, exactly three base64url segments, header and payload are JSON objects.
2. Header `alg === 'RS256'` exactly. `none`, `HS256`, `RS384`, `ES256` and anything else is refused. Header `kid` must be a non-empty string. `jku`, `jwk`, `x5u`, `x5c` and `crit` are ignored (keys come only from our JWKS, never from the token). A token whose `alg` is `HS256` signed with the public key bytes as secret is refused because `alg` is checked before any key is used.
3. Signature: `crypto.verify('RSA-SHA256', signingInput, publicKey, signature)` where `publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' })` from the JWKS entry with the matching `kid`, `kty === 'RSA'`, modulus at least 2048 bits, and `use` absent or `sig`.
4. `iss === <authority>/<tid>/v2.0` exactly (for Microsoft: `https://login.microsoftonline.com/<tenant id>/v2.0`).
5. `aud === client_id`, a string (an array is refused).
6. `tid === tenant id` exactly. This is the single-tenant allow-list and the main defence against the "nOAuth" class of attack (see section 7). A mismatch maps to `wrong_tenant`.
7. `exp` is a number in the future and `nbf`, when present, is not in the future, each with a skew of 60 s; `iat`, when present, is at most 60 s in the future.
8. `nonce` equals the stored one (constant-time compare).
9. `oid` is present and matches a GUID pattern; `ver === '2.0'` when present (Entra v2 endpoint).

**JWKS.** `<authority>/<tid>/v2.0/.well-known/openid-configuration` is fetched (https, or loopback in tests) and its `issuer` must equal the expected issuer of check 4 and its `jwks_uri` must be https with the same host as the authority; otherwise fail closed. Discovery and keys are cached in memory for at most 24 hours. A token with an unknown `kid` triggers **one** refetch, only if the last fetch was at least 5 minutes ago; concurrent callers share one in-flight fetch. If the refetch fails or still lacks the `kid`, the sign-in is refused (fail closed). A cached key keeps working during an outage. Consequence: after Microsoft rotates keys, a sign-in with a brand-new `kid` can be refused for up to 5 minutes if the previous fetch was recent; Microsoft publishes new keys before using them, so this is the expected cost of a flood guard. Endpoint URLs for authorize and token are built from the authority and tenant id (stable v2 paths), so `start` needs no outbound call.

### 7. What "verified email" means for Entra

Facts this decision rests on (Microsoft identity platform documentation; to be re-confirmed by hand against the developer tenant by LMS-52 AC 6):

- `email` is an **optional** claim in v2 id_tokens. It is present only if the user has a `mail` value (or is a guest with an address) and can be absent. It is **not** guaranteed to be verified, and it is **mutable**.
- `preferred_username` and `upn` are mutable display or sign-in names that Microsoft says must not be used for authorization decisions. They are not an email address with a mailbox behind it.
- `oid` is immutable and unique for a user within a tenant; `(tid, oid)` is the stable identity key. `sub` is pairwise per application and not useful here.
- The known account-takeover class ("nOAuth") comes from multi-tenant apps matching on `email`: an attacker creates their own tenant, sets the `mail` of a user there to the victim's address, and signs in. Our app is single tenant, and check 6 rejects any other `tid`, so that attack does not apply. The residual risk is a user inside our own tenant whose `mail` an administrator or a guest-invitation process set to someone else's address.
- `xms_edov` is an optional boolean claim ("email domain owner verified") that Entra adds when the domain of the `email` claim is verified by the issuing tenant. It exists to give relying parties exactly this signal.

**Rule (recommended default, strict):** an unlinked identity may be matched by email for its first sign-in only when the token contains an `email` claim that is a string **and** `xms_edov === true`. The claim `preferred_username` is **not** used as a fallback (this deviates from the PO's AC 13 wording "else `preferred_username`"; the PO should edit AC 13 and AC 16 accordingly). No `email`, or `xms_edov` absent or false: `email_unverified`, no link, no session (LMS-50 AC 16). The Entra checklist (LMS-52) must tell the admin to add the optional claims `email` and `xms_edov` to the ID token.

**Development-tenant escape hatch:** developer tenants often have users with no `mail` or with only an `onmicrosoft.com` address, where `xms_edov` may be absent. `LMS_SSO_ALLOW_UNVERIFIED_EMAIL=1` relaxes the rule to "`email` claim present" (still single tenant, still first link only). It logs a warning at start-up and is documented as safe only where every member of the tenant is trusted and no guest accounts exist. It is off by default and the human decides whether to use it (see "Decisions needed").

After the first link the email claim is irrelevant (section 8).

### 8. Account matching and linking

New columns by the idempotent `addColumn` helper (`db.js:156` helper) and one partial unique index:

```sql
-- addColumn('users', 'sso_tid', 'sso_tid TEXT'); addColumn('users', 'sso_oid', 'sso_oid TEXT');
-- addColumn('users', 'sso_linked_at', 'sso_linked_at TEXT');
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_sso ON users(sso_tid, sso_oid) WHERE sso_oid IS NOT NULL;
CREATE TABLE IF NOT EXISTS sso_handoffs ( ... );   -- section 10
```

Order, after a valid token:

1. **Linked identity:** `SELECT * FROM users WHERE sso_tid = ? AND sso_oid = ?`. If found, that user signs in whatever the email claim says (LMS-50 AC 12). The email and `preferred_username` claims are not even read.
2. **Unlinked identity, first match:** apply the verified-email rule (section 7), else `email_unverified`. Then `SELECT * FROM users WHERE email = ?` with the claim trimmed (the column is `UNIQUE COLLATE NOCASE`, so zero or one row; two users cannot share an address, so "ambiguous" is structurally impossible, and a test still asserts that no two rows ever match). No row: `not_found`, nothing created, nothing revealed about other addresses. A row that already has `sso_oid` set (linked to a different identity): refused as `failed` (no takeover by a second identity; the admin must unlink first).
3. **Link atomically** (after the user-state checks of section 9): `UPDATE users SET sso_tid = ?, sso_oid = ?, sso_linked_at = datetime('now') WHERE id = ? AND sso_oid IS NULL AND active = 1`, `changes === 1` required; the unique index also stops one identity from being linked to two users in a race.

**Email edit:** the link is by `(tid, oid)`, so editing the LMS email does not break it and does not re-link (LMS-51 AC 8). Today the API cannot edit email anyway (see Context); if a later story adds it, this rule already holds.

**Unlink:** `DELETE /api/users/:id/sso` clears the three columns and deletes the user's sessions in one `tx` (audit-logged). The next SSO sign-in is a first match by email again.

### 9. Lockout, inactive, disabled interplay

Evaluated after the identity is resolved to a user, before the handoff is created, and **again at the exchange** (the state can change within the 60 s).

- `active = 0`: `inactive`. No session, and no link is stored for an inactive user (the link UPDATE has `AND active = 1`).
- `locked_until > now`: `locked` (at the exchange, `423` JSON `Account locked...`). No session, the lock is not extended.
- A **successful** SSO sign-in neither resets nor increments `failed_logins`; **any** SSO refusal also leaves the counter alone. An attacker cannot lock an account through SSO attempts, and SSO cannot be used to clear a lock. (Contrast `server.js:194` and `server.js:202`, which the password path uses.)
- SSO disabled by configuration later: stored links stay in the database, password login is unaffected, sign-in by SSO simply 404s.

### 10. Handoff to the single-page app (session never in a URL)

New table `sso_handoffs(code_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, binder_hash TEXT NOT NULL, return_to TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT)`.

After a successful callback the server creates a handoff code (32 random bytes), stores only `sha256(code)`, the user id, the attempt's `binder_hash` and `return_to`, with a **60 second** expiry, and answers `302 /#/sso/<code>`. **No session exists yet.** The code is a fragment, so it is not sent to any server, not in `Referer`, not in access logs. The SPA route `/sso/:code` (public, `app.js` route table) immediately removes it from the address bar with `history.replaceState` (as the reset page does, `app.js:1719`) and calls `POST /api/auth/sso/session { code }`.

The exchange: rate limit; `UPDATE sso_handoffs SET used_at = datetime('now') WHERE code_hash = ? AND used_at IS NULL AND expires_at > datetime('now') RETURNING user_id, binder_hash, return_to`; require the binding cookie hash to equal `binder_hash` (this stops **login CSRF**: an attacker who completes a flow in their own browser cannot hand the victim a working `/#/sso/<code>` link, because the victim's browser lacks the binding cookie); re-check the user (section 9); then `createSession(user_id)` and answer `{ token, user: publicUser(user), returnTo }` with `Cache-Control: no-store` and the cookie cleared. A second use, an expired code or a missing cookie answers 400 `Sign-in expired`. The exchange is therefore the **only** place a session is created and the **same function** as password login is used. Result for the page: the same `{ token, user }` shape as login, so the SPA stores it exactly like a password login (Bearer and `localStorage` today, `app.js:366`). SSO adds no second token store.

**How it moves to LMS-41.** When ADR-0008 lands, the exchange handler calls the same `issueSession(res, userId)` helper that SC-1 introduces for login and register (sets `lms_session` `SameSite=Strict`, omits the token from the body in Phase 3). `POST /session` is a public same-origin XHR, so the cookie CSRF guard (which applies to cookie-authenticated requests) does not touch it; the handoff code plus binding cookie is its own CSRF defence. The `lms_sso` cookie, the callback and the tables do not change.

### 11. Rate limiting

There is none today. SSO adds a small in-memory fixed-window limiter private to `sso.js`: **30 requests per minute per client address** for `start` and `callback` combined, and 30 per minute for `session`; exceeding it answers 429 (`start`, `session`) or `302 /#/login?sso_error=failed` (`callback`, a navigation) **before** any database write or outbound call. The client address is `req.socket.remoteAddress`, or the last `X-Forwarded-For` entry when `LMS_TRUST_PROXY=1` (behind a proxy without it every user shares one address; documented in LMS-52). The map is pruned when it exceeds 10 000 entries. Each callback makes at most one token request and one JWKS refetch (itself limited to one per 5 minutes), so the limiter plus the attempt cap bound outbound traffic.

### 12. Logging and secrets

- One line per outcome, JSON: `{ "ts": ..., "sso": "<outcome>", "user_id": <id or null> }` with outcomes `login_ok`, `first_link_ok`, `refused_state`, `refused_provider_error`, `refused_token`, `refused_tenant`, `refused_email_unverified`, `refused_not_found`, `refused_inactive`, `refused_locked`, `refused_rate_limit`, `handoff_ok`, `handoff_refused`, `unlink`, `internal`. Never the email claim, `oid`, tokens, codes, state, nonce, verifier, binding value or secret. Unknown users are logged without any identifier.
- Errors from `fetch` are logged by `name` and HTTP status only. The token endpoint's response body is never logged; only its OAuth `error` code, matched against a fixed list, may be.
- Start-up logs only enabled or disabled and variable names (section 2).
- The secret is sent only in the token request body (TLS), never in a URL.

### 13. Logout

Unchanged: `POST /api/auth/logout` deletes the session row (`server.js:272-275`). No `end_session_endpoint` redirect and no call to Microsoft (LMS-50 AC 22); the Microsoft session remains, so the next "Sign in with Microsoft" may complete without a prompt. The login page and profile text (LMS-51) say so. `prompt=select_account` is not sent (a stakeholder option, not needed).

### 14. Security headers and CSP (ADR-0009)

- The redirect to `login.microsoftonline.com` is a **top-level navigation**, not an embed. It needs no `frame-src`, `connect-src`, `script-src` or `img-src` entry, and no change to ADR-0009's policy. The server's `fetch` calls to Microsoft are server-side and not subject to CSP. The login button (LMS-51) must be an `<a href="/api/auth/sso/start">`, **not a `<form>`**: CSP `form-action 'self'` governs form submissions and the redirects that follow them in some browsers.
- `X-Frame-Options: DENY` / `frame-ancestors 'none'` stay; Microsoft's login page refuses framing anyway, so a full-page redirect is the only possible flow.
- `callback`, `start` and `session` responses send `Cache-Control: no-store`; `callback` and `start` also send `Referrer-Policy: no-referrer` (LMS-50 AC 20), compatible with the global policy ADR-0009 sets.
- ADR-0009's CSP report-only or enforce mode needs no exception for SSO; the e2e CSP test (`csp.e2e.cjs`) should include a run of the SSO journey against the fake provider on the same loopback origin.

### 15. Test design (no Microsoft contact)

**Fake provider** `test/helpers/fake-oidc.js` (QA-owned): an `http` server on `127.0.0.1` with a random port. At start it creates an RSA-2048 key pair with `crypto.generateKeyPairSync`. It serves, under `/<tid>/`: `v2.0/.well-known/openid-configuration` (issuer, jwks_uri), `oauth2/v2.0/authorize` (records the query, then redirects to `redirect_uri` with `code` and `state`, or with `error=access_denied`), `oauth2/v2.0/token` (checks `grant_type`, `code`, `redirect_uri`, `client_id`, `client_secret`, and that `sha256(code_verifier)` equals the recorded challenge; a code works once; returns the signed `id_token`), `discovery/v2.0/keys` (JWKS). A mutable `scenario` object builds the claims and can: change `iss`, `aud`, `tid`, `nonce`, `exp`, `nbf`, `iat`, `oid`, `email`, `xms_edov`, `ver`; sign with another `kid`, a second key (rotation: `addKey()`), a tampered signature or payload, `alg: none`, `alg: HS256` signed with the public key; make the JWKS return 500 (outage); delay the token endpoint beyond 10 s. It counts requests per endpoint so tests assert "zero token calls", "at most one JWKS refetch", "no request at logout".

**Test driver:** a tiny cookie-jar plus manual redirect following with `fetch(..., { redirect: 'manual' })` (no browser needed for API tests). The server is imported in-process as the other tests do (`test/reset-links.test.js:10-14`), with `LMS_SSO_*` set before the dynamic import and the ports allocated first (the redirect URI must contain the LMS port, so pick it with a free-port helper, then `server.listen(port)`). Config matrix (each variable missing in turn, invalid GUID, `common`) is a unit test of `loadConfig`. Time-dependent cases (10 minute attempt expiry, 60 second handoff) are tested by updating `expires_at` in the database, not by sleeping.

**No-external-host guard:** in the SSO test files, replace `globalThis.fetch` with a wrapper that throws for any host that is not `127.0.0.1`/`localhost`/`[::1]` and counts calls; assert zero violations in `after()`. (The server runs in-process, so its `fetch` is the one wrapped.)

**e2e (`test/e2e/sso.e2e.cjs`, QA + frontend):** server started by the harness with `LMS_SSO_AUTHORITY` pointing at the fake provider. `routeExternal()` in `test/e2e/helpers.cjs` aborts any host other than the LMS host, so QA adds an explicit allowance for the fake provider's `127.0.0.1:<port>` (same mechanism as `stubVideo`, scoped per test, so the network guard stays strict for everything else).

**Checks that must exist** (mapped to criteria in section 17): state/nonce/verifier differ per call and the S256 challenge equals the hash of the stored verifier; every hostile `returnTo`; every id_token failure above; JWKS rotation, flood of unknown `kid`, outage; replayed state; wrong browser (no or other binding cookie); handoff single use, expiry and wrong browser; linked identity survives an email change; second identity with the same email after linking is refused; unknown identity creates no user (row count unchanged); inactive; locked (lock not extended, counter unchanged); LMS-9 password change revokes an SSO-created session; logout makes no provider request; no secret, token or code in captured stdout and stderr (spy on `console.log/warn/error`); no `oid`/`tid` in any API response; migrations run twice on a populated Sprint 3 database; `package.json` dependencies empty.

### 16. Threat model

| Threat | Mitigation | Test |
|---|---|---|
| Authorization code injection or replay | PKCE S256, single-use consumed state, code exchanged server-side with verifier | replayed state; wrong verifier at fake token endpoint |
| Login CSRF (attacker signs the victim into the attacker's account) | State bound to the browser by `lms_sso` (Lax); handoff bound to the same cookie | callback and exchange from a second cookie jar |
| Open redirect | `returnTo` stored server-side, hash-route allow-list; redirect URI fixed from configuration | hostile `returnTo` list |
| Token forgery (`alg` none or HS256, key confusion, tampering, foreign `kid`, header `jku`) | RS256 only, keys only from our JWKS, `kid` required | one case each |
| Wrong tenant, or personal and multi-tenant accounts | Single-tenant configuration, `tid` and `iss` checks, `common/organizations/consumers` rejected | `loadConfig` and token tests |
| Email-based account takeover (nOAuth) | Link by `(tid, oid)` after first match; first match needs `xms_edov` (or the explicit dev flag); second identity with a linked email refused | linking tests |
| JWKS poisoning or SSRF through discovery | Discovery issuer and jwks host must match the authority; `redirect: 'error'`; https or loopback only | discovery with foreign `jwks_uri` |
| Outbound flood or JWKS flood | Rate limit, attempt cap, one refetch per 5 minutes, single-flight | unknown-`kid` flood |
| Lockout abuse through SSO | SSO refusals never touch `failed_logins`; locked accounts refused | counter assertions |
| Session token leak through URL, `Referer`, history, logs | Handoff code in a fragment, removed at once, single use 60 s, no token in any URL; `no-store`; no token in logs | redirect inspection; log capture |
| Secret leak | Environment only, never logged, only in the POST body | log capture |
| Stale link after user change | Unlink deletes sessions; re-check of `active` and lock at exchange | tests |
| Unrelated cookies or CSP breakage | `lms_sso` path-limited; navigation is top-level | e2e under CSP |

### 17. Mapping to the PO's 24 criteria

| AC | Where | Notes |
|---|---|---|
| 1, 2 | sections 2, 3 | `loadConfig` matrix is a unit test |
| 3 | sections 2, 12 | log spy test |
| 4 | section 1 | existing suites untouched; no weakened assertion |
| 5, 6 | section 4 | `returnTo` limited to `/` or `/#/...` (the PO's "valid relative path" narrowed to hash routes) |
| 7 | section 4 | consume-first |
| 8 | section 5 | `error_description` never read |
| 9 | section 5 | |
| 10 | section 6 | added `ver`, `oid` GUID shape, alg-before-key rule |
| 11 | section 6 | |
| 12, 13 | section 8 | `preferred_username` fallback removed (PO to amend); ambiguity impossible by `UNIQUE` |
| 14 | section 8 | |
| 15 | section 9 | |
| 16 | section 7 | |
| 17 | section 9 | |
| 18 | sections 3, 10 | session created at the exchange by `createSession` |
| 19 | section 10 | fragment code plus browser-bound exchange |
| 20 | sections 4, 14 | Lax cookie, `no-store`, `no-referrer` |
| 21 | section 10 | LMS-41 path stated |
| 22 | section 13 | |
| 23 | sections 11, 12 | 30 per minute per address |
| 24 | sections 4, 8, 10, 15 | tables and columns are idempotent migrations in `server/db.js` |

## Consequences

- **Positive.** No dependency and no change to the session model. The identity key is immutable. A foreign tenant, a forged token, a replayed code and a login-CSRF attempt are all refused by tested rules. SSO is independent of LMS-41 (cookie sessions) and ADR-0009 (headers); it adds no CSP entry. The Microsoft logic is isolated in one module with one call site.
- **Negative and risks.**
  - We write and maintain our own JWT and JWKS validation (about 250 lines). Mitigation: RS256 only, a hostile-token test per check, review by the tech lead.
  - Strict verified-email default may refuse developer-tenant users with no `mail` or no `xms_edov`; the explicit dev flag is the documented workaround.
  - Node's global `fetch` does not use `HTTPS_PROXY` by default; behind a corporate proxy the outbound calls to Microsoft need that supported. LMS-52 must state this and check which Node version supports `NODE_USE_ENV_PROXY`.
  - Clock skew over 60 seconds between the server and Microsoft makes `exp`/`nbf` checks fail (runbook item).
  - A client-secret expiry silently breaks SSO until rotated; password login keeps working.
  - Rate limiting is per process and in memory.
- **Not done here (out of scope).** Auto-provisioning, group or role mapping, single logout, refresh tokens, Graph, multi-tenant, self-service linking, hiding the password form.

## Decisions needed from the stakeholder

See the closing section of the report; they are also listed in the backlog design notes. In short: email trust policy for the developer tenant (strict `xms_edov`, or the dev flag), confirmation of first-link by email, the redirect URI(s) to register, and acceptance of the LMS-50 split.
