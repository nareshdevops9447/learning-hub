# Request to the data-protection owner: YouTube embeds in the LMS

**DRAFT — to be sent by the stakeholder; not sent by the team.**

Prepared 2026-12-22 from the stakeholder's own wording. The team has not contacted anyone. Nothing here is legal advice.

---

Hi,

We are developing an LMS and are considering integrating publicly available YouTube videos into our courses.

Before proceeding, we would like your guidance on the following areas:

1. GDPR implications of embedding YouTube videos, particularly IP addresses, device information, cookies and third-party tracking.
2. Whether explicit consent is required before loading the YouTube embedded player.
3. Appropriate privacy notices and consent wording for learners.
4. Copyright and permissions relating to publicly available YouTube videos used in our learning courses.
5. YouTube policies concerning video viewing, learner progress tracking and certificates linked to course completion.
6. Any additional data-processing or contractual requirements.

Our proposed implementation will use YouTube's official embedded player, with no third-party requests until the learner actively chooses to load the video.

The LMS will retain control of learner accounts, progress tracking, assessments and certificates. We are not planning to download or rehost YouTube content.

We have deliberately deferred implementation until the relevant privacy, legal and security requirements have been reviewed.

Could you please advise whether this approach is acceptable and identify any additional requirements?

Thanks,
[Name]

---

## Attachments to send

1. `docs/adr/0006-video-provider-architecture.md` (proposed design, decisions D1 to D7, groundwork plan). Start with its section 0, the one-page summary.
2. `docs/compliance/video-embedding-risk-register.md` (26 risks, which ones need your review, what is verified and what is not).
3. The gate checklist: section 5 of the risk register (gates G1 to G10, all currently not signed off).
4. Optional, for the security background: `docs/adr/0008-token-isolation-and-cookie-auth.md` and `docs/adr/0009-security-headers.md`.

## Facts to confirm before sending

The statement "no third-party requests until the learner actively chooses to load the video" must be true **for the deployment you are asking about**. Please confirm these points first.

1. **Google-hosted demo seed videos (verified in the repository history, fix pending).** Until 2026-12-22 the seeded demo courses loaded four lesson videos from `https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/` (`server/db.js:236`, lessons around `:245` to `:269`), so a learner's browser contacted a Google-hosted address when opening those lessons, **without any consent step**. The working tree now seeds self-hosted clips from `public/demo/` (LMS-42), but at the time of writing that change is **not committed**, and **databases created earlier keep the old addresses** until migrated (ADR-0009 section 4, story H-3). Before you send the sentence "no third-party requests until the learner actively chooses", confirm: (a) the fix is merged and deployed, (b) the deployment under review was seeded after it or has been migrated, and (c) a check of the lesson rows shows no `googleapis.com` address. If not, reword the request to disclose this.
2. **Other third-party addresses.** Staff can paste any video or thumbnail address into a course today, and learners' browsers will contact it. Confirm whether that is acceptable for the deployment, or whether staff are restricted to uploads (the team proposes restricting this, ADR-0009 decision D8, pending your decision).
3. **Which environments are in scope** (production only, or staging and demo too), and which jurisdictions the learners are in.
4. **Who the learners are** (employees, contractors, public), because that affects whether consent can be freely given (risk R25).
5. **Official Google and YouTube documents have not been read by the team** (the team's network could not reach them). Every statement about YouTube's behaviour and terms in the attachments is marked "unverified". Please say whether you or legal will check them, or whether you want the team to supply the text first (risk register section 6).
6. **Nothing has been built for YouTube.** The statement "we have deliberately deferred implementation" is accurate: no YouTube code, no API key, no Google request exists in the repository. Please check this is still true on the day you send the request.
7. **Who signs.** Confirm that you are the person who signs gate G2 (and whether legal signs G3) in the risk register.
