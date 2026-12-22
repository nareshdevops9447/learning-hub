# ADR-0004: Third-party (YouTube / Vimeo) video lessons feed the existing server-capped heartbeat

- **Status:** Proposed, Sprint 2 spike LMS-13, 2026-12-01. **Peer review done** (backend-developer, T12, `docs/adr/0004-review-backend.md`): direction agreed; one Critical pre-existing flaw found (per-request grace in the heartbeat cap) and folded into the prerequisite below. Review edits applied by tech-lead, T11, 2026-12-01.
- **Prerequisites implemented and verified (sprint-2, 2026-12-21):** the per-request +1 s grace is removed (LMS-20). The client `duration` is ignored, a heartbeat never writes `lessons`, and `duration_required` is returned (LMS-16). Evidence: `test/video-integrity.test.js` (LMS-20 AC1-4, LMS-16 AC1-7) and `test/e2e/video-integrity.e2e.cjs` (LMS-16 UI AC8-11), with tech-lead review T19 in `docs/scrum/sprints/sprint-2-review-tech.md`. Consequence: the "server cap holds" claim in (c) is now true on sprint-2. The ADR stays **Proposed** until the four stakeholder questions (Sprint 3 planning) are decided.
- **Story:** LMS-13 (spike), unblocks LMS-4

## Context
LMS-4 wants instructors to use YouTube or Vimeo links as video lessons, with progress, resume and the 90% anti-skip rule working as they do for uploaded videos. Today:
- `GET /api/lessons/:id` starts the watch clock (`lesson_progress.last_report_at = now`).
- *As found at spike time (before LMS-20 and LMS-16; now fixed, see (c)):* `POST /api/lessons/:id/progress` takes `{ position, duration, watched_delta }`. The server caps `watched_delta` at `elapsed * 2.05 + 1` seconds since the last beat (the `+ 1` is granted again on **every** request, see (c)), uses `duration = max(client, lessons.duration_sec, lesson_progress.duration)`, completes at `watched >= 0.9 * duration`, and stores `last_position` for resume (`server/server.js`, progress route).
- `public/app.js` tracks a native `<video>`: `timeupdate` deltas count only when not seeking/paused and `d < 1.5 * max(1, playbackRate)`; heartbeat every 10 s, on pause, end and page leave.
- The admin editor fills `duration_sec` by probing the URL with a `<video>` element. That cannot work for a YouTube or Vimeo page URL, so third-party lessons would be saved with `duration_sec = 0`.
- The app sends no `Content-Security-Policy` header today. The bearer token is in `localStorage` (`lms_token`).

**Sources and limits.** The sandbox proxy refused `developers.google.com`, `www.youtube.com`, `developer.vimeo.com` and `help.vimeo.com` (`curl: (56) CONNECT tunnel failed, response 403`). The following sources were reachable:
- **[V]** Vimeo Player SDK README, `@vimeo/player` 2.30.4: https://github.com/vimeo/player.js/blob/master/README.md. This is the vendor's own repository, so it counts as a primary source.
- **[Y]** DefinitelyTyped `types/youtube/index.d.ts`: https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/types/youtube/index.d.ts. It is a secondary source that cites https://developers.google.com/youtube/iframe_api_reference. Use it for the API shape only; no claim about behaviour is verified against it.
- **[P]** A throwaway prototype (`probe.mjs` in the tech-lead scratchpad, not committed). It drove the real server (`LMS_DB=<tmp> PORT=3998 node server/server.js`) as a third-party player client would.
- **[K]** Knowledge marked "unverified (source blocked)" where no reachable source exists.

## Findings (LMS-13 AC2 a-f)

**a. Events and getters, and polling.**
- **Vimeo [V]:**
  - Getters (all return Promises): `getCurrentTime()`, `getDuration()`, `getPlaybackRate()`, `getPaused()`, `getSeeking()`, `getEnded()`, `getPlayed()` (played time ranges).
  - Events: `play`, `playing`, `pause`, `ended`, `timeupdate` (payload `{seconds, duration, percent}`, "generally fires every 250ms"), `seeking`, `seeked`, `playbackratechange`.
  - `setPlaybackRate` accepts 0-2 and is limited to PRO/Business accounts. The creator can disable rate changes. `ended` does not fire when loop is on.
- **YouTube [Y]:**
  - Getters (synchronous): `getCurrentTime()`, `getDuration()`, `getPlaybackRate()`, `getAvailablePlaybackRates()`, `getPlayerState()` (states: UNSTARTED, ENDED, PLAYING, PAUSED, BUFFERING, CUED). There is also `seekTo(s, allowSeekAhead)`.
  - Events: `onReady`, `onStateChange`, `onPlaybackRateChange`, `onError`, `onAutoplayBlocked`.
  - There is **no time-update event and no seek event**, so the client must poll. We recommend `getCurrentTime()` every 500 ms. Unverified (source blocked) [K]: the getters read state that the iframe pushes by `postMessage`, so polling is cheap and needs no network.
- **Both vendors:** the polled time has the same meaning as `<video>.currentTime`, so the existing delta rule carries over unchanged.

**b. Can the heartbeat be fed without a server change?**
- **Heartbeat: yes [P].** `POST /api/lessons/:id/progress` does not depend on the player. A client that sends `{ position, duration, watched_delta }` from player getters gets exactly the current cap. Prototype results:
  - After 3 s, a forged `watched_delta: 300` with `position: 599` was credited 7.16 s, which is `3 * 2.05 + 1`.
  - Re-opening the lesson resets the clock.
- Resume works with `seekTo(last_position, true)` on YouTube [Y] or `setCurrentTime()` on Vimeo [V], once the player is ready.
- **Server changes are still needed, but they are outside the heartbeat.** The smallest set is:
  1. **Validate and canonicalise the URL on lesson create/update.** Return 400 `INVALID_VIDEO_URL` for anything outside the allowlist in (e). Store the canonical URL.
  2. **Require `duration_sec > 0`** when `video_url` is a YouTube or Vimeo URL. See (d) for why this is mandatory.
- **No schema change.** The provider and ID are derived from the canonical `video_url` by a shared pure function, `parseVideoUrl(url) -> { provider: 'file'|'youtube'|'vimeo', id, hash? } | null`.

**c. New ways around the anti-skip rule, and whether the cap holds.**

| Vector | New vs uploaded? | Server cap holds? |
|---|---|---|
| Vendor speed menu (Vimeo max 2x [V]; YouTube embed rates believed to be 0.25-2x, unverified [K]) | Same as native `<video>` | Yes. Credit is capped at about 2.05x wall clock. Faster rates, if a vendor adds them, earn less credit (fail-closed). The UI should show server `watched_seconds`, not the local count. |
| Seeking in the vendor UI | YouTube: new, because there is no seek event. Detection is by polling (a jump larger than `1.5 * max(1, rate) * pollInterval` is ignored). Vimeo: `seeking`/`seeked` exist [V]. | Yes. Even if client detection is fooled, server credit is bounded by wall-clock time [P]. |
| Ads, buffering, "Watch on YouTube" link-out | New | Yes, fail-closed: no `currentTime` progress means no credit. The learner may find it slower. |
| Forged client (devtools) | Same as today | **Yes, closed by LMS-20 and LMS-16 (sprint-2)**, verified by `test/video-integrity.test.js` (LMS-20 AC1 to AC4, LMS-16 AC1 to AC7). Completion needs at least `0.9 / 2.05`, about 44%, of the duration in real wall-clock time with heartbeats. The server cannot prove that a human watched, for any provider. |
| **Burst heartbeats** (many beats in a tight loop) | Existing bug, affects uploaded videos today | **Yes, closed by LMS-20 (sprint-2)**, verified by `test/video-integrity.test.js` LMS-20 AC1 to AC4 and the browser-level burst test in `test/e2e/video-integrity.e2e.cjs`. *Previously (before LMS-20):* No. The `+ 1` s grace in `elapsed * 2.05 + 1` is per request, so each beat earns about 1 s whatever the wall-clock time. Peer review reproduced a 600 s lesson completed in 1.27 s with 538 beats; the tech-lead review reproduced it on snapshot `50aaef7` (538 beats, 1.30 s). Fix shipped: `delta = clamp(watched_delta, 0, elapsed * 2.05)`. |
| **Forged `duration` when `duration_sec = 0`** | Existing bug. LMS-4 would make it the default case, because the admin probe cannot read YouTube or Vimeo durations. | **Yes, closed by LMS-16 (sprint-2)**: the client `duration` is ignored and nothing is written to `lessons` (`test/video-integrity.test.js` LMS-16 AC1 to AC7). *Previously:* No [P]. A learner sending `{duration: 1, watched_delta: 1}` completed the lesson at once (`{"completed":true,"duration":1}`), and the server wrote `lessons.duration_sec = 1` for everyone. |
| **Forged huge `duration` when `duration_sec = 0`** | Existing bug (same write-back) | **Yes, closed by LMS-16 (sprint-2)**: the write-back and the `max(...)` are gone, and a forged duration changes nothing (`test/video-integrity.test.js`). *Previously:* No (peer review). `{duration: 1e9}` writes `lessons.duration_sec = 1000000000`, so nobody can ever complete the lesson. A learner can also inflate their own `lesson_progress.duration` through the `max(...)`. |

Conclusion: now that the prerequisite is implemented (LMS-20 and LMS-16; no per-request grace, staff duration only, no write-back), YouTube and Vimeo add **no new server-side bypass**. Every new vector is client-side and bounded by the existing cap.

**d. Which duration to trust.**

| Option | Risk |
|---|---|
| Player value only (`getDuration()`, sent by the learner's client) | Forgeable. See the prototype result in (c). **Rejected.** |
| Instructor-entered `duration_sec` only | Too short makes completion easy. Too long makes it impossible in one viewing. Watch time still adds up across replays, because `watched` accumulates up to `duration`, so the learner is not stuck forever. |
| **Staff value, player-assisted (chosen)** | Duration is fixed by staff: the admin editor pre-fills it from the vendor player's `getDuration()` at save time (the same idea as `probeDuration`) and the instructor can correct it. The server requires `duration_sec > 0` and uses **`duration_sec` only; the client `duration` is ignored** (still accepted in the body for compatibility). `lesson_progress.duration` stores the staff value. A video lesson with `duration_sec = 0` accepts heartbeats but cannot complete (response `duration_required: true`). Remaining risk: a wrong staff value. |

**e. Network, CSP, privacy and URL forms.**
- **Origins needed:**
  - YouTube: script `https://www.youtube.com` (`/iframe_api`, which then loads further player scripts from the same host) and frame `https://www.youtube-nocookie.com`. Unverified (source blocked) [K] whether `https://www.youtube.com/s/...` is the only script path.
  - Vimeo: script `https://player.vimeo.com/api/player.js` [V], frame `https://player.vimeo.com` [V].
  - Thumbnails and posters come from vendor image CDNs. That is unknown and not needed if we use no custom poster.
  - No CSP exists today, so nothing breaks. If a CSP is added later, it needs these `script-src` and `frame-src` entries.
- **Privacy:**
  - YouTube privacy-enhanced mode (`youtube-nocookie.com`): unverified (source blocked) [K]. It reduces cookies until playback; it does not remove all Google tracking.
  - Vimeo `dnt=1` embed option: unverified (source blocked) [K]. The README defers embed options to `developer.vimeo.com/player/sdk/embed`, which was blocked.
  - Use both. Do not autoplay: the learner presses play. Handle YouTube `onAutoplayBlocked` [Y] as a no-op.
  - Do not set `Referrer-Policy: no-referrer`. Unverified [K]: YouTube embeds may refuse to play without a referrer.
- **Security trade-off:** loading the vendor API script runs Google or Vimeo JavaScript in the app's origin, where it can read `localStorage.lms_token`.
  - Mitigation: load the script lazily, only on a third-party lesson page.
  - Alternative: a sandboxed relay iframe with an opaque origin that hosts the player and sends time to the parent by `postMessage`. It is not prototyped, and YouTube's behaviour inside an opaque origin is unknown, so it is not chosen. See the stakeholder question below.
- **ToS:** YouTube API Services Terms / Developer Policies and Vimeo terms on measuring playback: **unknown** (source blocked). The design keeps the vendor controls and branding visible, does not overlay or resize the player below vendor minimums, and only reads public getters. Legal or stakeholder confirmation is required before release.
- **URL allowlist:** `https:` only; no credentials or port; host matched exactly. The iframe `src` is always built from the parsed `{provider, id, hash}`, never from the raw URL.

| Accept (canonical form stored) | Reject (400 `INVALID_VIDEO_URL`) |
|---|---|
| `youtube.com/watch?v=ID`, `www.` / `m.` variants, `youtu.be/ID`, `youtube.com/embed/ID`, `youtube-nocookie.com/embed/ID` (ID `^[A-Za-z0-9_-]{11}$`; `t=`, `si=` and other params dropped) → `https://www.youtube.com/watch?v=ID` | `http:`; playlists (`/playlist`, a `list=` with no `v=`); channels and `@handles`; `/live/`; `/shorts/` (cut, see below); any other host |
| `vimeo.com/NUM`, `vimeo.com/NUM/HASH` (unlisted), `player.vimeo.com/video/NUM?h=HASH` → `https://vimeo.com/NUM[/HASH]` | Vimeo showcases, albums, channels, groups, `/event/` (live) |

- Existing uploaded and `.mp4`/`.webm` URLs keep working. A `javascript:` URL is accepted as `video_url` today [P]. It is not executable in `<video src>`, but the new validator should reject non-`https:`, non-`/uploads/` schemes for every video lesson.

**f. Offline e2e.** This is a design based on the existing `routeExternal()` in `test/e2e/helpers.cjs`, which already aborts every non-local request. It was not prototyped within the timebox.
- Route `https://www.youtube.com/iframe_api` and `https://player.vimeo.com/api/player.js` to stub scripts under `test/e2e/fixtures/`. The stubs define `YT.Player` / `Vimeo.Player` with the getters and events listed in (a), backed by a fake clock that the test drives (`window.__fakePlayer.play() / seek(t) / setRate(r)`). The YouTube stub then calls `window.onYouTubeIframeAPIReady`.
- Route the iframe hosts (`youtube-nocookie.com/embed/*`, `player.vimeo.com/video/*`) to a blank HTML page.
- Test cases:
  - 1x playback on a lesson with a short `duration_sec` completes;
  - seeking to the end does not complete;
  - rate 4 is capped;
  - resume calls `seekTo`/`setCurrentTime` with `last_position`;
  - an invalid URL is rejected in the editor.
- The server URL parser gets `node:test` unit tests.
- **Residual risk:** the stubs can drift from the real vendor API. Mitigation: an optional manual smoke test against the real vendors before release, outside CI.

## Decision
**Recommendation: Go with reduced scope.**
- Third-party lessons reuse the unchanged heartbeat endpoint.
- The client gets a provider adapter (`{ ready, getTime, getRate, isPlaying, getDuration, seek }`) for `<video>`, YouTube and Vimeo, feeding the existing tracking loop.
- The server adds URL canonicalisation/validation and requires `duration_sec > 0`.
- There is no schema change and no new runtime dependency: vendor scripts load at runtime from the vendor, not from npm.

**Cut (Won't in LMS-4):** playlists, live streams, Shorts, start-time (`t=`) parameters, hiding or locking vendor controls, client-side speed limits, vendor captions/chapters integration, other hosts.

**Revised LMS-4 estimate: 8 points. Split it:**
- **LMS-4a, YouTube, 5 points:** adapter refactor, server URL parser for both providers, duration rule, YouTube adapter, editor duration pre-fill, e2e stub.
- **LMS-4b, Vimeo, 3 points:** Vimeo adapter, stub, e2e.

**Prerequisite (implemented in Sprint 2 as LMS-20 and LMS-16; it affected uploaded videos before the fix [P]):**
1. Remove the per-request `+ 1` s grace from the heartbeat cap: `delta = clamp(watched_delta, 0, elapsed * 2.05)`.
2. Ignore the client `duration`; use `lessons.duration_sec` only, and store it in `lesson_progress.duration`.
3. Drop the write-back to `lessons.duration_sec`.
4. Video lessons with `duration_sec = 0` cannot complete (`duration_required: true`); create/update reject a video without `duration_sec` in `1..86400`.
Details and tests: `docs/adr/0004-review-backend.md`. Shipped on sprint-2; this gate is met. See `docs/adr/0005-fail-closed-video-completion.md`.

**Conditions on the YouTube part.** The YouTube API facts come from a secondary source and the ToS is unknown. If, before Sprint 3 planning, nobody can confirm the official IFrame API reference and Developer Policies on an unblocked network, ship LMS-4b (Vimeo, fully sourced) first and hold LMS-4a. That gives the "No-go until a follow-up spike" outcome for YouTube only. The follow-up spike would answer: ToS and Developer Policies on measuring playback; available embed playback rates; the referrer requirement; and nocookie behaviour.

## Consequences
- **Positive:**
  - Same server-side anti-skip guarantee for every provider now that the prerequisite has shipped (credit at most about 2.05x wall clock; 90% of a staff-controlled duration).
  - No migration.
  - The adapter makes later providers cheap.
- **Negative:**
  - Third-party JavaScript runs in the app origin and can read the bearer token.
  - Viewing data goes to Google or Vimeo.
  - Lessons can break outside our control: video removed, region-blocked or made private, or ads shown. The learner then cannot complete, and staff must fix the lesson.
  - Completion fairness depends on staff entering the right duration.
  - E2E covers our code against stubs, not against the vendors.
- **Open questions for the stakeholder** (the PO raises these, LMS-13 AC5):
  1. Is it acceptable that Google or Vimeo scripts run in the app origin, with token exposure and learner viewing data going to those vendors? Is a consent or privacy notice needed?
  2. Who confirms YouTube and Vimeo terms compliance (legal or stakeholder), and is Vimeo-first acceptable if YouTube cannot be confirmed in time?
  3. Do you accept a staff-entered duration as the source of truth for third-party lessons, with the fairness risk if it is wrong?
  4. Do you accept that vendor-side failures (removed video, ads, region blocks) can stop a learner from completing until staff fix the lesson?
- **Timebox:** the spike stayed within the 2 points. Answers a, b, c and d are sourced or prototyped. Parts of e (privacy parameters, ToS) are unverified or unknown because the vendor docs were blocked. f is a design that was not prototyped.
