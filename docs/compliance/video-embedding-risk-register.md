# Video embedding (YouTube first): compliance and security risk register

- **Status:** Draft for stakeholder review. **Gate: no Sprint 4 build of Google-contacting code until the checklist in section 5 is signed.**
- **Date:** 2026-12-22. **Owner:** tech-lead. **Design:** `docs/adr/0006-video-provider-architecture.md`.
- **Not legal advice.** This register is an engineering assessment. It is not a legal opinion and does not replace review by qualified counsel or a Data Protection Officer. Items marked "needs legal/DPO review" must be decided by them.
- **Verification status.** Google's official pages could not be opened from our network (HTTP 403 on developers.google.com and support.google.com, 2026-12-22). Every statement about YouTube terms, policies, error codes, quotas or privacy behaviour is **unverified (recollection)** and must be checked against the official text before approval. Statements about our own code were verified in the repository.

## 1. Executive summary

1. The design contacts Google only after an explicit, recorded learner click, using the privacy-enhanced host, with no thumbnails or scripts loaded earlier.
2. The biggest **security** risk is third-party script running beside our login token. We mitigate by keeping Google's script off the LMS origin (isolated relay or no script), a strict CSP, and optionally an HttpOnly cookie.
3. The biggest **policy** risk is YouTube's ban on incentivised viewing (unverified). We mitigate by never issuing a certificate for watching alone and never rewarding platform metrics.
4. The biggest **scope** risk is that a true "paste playlist URL" needs the Data API, which brings terms, a secret, a quota and data-retention limits. That is a stakeholder decision (D1). Bulk link import avoids all of it.
5. The biggest **legal** unknown is whether loading the embed needs prior consent in your jurisdictions, and what the privacy notice must say. Legal/DPO must decide. The consent gate is built to be the safe default.
6. Videos can vanish, be region-blocked or disable embedding at any time. We show clear messages, never bypass, and give staff a health view.
7. Client-reported watch progress is spoofable. The server wall-clock cap is the only guarantee, which is another reason certificates need an assessment.
8. Many rows depend on official text we have not read. Most of the 26 risks below depend on at least one unverified fact. Only R05, R19, R22, R23 and R24 rest wholly on facts verified in our own repository.

## 2. Scoring
Likelihood and impact: **L**ow, **M**edium, **H**igh. Status: Open, Mitigated by design (design exists, not built), Accepted (needs stakeholder), Blocked (needs legal or decision). Verification: **verified** = confirmed from our code or an official text we could read. **unverified** = recollection or secondary source.

## 3. Risk table

| ID | Risk | L | I | Mitigation | Owner | Status | Legal/DPO review | Verification |
|---|---|---|---|---|---|---|---|---|
| R01 | **GDPR/ePrivacy: embed sets cookies or uses local storage on Google domains**, and Google receives IP, user-agent and referrer when the iframe loads. This is processing of learners' personal data by a third party | H | H | Click-to-load facade, no Google request before consent, `youtube-nocookie.com`, no autoplay, no thumbnails from Google, consent text approved by legal, consent withdrawable | tech-lead (build), legal (text) | Mitigated by design / Blocked on text | **Y** | unverified (privacy-enhanced mode behaviour per support.google.com/youtube/answer/171780 must be read). That our code issues no Google request pre-consent is testable and verified once built |
| R02 | **Consent validity**: wording, granularity, proof of consent, withdrawal, whether consent is needed at all (legitimate interest, "strictly necessary" arguments) | M | H | Per-provider purpose `video:youtube`, versioned notice, server record in `user_consents`, withdrawal switch, declining never blocks other course content | product-owner + legal | Blocked | **Y** | unverified (legal question) |
| R03 | **International transfers** of learner data to Google (US) | M | H | Document in the privacy notice. Rely on Google's own transfer mechanism and the data-privacy framework (to be confirmed). Option: leave the provider off for jurisdictions that disallow | legal/DPO | Open | **Y** | unverified |
| R04 | **DPIA / records of processing**: adding a processor or independent controller may require a DPIA screening and an update to the record of processing | M | M | Provide this register and ADR-0006 as input. DPO decides whether a DPIA is needed. Update the privacy notice, with a link to Google's policy | DPO | Open | **Y** | unverified |
| R05 | **Privacy notice out of date**: no notice presently mentions third-party video | H | M | Add a versioned notice page and link from the facade and Profile before enabling. Text owned by legal | product-owner | Open | **Y** | verified (no notice page exists in the repo) |
| R06 | **YouTube API Services Terms and Developer Policies** apply to our use of the embedded player and especially to the Data API. Obligations (believed): do not obscure or modify the player, keep branding, show required notices, publish a privacy policy referencing Google, allow users to revoke, respect storage and refresh limits | M | H | Use the player unmodified (no hidden controls, overlays, resizing below minimum). Staff-edited text only, no raw API payload stored. Read the terms in full before approval | tech-lead + legal | Blocked | **Y** | unverified (official text unread) |
| R07 | **Incentivised viewing**: policies are believed to prohibit rewarding users for watching, views or other engagement metrics. Tying course completion or a certificate to watch time could be read as a reward for viewing | M | H | (a) No certificate from watching alone for third-party video: a passed assessment is required (server-enforced derived rule). (b) Completion rule is internal progress, never a reward for YouTube metrics (we do not count views, likes, subscriptions). (c) No pop-ups urging replays or autoplay loops. (d) Legal to confirm that educational progress tracking is outside the prohibition | tech-lead + legal | Mitigated by design / needs confirmation | **Y** | unverified |
| R08 | **Copyright**: staff embed videos they have no right to use, or videos whose owner has disabled embedding | M | M | Use only the official embed. Never download or rehost. Do not bypass `not_embeddable` (no link-out credit). Staff acknowledgement text when adding a video ("I confirm I may use this video for training"). Takedown contact in the privacy/terms page | product-owner | Mitigated by design | **Y** | unverified |
| R09 | **Removed, private, region-blocked or embedding-disabled videos** strand learners (fail-closed means no completion) and can block certificates | H | M | Normalised error kinds, clear learner messages, staff health view, replace-video flow, learner error report, text-lesson alternative. Admin override is a follow-up (out of scope) | backend + frontend | Mitigated by design | N | unverified (exact player error codes and region-block signalling) |
| R10 | **Ads**: pre-roll and mid-roll interrupt playback and reduce credited time. Attempting to skip or block them would breach policy | H | L | Never skip, block or detect ads. Staff guidance to set a realistic duration. Fail-closed means ads can only delay completion | product-owner | Accepted | N | unverified |
| R11 | **Token exposure to a third party**: Google `iframe_api` script in the LMS origin could read `localStorage.lms_token` (verified: token is in localStorage, `public/app.js:29, 317`) | M | H | Do not load Google script on the LMS origin. Options: isolated cross-origin relay (preferred) or own message handler. Never send the token to the player or relay. Strict CSP `script-src 'self'`. Optional HttpOnly cookie session (D5) | tech-lead | Mitigated by design / needs decision D4, D5 | N | verified (token storage and absence of CSP), mitigation efficacy unverified until spiked |
| R12 | **Undocumented postMessage protocol**: if we avoid Google's script and speak to the iframe directly, the protocol may be unsupported and break, or be judged outside the "official API" | M | M | Spike first. Prefer the relay that uses the documented API. Keep the adapter small and covered by an optional manual smoke test | tech-lead | Open | **Y** (is it "official embedding"?) | unverified |
| R13 | **XSS via imported titles, descriptions or ids** | M | H | Treat all import text as plain text, strip control characters, length limits, strict id regex (`^[A-Za-z0-9_-]{11}$`), build embed URL server-side from `provider_ref` only, always `esc()` in the client, CSP `script-src 'self'` as second layer | backend + frontend | Mitigated by design | N | verified (current `esc()` rule, CLAUDE.md); new code not yet written |
| R14 | **SSRF / host allowlist** if the server fetches Google (Data API option A) or any user-supplied URL | L | H | Server calls only fixed constants (`https://www.googleapis.com/youtube/v3/...`), never a host or path taken from user input. Playlist id validated by regex. No redirects followed to other hosts, response size and timeout caps. Option B needs no outbound call | backend-developer | Mitigated by design | N | verified (design decision), host name unverified |
| R15 | **API key secret management and quota/DoS** (Option A only): leaked key, quota exhaustion by repeated imports | M | M | Key only in env var, never in the repo, DB, logs or client. Restrict the key to the Data API and to the server IP in the Google console. Import limited to staff, rate-limited, 200-item cap, per-user daily import limit, quota-exhausted message | devops + backend | Open (only if D1 = A) | N | unverified (quota numbers) |
| R16 | **API data retention and caching limits** (Option A): stored titles, thumbnails or metadata may have refresh or deletion limits | M | M | Store only staff-confirmed lesson fields and `provider_ref`, no raw payload, no thumbnails. Manual refresh. Legal to confirm that staff-edited titles are our content | tech-lead + legal | Open (only if D1 = A) | **Y** | unverified (believed 30-day limit) |
| R17 | **Playlist size, pagination and re-import**: huge playlists, duplicates, partial failures | M | L | Hard cap 200 items, 50 per API page, preview then single transaction, unique index `(module_id, provider, provider_ref)`, summary counts, idempotent re-import | backend-developer | Mitigated by design | N | verified (design), API paging unverified |
| R18 | **Clickjacking** of the LMS or of the embedded player | L | M | `frame-ancestors 'none'` and `X-Frame-Options: DENY` (no framing of our app). No overlays on the player. iframe `sandbox` | backend-developer | Mitigated by design | N | verified (no such headers today) |
| R19 | **Supply chain**: relay page or Google script compromised, new npm dependency | L | H | Zero runtime dependencies kept. Relay page is our own static file. Google script only on the isolated origin. CSP limits hosts. Dependabot and lockfile already in place (Sprint 2) | devops-engineer | Mitigated by design | N | verified (zero-dependency rule, lockfile) |
| R20 | **Missing or weak CSP and referrer policy**: no headers today; wrong `Referrer-Policy: no-referrer` could break playback | H | M | Add header set in report-only first, then enforce. Use `strict-origin-when-cross-origin`. Audit external `media-src` and the seed video host first | backend-developer | Open | N | verified (no headers today). Referrer requirement unverified |
| R21 | **Accessibility** of the embedded player and the facade (keyboard, focus, captions, 375px, contrast, iframe `title`) | M | M | UX spec for facade, `title` on iframe, focus management, visible text alternative, test at 375px light and dark per Definition of Done. Player's own captions are YouTube's responsibility | ux-designer + frontend | Open | N | unverified (player accessibility) |
| R22 | **Cheating: client-reported progress remains spoofable.** Forged `watched_delta` and `position` cannot be disproved for any provider | H | M | Server wall-clock cap (verified, LMS-20) is the guarantee: credit at most 2.05x real elapsed time, and completion needs about 44% of the duration in real time. Staff-authoritative duration. For certificates, a passed assessment is required (not playback) | tech-lead | Accepted | N | verified (`server/server.js:421-448`, `test/video-integrity.test.js`) |
| R23 | **Certificates earned for watching only**: today a video-only course issues a certificate at 100% (`recomputeProgress`) | H | M | `cert_policy` plus derived rule `assessment` for any course with a provider lesson. Existing courses unchanged | backend-developer | Mitigated by design / needs decision D3 | N | verified (`server/server.js:117`) |
| R24 | **Wrong staff-entered duration** (too short = easy completion, too long = impossible) | M | M | Duration mandatory 1..86400, import blocks publishing until confirmed (the "No length set" badge), API duration (option A) only pre-fills. Staff guidance | product-owner | Accepted | N | verified (ADR-0005) |
| R25 | **Third-party tracking by the player after consent** (Google may profile the learner on its side) and employer-learner power imbalance weakens "freely given" consent | M | H | Facade clearly offers non-video alternative, "Open on YouTube" never required, no autoplay, privacy-enhanced host, keep the provider off for contexts where consent cannot be free (legal to decide) | legal/DPO | Blocked | **Y** | unverified |
| R26 | **Service availability and dependency**: Google outage, API change or policy change breaks lessons | M | M | Provider is optional and flagged, fail-closed messages, health view, manual smoke test before releases, architecture lets us replace provider | tech-lead | Accepted | N | unverified |

## 4. Decisions needed from the stakeholder

| ID | Decision | Default if not decided |
|---|---|---|
| D1 | Playlist import: accept the YouTube Data API (key, quota, API Services Terms, caching limits)? | B only (bulk link paste, no API) |
| D2 | Name the legal/DPO owner for consent text, privacy notice, DPIA screening, transfers | Provider stays OFF |
| D3 | Certificates for courses with third-party video require a passed assessment | Yes (recommended) |
| D4 | Player isolation approach (relay on a second origin vs own message handling) | Spike, prefer relay |
| D5 | Move session token to an HttpOnly cookie (extra story) | Sprint 5 |
| D6 | Who signs the go/no-go gates below, and the date | No build starts |
| D7 | "Open on YouTube instead" link without credit on the consent facade | Yes |

## 5. Compliance approval checklist (go/no-go gates before Sprint 4 build starts)

All gates must be marked **Go** by the named signer. Any **No-go** stops YouTube work. Non-Google work (provider registry, headers, tracker refactor, certificate policy) may proceed because it contacts no third party.

| Gate | Check | Signer | Status |
|---|---|---|---|
| G1 | A human has read the five official sources (ADR-0006 section 12) and confirmed or corrected every "unverified" item that this design depends on | tech-lead + stakeholder | Open |
| G2 | Legal/DPO has reviewed R01 to R05 and R25, approved the consent mechanism and the notice text, and decided on DPIA and transfers | legal/DPO | Open |
| G3 | Legal has confirmed that the incentivised-viewing prohibition is not triggered by our completion and certificate rules, and approved the assessment requirement (R07) | legal + product-owner | Open |
| G4 | YouTube API Services Terms and Developer Policies have been read in full and the embedding obligations (player unmodified, notices, branding) are reflected in the UX spec (R06) | tech-lead + ux-designer | Open |
| G5 | Decision D1 recorded. If A: key handling, quota and caching limits accepted (R14 to R16) | stakeholder | Open |
| G6 | Decision D4 recorded and the 2-point spike shows the chosen isolation works with the real player (R11, R12) | tech-lead | Open |
| G7 | CSP and header set agreed and run in report-only against the existing app with no violations (R20) | backend-developer | Open |
| G8 | Provider flag default OFF confirmed in code and docs; offline tests prove zero Google contact before consent | qa-engineer | Open |
| G9 | Production privacy policy page and learner-facing consent switch exist | product-owner | Open |
| G10 | Production enablement requires a recorded sign-off of G1 to G9 and a separate release note | stakeholder | Open |

## 6. Sources that must be checked by a human
1. https://developers.google.com/youtube/iframe_api_reference
2. https://developers.google.com/youtube/terms/api-services-terms-of-service
3. https://developers.google.com/youtube/terms/developer-policies
4. https://support.google.com/youtube/answer/171780
5. https://developers.google.com/youtube/v3/docs/playlistItems/list (and `videos.list`)
6. YouTube Terms of Service (automated access), YouTube Data API quota documentation
7. Applicable data-protection and cookie guidance for your jurisdictions (legal/DPO)

## 7. Not legal advice
This document records engineering risks and mitigations. It does not interpret law or Google's terms with authority. Decisions on consent, privacy notices, DPIA, transfers, copyright and the incentivised-viewing rule belong to qualified legal counsel and the DPO. Quotes of YouTube behaviour here are recollections until verified.
