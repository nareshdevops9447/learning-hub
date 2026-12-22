# ADR-0009: Security response headers and Content-Security-Policy

- **Status:** Proposed. Stakeholder decision D6 (2026-12-22): implementation and security testing approved. Independent of video work (no Google host appears in any header).
- **Date:** 2026-12-22. **Author:** tech-lead (task B7).
- **Related:** ADR-0008 (cookie sessions), ADR-0006 (providers), risk register R18, R20.

## Context

Verified in the repository:
- The server sets no `Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`, `X-Content-Type-Options` or `Permissions-Policy` (spike A3, checked on `/`).
- Headers are written in four places: `send()` for JSON (`server/server.js:31-35`, already `Cache-Control: no-store`), `serveStatic()` (200, 206, 416, 403, 404, uploads), the SPA fallback, and the error branch at the end of the request handler. All run inside one `http.createServer` callback (`:829`).
- The SPA (`public/`) has one module script, no inline `<script>`, 84 inline `style=` attributes in `app.js`, **one inline event handler** (`onclick="print()"`, `app.js:681`), a stylesheet link, and no web fonts or CDN assets (system font stack).
- PDF lessons render `<iframe src="${esc(l.attachment_url)}">` (`app.js:489`), normally a same-origin `/uploads/...` file.
- Course thumbnails are rendered as a CSS background from a staff-entered URL (`app.js:69-70`, any host).
- Video lessons play `<video src>` from a staff-entered URL or an upload. **At draft time the demo seed loaded four lessons from `https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/` (`server/db.js:236`); the working tree now seeds `/demo/` clips (LMS-42, see section 4)**, and `test/e2e/helpers.cjs` still intercepts the old host.
- `PUBLIC_URL` and `x-forwarded-proto` are already used for the reset link (`server.js:623`).

## Decision

### 1. Where
One function `applySecurityHeaders(req, res)` in a new module `server/security-headers.js`, called **first** in the request handler (before routing). It uses `res.setHeader`, which `writeHead` merges, so every response class carries the headers: API JSON, 4xx/5xx errors, static files, SPA fallback, `/uploads` (200, 206, 416, 404), 403 and 405. The header set is a pure function of `{ isHttps, pathClass, env }`, which makes it unit-testable. `send()` keeps its own `Cache-Control: no-store`.

### 2. Header set

| Header | Value | Notes |
|---|---|---|
| `Content-Security-Policy` | see section 3 | Mode from env `LMS_CSP`: `report-only` (first release), `enforce`, `off`. |
| `X-Content-Type-Options` | `nosniff` | Everywhere. Uploads are same-origin, so this matters most there. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Not `no-referrer`: believed to be needed by some embedded players (unverified). |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()` | Nothing in the app needs them. `fullscreen` stays default (same-origin). A provider story adds only what its player needs. |
| `Cross-Origin-Opener-Policy` | `same-origin` on HTML | Isolates the browsing context from opened windows. |
| `Cross-Origin-Resource-Policy` | `same-origin` | Stops other origins embedding our uploads and API responses. (No `Cross-Origin-Embedder-Policy`: it would break any external media.) |
| `X-Frame-Options` | `DENY` for the app and API, `SAMEORIGIN` for `/uploads/` | **`DENY` everywhere would break our own PDF lessons** (an iframe of `/uploads/x.pdf` inside the app). The CSP `frame-ancestors` carries the same split. |
| `Strict-Transport-Security` | `max-age=15552000` (180 days), **only when the request is HTTPS** | HTTPS = `req.socket.encrypted`, or `x-forwarded-proto: https`, or `PUBLIC_URL` starts with `https://`. Never sent over plain http. No `includeSubDomains` or `preload` by default (irreversible, needs ops decision). Opt out with `LMS_HSTS=0`. |
| `Cache-Control` | API: `no-store` (unchanged). `index.html`: `no-cache` (unchanged). Static assets: unchanged `public, max-age=300`. `/uploads` unchanged | Cookie-authenticated API responses must never be cached (ADR-0008). |

### 3. CSP

```
default-src 'none';
script-src 'self';
style-src 'self'; style-src-attr 'unsafe-inline';
img-src 'self' data: blob:  [+ https: only in the interim, see below];
media-src 'self' blob:      [+ https: only in the interim, see below];
font-src 'self';
connect-src 'self';
frame-src 'self';
object-src 'none';
base-uri 'self';
form-action 'self';
frame-ancestors 'none'   (app and API)   |   'self'  (/uploads/)
```

- **No provider, no third-party host.** `frame-src` has no external entry until a provider is approved (D7). A provider story adds its hosts to one list in `server/video/index.js`, only when its flag is on.
- **`script-src 'self'`**: blocks injected inline script and foreign script (spike C6). **Prerequisite:** replace the single inline `onclick="print()"` (`app.js:681`) with `addEventListener`. Owner frontend-developer, 1 point, part of H-1 below.
- **Inline `style=` attributes (84):** evaluate two options.
  - *Refactor to classes:* no `unsafe-inline` at all. About 84 edits across `app.js`, many are dynamic values (progress widths, colours). Large, risky, little security gain.
  - *`style-src 'self'; style-src-attr 'unsafe-inline'` (chosen):* allows inline style **attributes** only, still forbids `<style>` elements and external CSS. CSS injection can then do cosmetic damage or attribute-value exfiltration through selectors, but not run code. `esc()` already guards attribute values. Revisit if the attribute count falls. CSSOM updates from JavaScript (`el.style.width = ...`) are not restricted by CSP.
- **`img-src` and thumbnails:** staff-entered thumbnail URLs can be any host, and every such image makes the learner's browser contact that host (the same privacy property we are protecting for video). Target: `'self' data: blob:` only, thumbnails by upload. Interim during report-only: add `https:` and count violations. Product decision needed (D8 below).
- **`media-src` and external video URLs:** staff can paste any `video_url` today, so learners' browsers contact those hosts. Target: `'self' blob:`. Interim: `https:` during report-only, to count violations. Behaviour change (D8): staff would upload files or use an approved provider; the lesson editor and `checkLesson()` would reject other hosts with a clear message.
- **`frame-ancestors 'none'` vs 'self':** the CSP and `X-Frame-Options` must agree (table above).
- Report-only first. Because there is no collector endpoint (avoid new attack surface), violations are observed through `securitypolicyviolation` events in Playwright and in browser devtools during review. A reporting endpoint is out of scope.

### 4. The Google-hosted demo seed videos (finding; fixed in the working tree by LMS-42, not yet committed at time of writing)

When this ADR was drafted, `server/db.js:236` seeded four lessons from `https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/`, so a learner's browser contacted Google on those lesson pages with no consent step, which contradicts the statement planned for the data-protection owner. While this ADR was being finished, the working tree changed to `const V = '/demo/'` with four self-hosted clips in `public/demo/` (story LMS-42, test `test/seed-hosts.test.js`). **Still to verify before relying on it:**
1. The change is committed and merged (it was uncommitted in the working tree on 2026-12-22).
2. **Existing databases are not re-seeded.** Seeding runs on first start only, so a deployment created earlier keeps lesson rows whose `video_url` points at the Google host. A one-off, idempotent migration that rewrites those four known URLs to `/demo/...` (matching the file names) is needed, or the deployment must be re-seeded. Recommend adding it to LMS-42 or as H-3b (1 point), with a test.
3. Under `media-src 'self' blob:` any such leftover row stops playing, which is the safe failure.
With LMS-42 merged, the interim `media-src` allowance for the seed host in section 3 is not needed, and `routeExternal()` in `test/e2e/helpers.cjs` can drop its `VIDEO_HOST` branch (still present at the time of writing).

## Testing

Headers test, `test/security-headers.test.js` (`node:test`, no browser): start the server, request one URL per response class and assert the full header table.
- API JSON 200 (`/api/health`), 401 (`/api/me`), 400 (bad login body), 404 (`/api/nope`), 405 (`POST /`).
- Static: `/`, `/app.js`, `/styles.css`, SPA fallback `/#/x` as `/x`.
- Uploads with `Range` (206), unsatisfiable range (416), missing file (404): `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'`, nosniff.
- A 500 response: provoke through the unit-testable function path (the header function runs before routing, asserted by a unit test that calls the handler with a stub request whose route throws); if no safe way exists in `node:http` tests, this class is covered by that order-of-operations unit test.
- HSTS: absent on http, present with `x-forwarded-proto: https`, present with `PUBLIC_URL=https://...`, absent with `LMS_HSTS=0`.
- `LMS_CSP=off|report-only|enforce` switch the header name or drop it.
- No header value contains `youtube`, `google`, `vimeo` (until a provider flag is on).

CSP browser tests, `test/e2e/csp.e2e.cjs` (Playwright, as `helpers.cjs`):
- In report-only, walk the main journeys (login, dashboard, course, lesson, quiz, certificate, course builder, upload, path pages) with a `securitypolicyviolation` listener on every page. Gate: **zero violations** (except the documented interim ones) before switching to enforce.
- After enforce: an injected inline `<script>`, an injected `onclick`, a foreign `<script src>` and a foreign `<iframe>` each raise `securitypolicyviolation` and do not run (spike C6, C7 against the product); the PDF lesson iframe still loads; an uploaded video still plays and seeks (Range).

## Consequences

- Positive: closes the missing-header weakness independently of video. Gives a second layer behind `esc()`. Gives the third-party-script rule an enforcement mechanism (R11, R19, R20).
- Negative: one inline handler to refactor. `style-src-attr 'unsafe-inline'` is a deliberate, documented weakness. External image and video hosts are blocked in the end state (a product decision, D8). Seed videos must be self-hosted (LMS-42) and old databases migrated, or the demo breaks under enforcement.
- Open decision D8: block external thumbnail and video hosts (recommended) or allow `https:` for images only.
