# ADR-0008: Token isolation and migration to HttpOnly cookie sessions

- **Status:** Proposed. Spike complete. Recommendation: **GO, phased and behind a flag.** Stakeholder decision D5 (2026-12-22) was "investigate"; this ADR is that investigation. No product code is changed by it.
- **Date:** 2026-12-22. **Author:** tech-lead (task B7).
- **Related:** ADR-0006 (video providers, section 6), ADR-0009 (security headers), risk register R11, ADR-0003 (sessions, reset tokens).
- **Evidence:** `docs/spikes/token-isolation/run.cjs` (20 of 20 claims held, Google-free, run 2026-12-22). Spike claim IDs are cited below.

## Context

Verified in the repository:
- Login and register return `{ token, user }`. The token is 32 random bytes in `sessions(token PK, user_id, expires_at)`, valid 7 days (`server/server.js:162-167`).
- The browser stores it in `localStorage.lms_token` (`public/app.js:29, 317`) and sends `Authorization: Bearer` from `api()` (`:31-41`) and from the upload `XMLHttpRequest` (`:1046-1053`).
- `authenticate()` reads only the Bearer header (`server.js:49-57`). Logout deletes the session row (`:268`). A password change deletes other sessions (`:604`).
- 16 test files send Bearer headers. The e2e helpers read `localStorage.lms_token` in three places (`test/e2e/helpers.cjs:174`, `notifications.e2e.cjs:107`, `video-integrity.e2e.cjs:498`).
- The server sets no CSP, frame, referrer or nosniff header (spike A3). The front end has 84 inline `style=` attributes and one inline `onclick` (`app.js:681`).

The stakeholder's first concern is that the token is readable by any script in the page. A third-party player is the reason it matters now.

## What the spike proved

| Claim | Result |
|---|---|
| A1, A2 | A script in the LMS origin reads `lms_token` today, and the stolen value is a working credential (`/api/me` = 200) |
| B1-B3 | An `HttpOnly` cookie is not visible to page script (`document.cookie`), including injected script, and still authenticates same-origin `fetch` |
| C1-C3 | A frame from another origin cannot read the parent's `localStorage` or DOM, and cannot read API responses (CORS) even with `credentials: 'include'` |
| C4 | Our own handler can identify the sender with `event.origin` (and `event.source`) |
| C5 | A third-party `<script src>` loaded into the LMS page **does** read the token |
| C6, C7 | A CSP `script-src` / `frame-src` blocks a foreign script or frame and raises `securitypolicyviolation` |
| C8 | `sandbox="allow-scripts"` (no `allow-same-origin`) gives an opaque origin: origin `"null"`, no parent access, no storage of its own |
| D1, D2 | Cookies are scoped by **host, not port**: another port on the same host receives the LMS cookie, a different host does not |
| D3, D4, D5 | `SameSite=Strict` stops a cross-site POST but **not** a same-site cross-origin POST (another port on the same host). `Origin` and `Sec-Fetch-Site` identify it |
| E1 | Chromium stores and sends a `Secure` cookie on `http://localhost` |

Not provable without contacting Google (so on hold, gate G6): whether any Google player works in a sandboxed opaque-origin frame or a cross-origin relay.

## Analysis

### 1. Plain iframe + our own postMessage versus a third-party script in our origin
- **Third-party script in the LMS origin (C5):** full access to DOM, `localStorage`, and the ability to call every API as the user. Not acceptable, with or without cookies, because HttpOnly stops *reading* the token but not *using* the session from inside the page.
- **Cross-origin iframe (C1-C4):** isolated from storage, DOM and cookies. What our code can do: send messages to it, receive messages from it, authenticate the sender by `event.origin` and `event.source`, ignore everything else. What it cannot do: reach into the iframe, read the player's internal state, or force the provider to send anything. So progress events depend on the provider emitting them over a protocol it supports. Whether the YouTube iframe offers such a protocol without its script is **unverified** and cannot be tested without a Google request.
- **Our own relay page:** a page we serve from **another host** (C1-C3 apply, D2 shows host separation works). It may run the provider's script in its own isolated origin and relay normalised events to the LMS via `postMessage`, checked by `event.origin`. It must never receive the token or any LMS URL with user data. A different **port** is not enough (D1, D3).
- **Sandboxed opaque-origin frame (C8):** strongest isolation without a second host, but no storage in the frame and origin `null`. Unknown whether a player accepts it (gate G6).
- **Provisional player architecture:** relay on a separate host, ahead of the plain iframe handler, ahead of "script in origin" (rejected). The final choice waits for the approved Google-contacting test.

### 2. Cookie migration, specific to this app

| Topic | Finding and decision |
|---|---|
| `api()` and XHR | `api()` stops adding `Authorization`; the browser sends the cookie on same-origin `fetch` and XHR. Both add a fixed header `X-LMS-Client: web` (CSRF, below). The upload XHR drops its `Authorization` line. About 3 call sites. |
| Server | `authenticate()` accepts, in order, the `Bearer` header (API clients, tests, scripts) or the session cookie. Same `sessions` table, same expiry, same lookups. No schema change. |
| Cookie | `Set-Cookie: lms_session=<token>; HttpOnly; Path=/; SameSite=Strict; Max-Age=604800` plus `Secure` when the request is HTTPS. Over HTTPS use the `__Host-lms_session` name (needs `Secure`, `Path=/`, no `Domain`), which blocks sibling-host overwrite. |
| Secure on plain http | E1: Chromium accepts `Secure` on `http://localhost`, so dev and e2e work. We still set `Secure` only when the request is HTTPS (`req.socket.encrypted`, or `x-forwarded-proto: https`, or `PUBLIC_URL` begins `https://`, the same logic as the reset link at `server.js:623`) so non-Chromium dev browsers do not silently lose the cookie. Production must be HTTPS. |
| SameSite | **Strict.** The SPA shell is static and needs no cookie, so a cross-site first navigation (an emailed `/#/reset/<token>` link) loads fine, and every later `fetch` is same-site and carries the cookie. Hash routing is client-side. Strict costs nothing here. Lax would add nothing but risk. (Re-check if the app ever serves authenticated HTML.) |
| CSRF | SameSite is not enough (D3: same-site cross-origin POST arrives with the cookie). For every request authenticated **by cookie** with a non-safe method, require: `Sec-Fetch-Site` is `same-origin`, else `Origin` host equals `Host` (or `PUBLIC_URL` host), **and** the `X-LMS-Client: web` header (forces a CORS preflight, which we never grant). Otherwise 403 `CSRF check failed`. Bearer-authenticated requests are exempt (not ambient). Cookie plus GET is never state-changing here (verified by test). |
| Logout and 401 | `POST /api/auth/logout` deletes the row and sends `Max-Age=0`. The client 401 path calls logout as now. Expired or unknown cookie: 401 and a clearing `Set-Cookie`. |
| Existing sessions | Phase 2 adds `POST /api/auth/upgrade` (Bearer in, cookie out). On first load the client calls it once, then deletes `localStorage.lms_token`. Sessions are never lost. |
| Login body | Phase 1 and 2 keep returning `token` in the body (tests and scripts). Phase 3 omits it when the request carries `X-LMS-Client: web`. |
| Cookie scope | Host-scoped, shared across ports (D1). Deploy the LMS on its own hostname and never put a relay or other service on the same host. Document in `docs/ops/`. |
| Reset links | Unchanged. They carry a one-time token in the URL hash, not a session. |
| Media and uploads | `<video>` and static files are not authenticated, so Range requests are unaffected. |
| E2E harness | The three `localStorage.getItem('lms_token')` reads become `fetch` with default credentials plus the CSRF header. UI login helpers are unchanged. API tests stay on Bearer (16 files untouched). |
| Effect on R11 | Removes **token theft and persistence** by any script, including our own XSS. Does **not** stop an injected script from acting as the user while the page is open. So a third-party script on the LMS origin remains rejected, and CSP (ADR-0009) is still needed. R11 residual: Medium to Low. |
| Rollback | Flag `LMS_AUTH_COOKIE` (env, default off until Phase 2 is accepted). Off: server never sets the cookie, client keeps using the body token and `localStorage`. Phases ship the dual-accept server first, so rolling the client back needs no data change. Sessions are shared, so nobody is logged out. |

### Risks introduced
CSRF (mitigated above and tested), cookie shared across ports (documented, deployment rule), proxy misconfiguration dropping `Secure` (test with `x-forwarded-proto`), dev browsers that reject `Secure` on http (cookie set without `Secure` on plain http), and a larger blast radius if `Origin` checks are wrong (hence tests below).

## Decision (proposed)

**GO.** Migrate to cookie sessions in three independently reviewable stories, dual-accept throughout, with a rollback flag. Do not select or build the final player architecture until the Google-contacting gate is approved. Whatever it is, no third-party script runs in the LMS origin.

### Stories (each its own branch and review; none touches video)

| ID | Story | Pts | Owner | Files |
|---|---|---|---|---|
| SC-1 | Server: cookie issue on login/register/upgrade, cookie-or-Bearer `authenticate()`, CSRF guard, logout clears cookie, `LMS_AUTH_COOKIE` flag, `/api/auth/upgrade` | 3 | backend-developer | `server/server.js`, `test/cookie-auth.test.js` |
| SC-2 | Client: drop `Authorization`, add `X-LMS-Client`, upgrade call, remove `localStorage.lms_token`, XHR upload; e2e helper updates | 3 | frontend-developer + qa-engineer | `public/app.js`, `test/e2e/helpers.cjs`, two e2e files |
| SC-3 | Phase 3: omit token from login body for web clients, ops note, README/CHANGELOG | 2 | backend-developer + devops-engineer | `server/server.js`, `docs/ops/`, `README.md` |

## Automated tests that prove it

API tests (`node:test`, `test/cookie-auth.test.js`):
1. Login sets `HttpOnly; SameSite=Strict; Path=/; Max-Age`, and `Secure` iff HTTPS (direct, `x-forwarded-proto: https`, `PUBLIC_URL`).
2. A cookie authenticates `GET /api/me`; Bearer still does; neither gives 401; a garbage cookie gives 401 and a clearing `Set-Cookie`.
3. CSRF: cookie plus POST with no `X-LMS-Client` → 403; with `Sec-Fetch-Site: cross-site` → 403; `same-site` and a foreign `Origin` → 403; `same-origin` plus header → 200. Bearer POST with no extra headers → 200.
4. A cookie-authenticated GET never needs the CSRF check, so no GET route may change state. A test lists the GET routes and fails if one writes, except `GET /api/lessons/:id`, which only starts the watch clock (known and accepted).
5. Logout deletes the session row and clears the cookie; a copied cookie then returns 401.
6. Role checks, manager scoping and password-change session purge behave identically for cookie and Bearer.
7. Flag off: no `Set-Cookie`, behaviour identical to today.

Browser tests (Playwright, `test/e2e/`):
8. After UI login `localStorage.lms_token` is absent, `document.cookie` has no session, and `fetch('/api/me')` still works (spike B1, B2 re-run against the product).
9. An injected `<script>` cannot read any credential.
10. A page on another origin of the same host and another host cannot make a state-changing request succeed (spike D3 to D5 against the product).
11. Upload via XHR works with the cookie.
12. Upgrade path: a pre-seeded `localStorage.lms_token` is converted, then removed.

The spike script stays in the repo as executable documentation and can be re-run after each story (`docs/spikes/token-isolation/README.md`).

## Consequences

- Positive: token theft by script is closed. Strict SameSite plus a header and origin check give layered CSRF defence. No schema change. Bearer remains for tests and API clients, so the migration is low-risk.
- Negative: roughly 8 points. A CSRF guard is new security-critical code and needs careful review. Cookie sharing across ports needs an ops rule. The migration does not make a third-party script in our origin safe.
- Not decided here: the player architecture (ADR-0006 section 6 stays provisional).
