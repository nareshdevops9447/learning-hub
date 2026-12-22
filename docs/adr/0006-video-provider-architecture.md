# ADR-0006: Video-provider architecture and YouTube playlist lessons

- **Status:** Partially accepted. Non-Google groundwork approved in principle; YouTube/Google integration on hold. **No Google-contacting code may be written until all relevant go/no-go gates in `docs/compliance/video-embedding-risk-register.md` are signed off. As of 2026-12-22 none is signed off.**
- **Date:** 2026-12-22 (B1 draft), revised 2026-12-22 (B7, after the stakeholder decisions below). **Author:** tech-lead.
- **Revision note (B7):** sections 0 to 14 below are the original proposal. Where they conflict with the "Decisions" and "Approved groundwork" sections that follow this header block, those win. In particular: the YouTube adapter, consent facade, Data API import and player architecture (sections 3.4 for YouTube, 4 option A, 5, 6) are **on hold**; the player architecture is **provisional** pending ADR-0008 and gate G6; security remediation (ADR-0008 cookies, ADR-0009 headers) is **separate from, and ahead of,** video work and must not be mixed with it in any change.
- **Related:** ADR-0004 (LMS-13 spike), ADR-0005 (fail-closed completion, accepted), `docs/compliance/video-embedding-risk-register.md`.
- **Not legal advice.** See the notice in the risk register.

## Decisions (stakeholder, 2026-12-22)

Principle: **security first, LMS functionality second, third-party integrations third.** The stakeholder's D1 to D7 below **replace the draft D1 to D7 in section 11** (numbering differs).

| ID | Decision | Effect on this design |
|---|---|---|
| D1 Playlist import | Approve bulk video-link import. Defer the YouTube Data API. | Option B only. Option A (section 4) is on hold. No API key, no playlist-URL import. |
| D2 Legal review | Formal review by the designated data-protection owner before external embeds go live. | Request drafted in `docs/compliance/dpo-review-request.md` (to be sent by the stakeholder). Gates G2, G3, G9 stay open until that review is recorded. |
| D3 Consent | Consent-controlled embed. **No Google requests before consent.** | Click-to-load facade (section 5) is mandatory. The facade and the player stay on hold. Includes **no thumbnails, no oEmbed, no title fetching**, in the importer too. |
| D4 Certificates | A passed assessment is required for courses containing third-party videos. | Section G-C below. Derived server rule, dormant until a provider lesson exists. |
| D5 Authentication | Investigate migration to HttpOnly, Secure, SameSite cookies. | Done: ADR-0008, recommendation GO, phased, flagged. Awaiting approval to build. |
| D6 Security headers | Approve implementation and security testing. | ADR-0009. Approved. |
| D7 Go/no-go | No Google-contacting code until all relevant approval gates are signed off. | Register gates G1 to G10: **none signed off**. A guard test (section G-A) enforces "no outbound code" in the groundwork. |

**Approved in principle (Sprint 4 groundwork, no Google contact):** provider registry and adapter architecture; security headers (ADR-0009); cookie-migration investigation (ADR-0008, done) and, if approved, its three stories; certificate assessment requirement; bulk video-link import with preview and staff-entered durations.

**On hold:** YouTube player implementation; Google API key and Data API integration; any Google network request before consent; production release of third-party video.

**Constraints on the work:** evidence by automated security tests and written acceptance criteria; every change independently reviewable; **security remediation is never mixed with video integration** (separate branches, separate reviews, see the story plan).

## Approved groundwork, designed for zero Google contact

### G-A. Provider registry and adapters (revised)

What changes versus section 3:
- The registry (`server/video/index.js`) and the contract (`parseUrl`, `canonicalUrl`, `validateRef`, `embed`, `privacy`, `capabilities`) are built, with **two** registered providers: `file` (today's behaviour, the baseline) and `stub` (test-only, enabled only when `LMS_VIDEO_PROVIDERS=stub`, never in production). **No `youtube` module is committed until its gates are signed off**, so there is no Google URL builder, host list or script reference in the repository. (The pure URL parser for YouTube is added with the player story, not before.)
- The registry separates two capabilities: `parse` (pure string logic, can run for staff preparation) and `playback` (flag, default off). A course that contains a lesson whose provider has `playback` off cannot be published (409 `PROVIDER_DISABLED`). Learners therefore never see a broken lesson.
- The client adapter layer is built with the HTML5 adapter and a stub adapter only (story 4.3 extracts `createTracker`; unchanged behaviour). The anti-skip cap, staff-set duration and fail-closed rule are untouched and covered by the same tests run against `stub`.
- **Zero-contact guard** (D7, D3), three layers:
  1. A unit test scans `server/video/**` and `public/video/**` and fails on `fetch(`, `XMLHttpRequest`, `http.request`, `https.request`, `net.connect`, `new Image`, `<script src`, `<iframe` or `new WebSocket`.
  2. Every e2e context already aborts non-local requests (`routeExternal`); the import and registry journeys additionally assert **zero aborted external requests**.
  3. The CSP of ADR-0009 lists no provider host while no provider is enabled.
- Adding a provider later stays the six-step recipe in section 3.5.

### G-B. Bulk video-link import (approved; preview with no network request)

Staff open a module and choose "Add several videos". They paste links (one per line, or one per line with `<link> | <title> | <duration>`), up to 100 lines.

| Aspect | Design |
|---|---|
| Endpoints | `POST /api/modules/:id/lessons/import/preview` (staff) returns the parsed table and creates nothing; `POST /api/modules/:id/lessons/import` (staff) commits. Both take `{ provider, lines: [{ url, title?, duration? }] }`. Staff only, `roles(...STAFF)`. Preview is **pure server-side parsing: no outbound request of any kind**, no oEmbed, no thumbnail, no title lookup. Titles default to "Video N" (or a title-cased id placeholder, never fetched), and staff type the real ones. |
| Preview rows | `{ line, status: 'ok'/'duplicate'/'invalid', ref, canonical_url, title, duration_sec, errors[] }`. The client shows the table and lets staff edit title, description and duration before committing. Durations accept `270`, `4:30`, `1:04:30` (existing parser, LMS-16). |
| Validation messages | `Line 3: not a recognised link for <provider>`; `Line 5: duplicate of line 2`; `Line 7: already in this module`; `Line 9: duration required (1 second to 24 hours)`; `Too many lines (max 100)`; `Provider not available`. A single bad line never blocks the others in preview; commit refuses the whole request if any line is invalid (all or nothing, one `tx`). |
| Limits | 100 lines, 2000 chars per line, body 200 KB (`readJson` already caps at 2 MB), titles 200 chars, descriptions 5000. Text is plain, control characters stripped, always `esc()` on output. |
| Idempotency | `uq_lessons_provider_ref` (section 3.2): same `(module, provider, ref)` is reported `duplicate` and skipped. A repeated commit of the same payload creates nothing and returns `{ created: 0, skipped: n }`. |
| Durations | Mandatory per line, integer 1 to 86400, enforced by the existing `checkLesson()` per row. No duration, no commit. This honours "staff-entered duration stays authoritative". |
| Registry hook | `registry.get(provider).parseUrl(line.url)` and `validateRef`. With only `file` and `stub` registered, the feature is fully testable offline. For `file` the "link" is an `/uploads/...` path or an approved internal URL (external media hosts are being closed under ADR-0009 D8). |
| Output | One `video_imports` row (counts only) and N lessons appended to the module in line order. Course publish gate: refused while any lesson has `duration_sec = 0` or its provider's playback is off. |
| Audit | `video_imports.created_by`, `created_at`, `summary_json`. |

### G-C. Certificate assessment requirement (D4)

Today `recomputeProgress` (`server/server.js:108-122`) inserts a certificate whenever every item is complete, and a quiz item is complete only when passed (`courseItems`, `completed: !!q.passed`). So "all items complete" already implies "all quizzes passed". The gap is the case of **no quiz at all**.

Design:
- Migration: `ALTER TABLE courses ADD COLUMN cert_policy TEXT NOT NULL DEFAULT 'completion'` (idempotent via `addColumn`). Allowed values `completion`, `assessment`. Existing rows stay `completion`. **No retroactive change:** issued certificates are never revoked or rewritten, existing enrolments and `completed_at` values are untouched.
- One helper, `certificateEligible(courseId)`, next to `recomputeProgress`: effective policy is `assessment` if the stored value is `assessment` **or** the course contains any lesson with `provider <> 'file'`. Under `assessment` the course must contain at least one gradeable quiz (one with at least one question or an LMS-6 bank draw; one definition shared with LMS-6). Combined with "all items complete" this yields "a passed assessment".
- `recomputeProgress` still stores `progress` and `completed_at` (the learner has completed the course), and inserts the course certificate only if `certificateEligible`. The learner sees "Course complete. A certificate needs a passed assessment, and this course has none" when ineligible. Staff see a publish warning on any provider course with no quiz.
- **Paths (ADR-0007, LMS-5b):** a path certificate is issued when every course in the path is complete. Without a rule, a path would be a back door to a certificate for watching alone. So `issuePathCertificates` requires each member course to be complete **and** `certificateEligible`. One shared function, no duplicate rules. Because no course contains a provider lesson yet, and every existing course is `completion`, **nothing changes today**: both rules are dormant until a provider lesson exists. They can ship before any Google work.
- Optional (1 point): a "Require a passed assessment for the certificate" checkbox in the course editor sets `cert_policy = 'assessment'` for any course.
- Tests: default and migration idempotency; a `file`-only course certifies as before; a course with a `stub` lesson and no quiz reaches 100% with no certificate; with a passed quiz it certifies; `cert_policy = 'assessment'` on a `file` course behaves the same; paths follow the same rule; issued certificates survive a later policy change; verify page unchanged.

### G-D. Revised Sprint 4 groundwork story plan (supersedes section 13 for planning)

Each row is its own branch, review and merge; **no row mixes security remediation with video work.** Estimates are Fibonacci. Sprint 4 holds about 15 to 19 points, so the rows are ordered by priority and the Scrum Master cuts the line.

| Order | ID | Story | Pts | Owner | Branch | Depends |
|---|---|---|---|---|---|---|
| 1 | H-1 | Security headers and CSP in report-only, plus the inline `onclick` refactor (ADR-0009) | 3 | backend-developer, frontend-developer | `sec/headers` | none |
| 2 | H-2 | CSP enforce after zero violations; headers e2e; flip default (ADR-0009) | 2 | backend-developer, qa-engineer | `sec/headers-enforce` | H-1 |
| 3 | H-3 | Seed clips self-hosted: **already done in the working tree as LMS-42** (uncommitted on 2026-12-22). Remaining: commit/merge it, add an idempotent migration for databases seeded earlier (their rows still point at the Google host), drop the seed host from the e2e allowance (ADR-0009 section 4) | 1 | backend-developer, qa-engineer | `data/seed-videos` (LMS-42) | before H-2 enforce |
| 4 | SC-1 | Cookie sessions, server side, CSRF guard, flag (ADR-0008) | 3 | backend-developer | `sec/cookie-server` | H-1 |
| 5 | SC-2 | Cookie sessions, client and e2e helpers (ADR-0008) | 3 | frontend-developer, qa-engineer | `sec/cookie-client` | SC-1 |
| 6 | C-1 | Certificate assessment rule, `cert_policy`, path interplay (G-C) | 3 | backend-developer | `feat/cert-policy` | LMS-5b merged |
| 7 | P-1 | Provider registry, `file` and `stub` providers, schema migration, zero-contact guard, publish gate (G-A) | 5 | backend-developer | `feat/provider-registry` | none |
| 8 | P-2 | Client `createTracker` and HTML5/stub adapters, no behaviour change (3.4) | 3 | frontend-developer | `feat/video-adapters` | none |
| 9 | I-1 | Bulk video-link import with preview (G-B) | 5 | backend-developer, frontend-developer | `feat/bulk-link-import` | P-1 |
| 10 | SC-3 | Token out of login body for web clients, ops note (ADR-0008) | 2 | backend-developer, devops-engineer | `sec/cookie-finish` | SC-2 |

Total 30 points. Suggested Sprint 4 cut at about 18: H-1, H-2, H-3, SC-1, SC-2 (security first), then C-1 if capacity remains. P-1, P-2, I-1 follow. Files per story are as in ADR-0008 and ADR-0009 and sections G-A to G-C; stories that edit `server/server.js` run in series. **Never in this plan:** a YouTube module, a player adapter for Google, a consent facade that loads anything external, the Data API.

### G-E. Evidence required for each story (Definition of Done addition)

Each story lists its acceptance criteria in Given/When/Then and names the automated test that proves each one, as in ADR-0008 and ADR-0009. Security stories additionally attach the output of `node docs/spikes/token-isolation/run.cjs` (20 claims) when they touch sessions or headers.

## 0. Executive summary (one page, for decision)

**What you asked for.** Staff paste a public YouTube playlist link when creating a course. The LMS turns each video into a lesson. Staff can edit titles, descriptions and lengths. Learners watch inside the LMS, with progress, resume and a dashboard. The LMS alone decides who completed a course and who gets a certificate. YouTube only delivers the video.

**What we propose.**
1. **A "video provider" layer**, so YouTube is the first plug-in and Vimeo or others can be added later without redesign. Server: each lesson stores `provider` and `provider_ref` and the server builds the player address, never the browser or the pasted text. Browser: one small adapter per provider that reports plain events (playing, paused, time, ended, error) into the progress tracking we already have.
2. **Nothing about the anti-cheat changes.** The server still caps credit by real elapsed time, still uses the staff-entered length as the only length (ADR-0005), and still fails closed.
3. **Privacy first.** Videos use the YouTube privacy-enhanced address (`youtube-nocookie.com`) and sit behind a click-to-load notice. Until the learner agrees, the page contacts nothing at Google, not even for thumbnails. The consent is recorded.
4. **Keep Google code out of the LMS page.** Google's helper script would run with the same powers as our own code, including access to the login token. We recommend a separate sandboxed player page (or, as fallback, no Google script at all), plus a strict Content-Security-Policy. Moving the login token to an HttpOnly cookie is an optional extra layer.
5. **No certificate for watching alone.** Any course containing third-party videos can issue a certificate only after the learner passes an assessment. This also reduces the risk of being read as "paying for views", which YouTube's policies prohibit (unverified, to be checked).
6. **Off by default.** The YouTube provider is a switch, off until compliance is approved.

**The one hard conflict: "paste a playlist URL".** Reading a playlist's contents reliably needs the official YouTube Data API (a Google key, a daily quota, extra terms, and rules on how long we may keep Google's data). That contradicts "avoid API dependencies". **Recommendation:** in Sprint 4 build the provider layer and a **bulk "paste video links" import with no API** (works today, zero Google dependency apart from the player). Build **playlist-URL import via the Data API as a separate, optional story**, only if you accept the API terms (decision D1). Scraping is rejected.

**Decisions we need from you** (full list in section 11): D1 playlist import route, D2 consent wording and who approves it, D3 certificate-requires-assessment policy, D4 isolated player origin, D5 cookie-token change, D6 who signs the compliance gates (legal/DPO).

**Size.** About 45 points of work, more than one sprint (recent velocity is 15 to 19). We propose Sprint 4 = gates, foundation, consent, YouTube playback and bulk import (about 19). Sprint 5 = playlist API import, health view, hardening.

**Honest limit of this document.** Google's official documentation was unreachable from our network (HTTP 403 on every Google host). Every YouTube-specific claim below that is not about our own code is **recollection and marked unverified**. A human must check the sources listed in section 12 before approval.

## 1. Requirements

| # | Requirement | Source |
|---|---|---|
| R1 | Staff paste a public YouTube playlist URL when creating a course | Stakeholder |
| R2 | Playlist videos become individual lessons automatically | Stakeholder |
| R3 | Staff edit lesson title, description and duration | Stakeholder |
| R4 | Learners open each video as a lesson; progress, course progress, resume on the dashboard | Stakeholder |
| R5 | LMS owns enrolment, progress, assessment and certificates. YouTube = delivery only | Stakeholder |
| R6 | Staff-entered duration is authoritative (ADR-0005) | ADR-0005 |
| R7 | Official embedded player, Privacy-Enhanced Mode where appropriate. Never download, modify or rehost | Stakeholder |
| R8 | Never expose LMS tokens or credentials to third parties | Stakeholder |
| R9 | Assess GDPR, cookies, tracking and consent before loading embedded content | Stakeholder |
| R10 | Do not bypass disabled embedding. Handle ads, removed videos, regional restrictions | Stakeholder |
| R11 | Review YouTube developer policies including incentivised viewing. No certificate merely because a video ended | Stakeholder |
| R12 | Reusable provider architecture. Simple first version, no unnecessary API dependency | Stakeholder |
| R13 | Zero runtime npm dependencies (CLAUDE.md). `fetch` and `node:*` only | Engineering rule |

## 2. Where we are today (verified in the code)

- `lessons(video_url, duration_sec, type)`. No provider column. Heartbeat `POST /api/lessons/:id/progress` (`server/server.js:423`): delta capped at `elapsed * 2.05`, only `lessons.duration_sec` counts, completion at 90%, `duration_required` when 0. `checkLesson()` (`:369`) requires an integer duration 1..86400 for videos.
- Certificates: `recomputeProgress()` (`server/server.js:108-122`) inserts a certificate when **every item is complete**. A course made only of videos therefore yields a certificate for watching alone. This is the behaviour R11 forbids for third-party video. See section 8.
- The bearer token is in `localStorage` (`lms_token`, `public/app.js:29, 317`). The server sets **no** CSP, Referrer-Policy or frame-ancestors header (`server/server.js` writes only content-type, cache and range headers).
- Course description and lesson text already pass through `esc()` in the client. PDF lessons already render an iframe from `attachment_url` (`public/app.js:489`).

## 3. Proposed architecture

### 3.1 Principles
1. **The provider is a plug-in at the edges only.** Everything in the middle (heartbeat, cap, duration, progress, completion, certificates) is provider-blind and unchanged.
2. **The server owns the embed address.** The browser receives a descriptor, not a URL from staff.
3. **Fail closed.** Unknown provider, bad ref, flag off or any player error means no credit and a clear message.
4. **No new runtime dependency.** Providers are plain modules.

### 3.2 Data model (idempotent migrations in `server/db.js`, using the existing `addColumn` helper pattern at `db.js:157`)

```sql
ALTER TABLE lessons ADD COLUMN provider TEXT NOT NULL DEFAULT 'file';  -- 'file' | 'youtube' | future ids
ALTER TABLE lessons ADD COLUMN provider_ref TEXT;                      -- e.g. 11-char YouTube id; NULL for 'file'
ALTER TABLE lessons ADD COLUMN health TEXT NOT NULL DEFAULT 'unknown'; -- 'ok'|'unknown'|'unavailable'|'not_embeddable'|'region'|'error'
ALTER TABLE lessons ADD COLUMN health_at TEXT;
ALTER TABLE lessons ADD COLUMN import_id INTEGER;                      -- FK-like to video_imports, nullable

CREATE TABLE IF NOT EXISTS video_imports (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, source_kind TEXT NOT NULL,      -- 'url_list' | 'playlist_api'
  source_ref TEXT,                                        -- playlist id when source_kind = 'playlist_api'
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  summary_json TEXT                                       -- counts: created, skipped, rejected
);
-- Idempotent re-import: the same video cannot be added twice to the same module by an import.
CREATE UNIQUE INDEX IF NOT EXISTS uq_lessons_provider_ref
  ON lessons(module_id, provider, provider_ref) WHERE provider <> 'file';

CREATE TABLE IF NOT EXISTS user_consents (                -- GDPR accountability record
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,                                  -- 'video:youtube'
  notice_version TEXT NOT NULL,
  granted_at TEXT NOT NULL DEFAULT (datetime('now')),
  withdrawn_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_consents_user ON user_consents(user_id, purpose);

CREATE TABLE IF NOT EXISTS lesson_player_errors (          -- anonymised counters for the staff health view
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, last_at TEXT,
  PRIMARY KEY (lesson_id, kind)
);

ALTER TABLE courses ADD COLUMN cert_policy TEXT NOT NULL DEFAULT 'completion'; -- 'completion' | 'assessment' (section 8)
```

Notes:
- Existing rows get `provider = 'file'`, so nothing changes for current lessons. `video_url` stays for `file` lessons. For provider lessons `video_url` is set to the canonical watch URL (for display and staff copy/paste), but **only `provider` and `provider_ref` are trusted** to build embeds.
- `lessons.content` is reused as the lesson description (no new column).
- No title or description is stored from Google unless staff import it (A). Staff-edited text is staff content. See section 5 on caching rules.
- `lesson_player_errors` stores counts only, no user id, so the health view carries no personal data.

### 3.3 Server: provider registry (`server/video/`)

Each provider is a module exporting:
```js
{ id: 'youtube',
  enabled(env),                       // reads LMS_VIDEO_PROVIDERS (default empty = off)
  parseUrl(str) -> { ref } | null,    // strict allowlist (rules of ADR-0004 (e)), https only, exact host match
  canonicalUrl(ref) -> string,
  validateRef(ref) -> boolean,        // /^[A-Za-z0-9_-]{11}$/ for YouTube
  embed(ref, { origin }) -> { src, allow, sandbox, referrerpolicy, title_required: true },
  privacy: { notice_key, hosts: ['www.youtube-nocookie.com'] },
  capabilities: { playlistImport: false|'api', durationProbe: false } }
```
- `server/video/index.js` holds the registry and `resolve(providerId)`. Unknown or disabled provider: 400 `PROVIDER_DISABLED`.
- Lesson create and update (`server/server.js:374, 386`) call `provider.parseUrl()` when a `provider` or a non-file `video_url` is sent, store `provider`, `provider_ref` and the canonical URL, and still run `checkLesson()` (duration 1..86400 stays mandatory).
- `GET /api/lessons/:id` adds `embed: { provider, src, allow, sandbox, referrerpolicy, consent: { required: true, notice_version } }` for provider lessons. The learner response never contains staff-only health data beyond a boolean `unavailable`.
- Heartbeat route: **no change** except it is allowed for any `type = 'video'` regardless of provider.
- `POST /api/lessons/:id/complete` stays staff-only for video (`server.js:453`).

### 3.4 Client: provider adapters (`public/video/`)
Loaded from `public/app.js` via dynamic `import()` so non-video pages stay light.

```js
// adapter contract; all providers emit the same normalised events
const a = createAdapter(lesson.embed, container);   // html5 | youtube
a.on('ready' | 'play' | 'pause' | 'ended' | 'seeked' | 'rate' | 'time' | 'error', handler);
a.getTime(); a.getRate(); a.isPlaying(); a.seek(sec); a.destroy();
// error kinds are normalised: 'unavailable' | 'not_embeddable' | 'region' | 'network' | 'playback'
```
- The existing tracking loop (delta rule `d < 1.5 * max(1, rate)`, heartbeat every 10 s, on pause, end, page leave, resume) is extracted once from the `<video>` code into a provider-blind `createTracker(adapter, lessonId)`. **Step 1 of the build is a pure refactor with the HTML5 adapter and the existing e2e as the safety net.**
- The YouTube adapter has no time-update event, so it polls `getCurrentTime()` about every 500 ms (ADR-0004 (a), secondary source). Seeks are detected by a jump larger than the allowed delta and are simply not credited. Server cap is the guarantee.
- Resume: `a.seek(last_position)` once `ready`.
- UI shows the **server's** `watched_seconds`, not the local count.

### 3.5 Adding a new provider (the test of "reusable")
1. Add `server/video/<id>.js` with the contract above and register it. 2. Add `public/video/<id>.js` implementing the adapter contract. 3. Add its hosts to the CSP builder (one list in `server/video/index.js`). 4. Add a consent purpose `video:<id>` and a notice text. 5. Add a stub for offline tests. 6. Add a compliance register row and set `LMS_VIDEO_PROVIDERS` only after approval. No change to schema, heartbeat, progress, certificates or dashboard. Vimeo would be the first proof (ADR-0004 contains its findings, which are sourced from the vendor repository).

### 3.6 Feature flag
`LMS_VIDEO_PROVIDERS` (comma list, default empty). When a provider is off: create/update with it returns 400, existing provider lessons render a "Video provider disabled by the administrator" state, no Google host appears in the CSP, no network call is possible. A read-only admin page shows flag state. We prefer an environment variable over a database toggle: it is a deployment-level compliance control and cannot be flipped by a compromised staff account.

## 4. Playlist import: options and recommendation

R1 says "paste a public playlist URL". A playlist page is a dynamic Google web page. There is no supported way to list its videos without either the API, Google's player code, or scraping.

| | Option | How | Pros | Cons / obligations | Verdict |
|---|---|---|---|---|---|
| **A** | **YouTube Data API v3**, `playlistItems.list` (and `videos.list` for duration and `status.embeddable`) | Server calls Google with an API key, pages through results (50 per page) | The only supported, stable way to get a playlist. Delivers titles, thumbnails, optionally duration and embeddable flag for pre-checking | Needs a Google Cloud project and API key (a secret). Daily quota (default believed 10,000 units, list calls about 1 unit each, unverified). **YouTube API Services Terms of Service and Developer Policies apply to our whole service**: we must publish a privacy policy that references Google's, may need to display notices, and API-derived data has storage/refresh limits (believed 30 days, unverified). Server-side call to Google means the **server IP, not the learner**, contacts Google at import time (no learner data). Quota exhaustion and key leakage are DoS and cost risks. A private/deleted video appears as a placeholder item. Playlist-must-be-public (or unlisted) | **Required for a true "paste playlist URL"**. Conflicts with "avoid API dependencies", so it is **a stakeholder decision (D1)** |
| **B** | **Staff paste a list of video URLs or IDs** (one per line, any supported form) | Server parses each with the provider allowlist, shows a preview table, creates lessons. Staff type durations (or paste them) | No API, no key, no quota, no additional terms beyond the embedded player. Simple, testable offline, matches the "staff-entered duration is authoritative" rule. Works for any future provider | Not literally "paste a playlist URL". Staff copy a list (a few minutes per course). Titles are not fetched, so staff type them (YouTube's oEmbed endpoint could fill titles, but that is an undocumented-to-us server call and another terms question, so deliberately excluded) | **Recommended for Sprint 4** |
| **C** | Enumerate via the embedded player's playlist support in the staff browser | Staff browser loads a `list=...` embed and reads the playlist ids through the player API | No API key | Loads Google script/iframe in the staff session (token exposure, section 6), cookies/consent for staff too, behaviour unverified and fragile, no titles or durations, not testable offline | Not recommended. Possible short spike only if D1 refuses the API |
| **D** | Scraping YouTube pages or feeds | Fetch HTML and parse | Needs nothing | Prohibited by YouTube's terms (believed, unverified), brittle, SSRF surface, legal exposure | **Rejected** |

**Recommendation.** Sprint 4 builds **B** and the provider layer. Build **A** only after the stakeholder answers D1 "accept API Services terms, key management and caching limits". If accepted, A is a thin extra importer (`capabilities.playlistImport = 'api'`) that feeds the same preview-then-create flow as B, so none of the other work is wasted. To honour R1 as closely as possible without the API, the import dialog accepts a playlist URL and, when A is off, explains plainly "Paste the individual video links instead" (we never silently scrape).

**Import rules (both A and B).** Maximum 200 items per import (hard limit), 50 per API page, preview before commit, dry-run summary (`created / skipped duplicate / rejected`), one transaction, imported lessons start with `duration_sec` unset and are **blocked from publishing the course until staff confirm every duration** (ADR-0005 fail-closed; the course builder's "No length set" badge, LMS-22, shows which). With A, `contentDetails.duration` can pre-fill the field, but staff must still confirm, and the stored value is the staff value. Titles and descriptions are plain text, length-limited, control characters stripped, always `esc()`-ed on render. Re-import is idempotent through `uq_lessons_provider_ref`. API metadata caching: the LMS stores only the staff-confirmed lesson fields plus `provider_ref`; **do not store raw API payloads**, and treat a refresh as manual and explicit.

## 5. Privacy-Enhanced Mode and consent

- **Privacy-enhanced embed** = the `https://www.youtube-nocookie.com/embed/<id>` host. What Google says it does (unverified, check support.google.com/youtube/answer/171780): it does not store information about visitors in their browser unless they play the video. What it does **not** do (unverified, must be confirmed): it still sends the learner's IP address and user-agent to Google when the iframe loads, it does not stop Google setting cookies or using local storage once playback starts, and it does not remove ads or the need for consent where ePrivacy applies. Therefore the embed alone does not make loading consent-free.
- **Consent gate / click-to-load facade.** The lesson page renders a local placeholder: title, our own icon, notice text "This video is hosted by YouTube (Google). Loading it sends your IP address and device information to Google and may set cookies on their domain. Learn more.", buttons "Load video" and "Open on YouTube instead" (the latter is a plain link, earns no credit, and is labelled as such). Rules:
  - Before the click **no request goes to any Google host**: no iframe, no script, **no thumbnail** from `i.ytimg.com`.
  - Consent is explicit, per provider, withdrawable. It is recorded in `user_consents` (`POST /api/consents`, `DELETE /api/consents/:purpose`, `GET /api/consents`) with the notice version. The client may remember it per session; remembering across sessions requires the server record (so it follows the account, not the browser).
  - Withdrawal is as easy as granting (a Profile switch).
  - Declining never blocks the learner from the rest of the course. The lesson stays incomplete, and staff can offer a text alternative (existing text lessons).
  - Whether our own `localStorage` token needs consent is outside this feature (strictly necessary for the service, believed exempt; for legal review).
- Notice text and the privacy policy page are **owned by legal/DPO (D2)**. We ship placeholder text with a version number so approved text can be swapped without code changes.
- A DPIA screening and international-transfer analysis are in the risk register. They are legal decisions, not engineering ones.

## 6. Keeping third-party code away from the login token

The token lives in `localStorage.lms_token`, readable by any script running in the LMS origin. Google's `iframe_api` script (the normal way to get player events) would be loaded into that origin. A compromise or malicious change at the script host would let it read the token and act as the user. Options:

| Approach | How | Pros | Cons |
|---|---|---|---|
| **1. Official `iframe_api` script in the LMS page** | Standard documented method | Simplest, supported, has `onError` codes | Third-party script runs with full access to the page and token. **Not acceptable** without moving the token (option 5) |
| **2. Plain iframe with `enablejsapi=1` + our own `postMessage` handling** | We create the iframe, send `{"event":"listening"}`, read `infoDelivery` messages (current time, state), validate `event.origin === 'https://www.youtube-nocookie.com'` and `event.source` | **No Google script in our origin.** Smallest change | The message protocol is, to our knowledge, **not documented as a stable public interface** (unverified), so it can change without notice. Also arguably outside the "official IFrame API" the policy refers to (needs legal read). Fragile error mapping |
| **3. Isolated relay page** | A tiny page we serve from a **different origin** (e.g. `player.<lms-domain>` or a second port) that loads `iframe_api` and forwards normalised events to the LMS by `postMessage` (origin-checked, no token ever sent to it). Embedded as `<iframe sandbox="allow-scripts allow-same-origin" src="https://player...">` | Uses the official documented API. Google script cannot read the LMS storage because the origin differs. Same relay serves every future provider | Needs a second origin (DNS/TLS or port) in every deployment. A sandboxed opaque-origin variant (`sandbox="allow-scripts"` without `allow-same-origin`, `srcdoc` or same host) avoids the second origin but whether YouTube's player accepts an opaque (`null`) origin is **unknown and must be spiked** |
| **4. Token never reachable** | Option 5 below | Defence in depth for any option | Cost below |
| **5. Move the token to an HttpOnly, Secure, SameSite=Strict cookie** | `Set-Cookie` on login; API reads it; drop `localStorage` use | Script injection (ours or theirs) can no longer steal the session | Needs CSRF defence (SameSite plus a required custom header such as `X-Requested-With`, or double-submit token), `credentials: 'same-origin'` on every `fetch`, change to logout/expiry, and test updates (tests use Bearer headers today: keep Bearer accepted for API clients). Media Range requests work with cookies. About 5 points. Affects every endpoint, so a dedicated story and ADR amendment |

**Recommendation.** Do a 2-point spike first. Preferred outcome: **option 3** (cross-origin relay), with **option 2** as the fallback if a second origin is impractical, and **never option 1 without option 5**. Option 5 is recommended anyway as defence in depth, scheduled in Sprint 5 unless D4 picks option 1 (then it becomes a prerequisite). Regardless of option, send the lesson page **no token to the player page and no LMS URL parameters containing user data** to Google (the iframe `origin` parameter is our site origin only).

## 7. Browser hardening

> **Superseded by ADR-0009** for the header set (approved, D6). Corrections found while designing it: `X-Frame-Options: DENY` and `frame-ancestors 'none'` would break our own PDF lessons, so `/uploads/` uses `SAMEORIGIN` and `'self'`; the policy uses `style-src-attr 'unsafe-inline'` because the app has 84 inline `style=` attributes; and `frame-src` lists no external host until a provider is approved. The iframe attribute list below applies only when a provider is approved.

Add one server-side header set (a new, small middleware in `server/server.js`), applied to all responses:
- `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'` (the SPA uses inline style attributes, verify before enforcing); `img-src 'self' data: blob:`; `media-src 'self' https:` (staff can paste external video file URLs today, to be reviewed); `connect-src 'self'`; `frame-src 'self' <provider hosts when enabled>`; `frame-ancestors 'none'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`. With option 3 the `script-src` for Google is on the **relay origin only**, never on the LMS origin. With the flag off, no Google host is listed. Roll out in report-only mode first (`Content-Security-Policy-Report-Only`), then enforce. `public/index.html` has one module script and no inline script (verified), which suits `script-src 'self'`.
- `Referrer-Policy: strict-origin-when-cross-origin`. **Not** `no-referrer`: YouTube is believed to need a referrer for embeds (unverified, recollection of "Error 153"-type failures).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (clickjacking, legacy), `Permissions-Policy` limiting camera, microphone, geolocation.
- iframe attributes, built server-side by the provider: `src` (nocookie host, `enablejsapi=1`, `origin=<site origin>`, `rel=0`, `playsinline=1`), `allow="encrypted-media; picture-in-picture; fullscreen"` (**no autoplay, no accelerometer, no gyroscope**), `referrerpolicy="strict-origin-when-cross-origin"`, `sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"` (the sandbox protects the LMS: the frame is cross-origin anyway, `allow-same-origin` here applies to YouTube's own origin; whether YouTube needs any other flag is unverified), `title` attribute (required for accessibility), `loading="lazy"`. We **do not** use parameters that hide controls or branding (no `controls=0`, no `modestbranding`), do not overlay the player, do not resize below the vendor minimum, and do not try to skip ads.

## 8. Certificate policy (LMS stays the source of truth)

Today a certificate is issued when every item is complete (`recomputeProgress`, `server/server.js:117`). With third-party video, "complete" means watched enough, which is not proof of learning and is the closest thing in our product to an incentive for viewing.

Proposal:
- New setting `courses.cert_policy`: `completion` (today's behaviour) or `assessment` (**certificate requires at least one assessment in the course and all assessments passed**, in addition to all items complete).
- **Server-enforced derived rule:** a course containing any lesson with `provider <> 'file'` is treated as `assessment` regardless of the stored value. Staff cannot turn it off. The importer sets `assessment` explicitly for clarity.
- `recomputeProgress()` still records `progress = 100` and `completed_at` (course completion), but inserts the certificate only if the policy is satisfied. The learner sees "Course complete. Certificate available after you pass the assessment" if not.
- Publishing a course that has a provider lesson and no quiz shows a warning "no certificate can be issued" (staff decision: add a quiz or accept no certificate).
- **Impact on existing data:** migration sets every existing course to `completion` (default), and no existing course contains a provider lesson, so **no existing seeded course or issued certificate changes**. Existing issued certificates are never revoked. Tests that rely on video-only certificates keep passing because they use `file` lessons.
- Open question D3: do you want `assessment` available for all courses, and should it become the default for new courses?

## 9. Error and edge handling

| Situation | Detection | Learner sees | Staff sees | Credit |
|---|---|---|---|---|
| Embedding disabled by the owner | Player error (believed codes 101/150, unverified) | "The owner of this video does not allow it to be played here." No workaround, no "open on YouTube" credit | `health = not_embeddable`, red badge | None |
| Removed or private | Player error (believed 100) or API placeholder at import | "This video is no longer available." | `health = unavailable` | None |
| Region blocked | Player error / in-player message (indistinguishable from removed in some cases, unverified) | "Not available in your region" or the generic unavailable text | `health = region` (counted, not user-attributed) | None |
| Ads, buffering | No `currentTime` progress during an ad | Normal player behaviour. We do not skip or block ads, nor detect them | Nothing | Fail-closed, less credit; staff should set a duration that tolerates ads |
| Offline or Google unreachable | iframe/script load timeout (10 s) | "Could not reach YouTube. Retry." | Nothing | None |
| Autoplay blocked | `onAutoplayBlocked` no-op | Press play | Nothing | None |
| Provider flag off | Server | "Video provider disabled by the administrator" | Flag state page | None |
| Consent declined | Client | Facade stays, text alternative suggestion | Nothing | None |

- **Staff "lesson health" view** (new staff-only endpoint `GET /api/courses/:id/video-health` and a course-builder panel): per provider lesson, `health`, `health_at`, error counts from `lesson_player_errors`, and an "I fixed it" button. Learners report errors with `POST /api/lessons/:id/player-error { kind }` (auth, enrolled-only via `accessItem`, kind from an enum, rate-limited per user and lesson, increments a counter, stores no user id). Health is advisory and is never used to grant or deny credit. With A, a staff-triggered "re-check" can call `videos.list` for `status.embeddable` and `privacyStatus`.
- A learner stuck on a lesson that staff cannot fix is a real operational gap. An admin "complete for learner with reason" override (audit-logged) is **out of scope here** but flagged as a follow-up so it does not become a workaround via the database.

## 10. Test strategy (offline, no Google contact in CI)

- Server unit tests for each provider's `parseUrl`/`validateRef`/`embed` with accept and reject tables, and tests that `PUT/POST` lessons reject a forged provider or ref, a disabled provider, and a missing duration.
- A **stub provider** (`id: 'stub'`, enabled only in tests via `LMS_VIDEO_PROVIDERS=stub`) proves the architecture: the same heartbeat, cap and certificate tests run against it. This is the guard that a new provider needs no server redesign.
- E2E: extend `routeExternal()` in `test/e2e/helpers.cjs` so any Google host not stubbed **fails the test** (this is also the assertion that nothing contacts Google before consent). Stubs for the relay/player expose a fake clock (`play, seek, setRate, error(kind)`). Cases: facade makes zero external requests; consent persists and can be withdrawn; 1x completes; seek-to-end does not; rate cap; resume; each error kind shows its message; health counter increments.
- Certificate tests: `assessment` policy, derived rule for provider courses, existing courses unchanged.
- Optional manual smoke test against the real player before release, outside CI (stubs can drift from the real API).

## 11. Decisions needed from the stakeholder

| ID | Decision | Recommendation |
|---|---|---|
| D1 | Playlist import route: B only, or B then A (Data API)? | B in Sprint 4. A only after accepting API Services Terms, key management and caching limits |
| D2 | Who approves the consent text, privacy notice and DPIA screening (legal/DPO)? | Name an owner before build starts |
| D3 | Certificates for courses with third-party video require a passed assessment (server-enforced)? Also offer it for other courses? | Yes to the first. Offer to all, default `completion` for old courses |
| D4 | Player isolation: cross-origin relay (needs second origin) vs plain iframe + our own message handling? | Spike, prefer relay |
| D5 | Move the session token to an HttpOnly cookie? | Yes, Sprint 5 (prerequisite if D4 = official script on LMS origin, which we advise against) |
| D6 | Who signs the compliance gates and when? | Before Sprint 4 build of any Google-contacting code |
| D7 | Is "Open on YouTube instead" (no credit) acceptable on the facade? | Yes, it is a plain link |

## 12. Sources that need a human check before approval

None of these could be opened from our network (HTTP 403 on all Google hosts, 2026-12-22). Every claim from them is unverified until checked.
1. https://developers.google.com/youtube/iframe_api_reference (events, error codes, playback rates, `enablejsapi`, postMessage behaviour, origin/referrer requirements).
2. https://developers.google.com/youtube/terms/api-services-terms-of-service (embedding obligations, scope, privacy policy and notices, data storage and refresh limits).
3. https://developers.google.com/youtube/terms/developer-policies (incentivised viewing, not hiding or modifying the player, ads, attribution).
4. https://support.google.com/youtube/answer/171780 (privacy-enhanced mode: what is and is not stored).
5. https://developers.google.com/youtube/v3/docs/playlistItems/list (parameters, quota cost, private/deleted placeholders) and `videos.list` (`contentDetails.duration`, `status.embeddable`).
6. Also worth checking: the YouTube Terms of Service on automated access (for rejecting D), and the YouTube Data API quota page.

## 13. Sprint 4 story breakdown (proposal; points are Fibonacci; each is at most 8)

Recent velocity is 15 to 19. Total below is about 45, so the Scrum Master must split across Sprint 4 and Sprint 5. Order matters; same-file stories are sequenced, not parallel.

| # | Story | Pts | Owner | Files | After | Sprint |
|---|---|---|---|---|---|---|
| G0 | Compliance gates signed (checklist in risk register) and 2-point spike: relay vs postMessage, opaque origin behaviour | 2 | tech-lead | `docs/adr/0006-*`, `docs/compliance/*` | none | 4 |
| 4.1 | Provider registry, schema migration, URL validation, stub provider, feature flag | 5 | backend-developer | `server/video/*` (new), `server/db.js`, `server/server.js` (lesson routes), `test/video-providers.test.js` | G0 | 4 |
| 4.2 | Security headers and CSP (report-only, then enforce) | 3 | backend-developer | `server/server.js` (header middleware, after 4.1), `test/security-headers.test.js` | 4.1 | 4 |
| 4.3 | Client refactor: `createTracker` + HTML5 adapter, no behaviour change | 3 | frontend-developer | `public/app.js`, `public/video/*` (new) | none, parallel with 4.1 | 4 |
| 4.4 | Consent record API and facade UI with placeholder notice | 3 | backend + frontend | `server/server.js` (after 4.2), `server/db.js`, `public/app.js`, `docs/design/*` (UX spec) | 4.1, 4.3 | 4 |
| 4.5 | YouTube provider and adapter (relay or message handler per spike), error mapping | 8 | frontend-developer (+ backend 4.1 module) | `public/video/youtube.js`, `server/video/youtube.js`, relay page | 4.3, 4.4, G0 | 4 |
| 4.6 | Bulk "paste video links" import with preview, idempotent, limits, publish gate until durations set | 5 | backend + frontend | `server/server.js` (after 4.4), `public/app.js` | 4.1 | 4 or 5 |
| 4.7 | Certificate policy (`cert_policy`, derived rule, learner messaging) | 3 | backend + frontend | `server/server.js` (`recomputeProgress`), `server/db.js`, `public/app.js` | 4.1 | 4 |
| 4.8 | Offline e2e: stub players, zero-external-request assertion, error kinds | 5 | qa-engineer | `test/e2e/*`, `test/e2e/fixtures/*` | 4.5 | 4 or 5 |
| 4.9 | Lesson health view and learner error report | 5 | backend + frontend | `server/server.js`, `public/app.js` | 4.5 | 5 |
| 4.10 | Playlist-URL import through the Data API (**only if D1 = yes**): key via env, quota guard, paging, preview, no raw payload storage | 8 | backend-developer | `server/video/youtube-api.js`, `server/server.js` | 4.6, D1 | 5 |
| 4.11 | HttpOnly cookie session and CSRF defence (D5) | 5 | backend + frontend | `server/server.js`, `public/app.js`, tests | none | 5 |

Suggested Sprint 4 (about 20 points): G0, 4.1, 4.2, 4.3, 4.4, 4.5, 4.7. Sprint 5: 4.6, 4.8, 4.9, 4.10, 4.11. If the stakeholder wants bulk import in Sprint 4, drop 4.2 hardening to report-only and move 4.7 back.

## 14. Out of scope (deliberately)

Downloading, caching, proxying or re-hosting any video, audio or caption; scraping; hiding or restyling the YouTube player, controls or branding; skipping, blocking or detecting ads; captions or chapters integration; YouTube login or account linking, YouTube Analytics, comments, likes; live streams and Shorts; auto-sync of playlist changes (re-import is manual); using YouTube data for analytics beyond our own progress; Vimeo and other providers (the architecture allows them; each needs its own compliance review); admin complete-on-behalf override; automatic certificates from playback.

## Decision

Proposed: adopt sections 3 to 9 as the target design, with B-first playlist import and the gated provider flag, subject to decisions D1 to D7 and the compliance checklist.

## Consequences

- Positive: a new provider is a module pair plus a notice, with no change to progress or certificates. The anti-skip guarantee, the fail-closed rule and the staff-authoritative duration are untouched. No Google contact before consent. Certificates cannot be earned by viewing alone for third-party video.
- Negative: more moving parts (relay or message handler, consent records, CSP). About 45 points before the full requirement set (including API import) lands. B-first means staff paste links rather than one playlist URL. API-based import, if chosen, brings external terms, a secret and a quota.
- Residual: client-reported progress is spoofable in principle. Only the wall-clock cap protects completion, which is why completion is never enough for a certificate on third-party content. A video can disappear at any time. Compliance conclusions here are engineering assessments, not legal advice.
