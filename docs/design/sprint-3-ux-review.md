# Sprint 3 UX review

Owner: ux-designer · Branch `sprint-3` · One section per UI task, added as each task lands (retro item 9).

---

## T6 · LMS-17, LMS-18, LMS-25, LMS-19: Add/Edit user, register and reset page (frontend T5 + T5b)

Task: T6 · Date: 2026-12-22 · Spec: `LMS-17-18-25-user-forms.md` · Code: commit `8590468` plus the uncommitted `public/app.js` in the working tree

### Summary

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 0 | 0 | 0 |
| Minor | 5 | 0 (all 5 fixed by frontend after the review) | 0 |
| Accepted deviation | 1 | n/a | n/a |

**There are no open Blockers or Majors.** The forms match the spec at 1280px and 375px in light and dark mode. Every field has a programmatic label. The inline errors set `aria-invalid` and `aria-describedby` (error first) and move focus. The warning joins the field description only while it is shown. Success and failure messages go through the `#toasts` live region. No CSS fix was needed: the frontend had already extended the invalid border and the 2px focus-ring offset to `select[aria-invalid="true"]` (`public/styles.css` lines 136 and 182), as the spec asked.

### How this was tested
- Temp-DB server on port 3987 with the cleanup trap from `docs/qa/temp-servers.md`. Playwright (Chromium) used the e2e helpers, with fresh users created through the API and one user locked by 5 failed logins.
- Server 400s are real responses: `page.route` rewrote the request body (`password: "123"`, `role: "root"`) and the real server answered.
- Screenshots: `/tmp/claude-0/-home-user-learning-hub/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/t6/shots/`, named `<screen>-<state>-<width>-<scheme>.png`.

### Spec conformance (all four of 1280/375 × light/dark)

| Check | Result |
|---|---|
| Add: hint **At least 6 characters.**, `aria-describedby="ufPwHint"` | ✓ |
| Add: `12345`, six spaces, tabs + spaces → **Use at least 6 characters.** inline, no request sent, `aria-describedby="ufPwErr ufPwHint"`, focus on the field, cleared on input | ✓ (0 requests) |
| Add: invalid email + short password → email error only (LMS-25 order) | ✓ |
| Add: server 400 `Password must be at least 6 characters` → inline under Password | ✓ |
| Role select with readable labels (Learner, Manager, Instructor, Admin; values unchanged) | ✓ |
| Server 400 `Role must be learner, instructor, manager or admin` → inline under Role, `aria-invalid`, red border, focus, form open, values kept | ✓ |
| Role error clears on `change` | ✓ |
| Edit: label **New password (optional)**, hint **At least 6 characters. Leave empty to keep the current password.** | ✓ |
| Edit, another user: warning appears on typing, joins `aria-describedby` (`ufPwHint ufPwWarn`), leaves it when the field is emptied, button **Save and sign out Tara** → **Saving…** (disabled) → **Save** | ✓ |
| Edit, short password: `ufPwErr ufPwHint ufPwWarn` (error first), warning stays visible | ✓ |
| Edit, yourself: **Saving signs you out on your other devices. You stay signed in here.**, button stays **Save** | ✓ |
| Toasts: **Password changed. Tara Target is signed out everywhere, and any reset link you sent them no longer works.** Locked user adds **Lou Locked is unlocked.** No password: **Saved** | ✓ (see m5 for copy) |
| Register: whitespace-only → **Use at least 6 characters.** inline under Password, no request, focus | ✓ |
| Register: invalid email + whitespace password → email error only | ✓ |
| Reset page: whitespace-only → inline `pwErr`, focus | ✓ |
| Tab order (Add): Name → Email → Password → Role → Manager → Department → Job title → Save → Cancel. The warning is not focusable (correct) | ✓ |
| 375px: no sideways scroll on People (table scrolls inside `.table-wrap`), register or reset | ✓ |

### Contrast (WCAG 1.4.3, measured)

| Text | Light | Dark |
|---|---|---|
| Password hint (`--muted` on `--surface`) | 5.34:1 | 6.72:1 |
| Errors: password, role, register, reset (`--bad`) | 6.47:1 | 6.29:1 |
| Password-change warning (`--text` on `--warn-soft`) | 15.10:1 | 12.04:1 |
| Toast | 15.37:1 | 15.55:1 |

All pass. Every error, hint and warning is text, so information is never given by colour alone (1.4.1).

### Accepted deviation

**D1 · ACCEPTED (orchestrator decision) · Register blocks only whitespace-only passwords inline.** A short password that isn't blank (for example `123`) is sent to the server. It comes back as the form-level alert **Name, email and a password of 6+ characters are required** (`#err`, `role="alert"`, so it is announced), with no inline error on the field. The reason is that the baseline e2e test `validation.e2e.cjs` lines 271–275 (LMS-10 AC6) relies on that path, and baseline tests are not edited to make a new story pass. The server enforces the full rule. This is not a defect. Sprint 4+ candidate: move the short-password check inline once the baseline test is updated with the PO's agreement.

### Minor (all `public/app.js`, frontend)

#### m1 · Fixed (frontend) · On Add, client checks run before "required", contrary to the agreed order
With Name empty and Password `123`, the form shows **Use at least 6 characters.** The server, following LMS-25 AC4, would answer **Name, email and password are required** first. Spec §5 says client checks follow the same order. The admin fixes the password and then gets a second, different error.
**Fix:** run the client password check only when Name and Email are filled. Otherwise send the request so the server returns "required", or show it client-side first.

#### m2 · Fixed (frontend) · Focus drops to `<body>` after Cancel and after a successful Save
Both actions remove the form, so keyboard and screen reader users lose their place (WCAG 2.4.3 best practice).
**Fix:** after Cancel, return focus to the button that opened the form (**Add user** or that row's **Edit**). After Save, `router()` re-renders, so focus the `h1` (`tabindex="-1"`, the pattern used elsewhere) or the same row's **Edit** button. The toast still announces the result.

#### m3 · Fixed (frontend) · Long toasts vanish after 3.2 seconds
The password-change toast is 21 words (two lines at 1280px, four lines at 375px, `edit-toast-375-light.png`), and it is removed after 3.2 s with no way to keep it. Screen readers get it from the live region, but sighted users who read slowly may miss what happened to the user's sessions. This is close to WCAG 2.2.1.
**Fix:** in `toast()`, scale the timeout with length, for example `Math.max(3200, msg.length * 60)` (about 7 s for this message). Hover and focus pausing can wait.

#### m4 · Fixed (frontend) · The People table still shows raw role values
The table shows `admin` and `learner`, but the form now shows **Admin** and **Learner**.
**Fix:** use `ROLE_LABELS` in the Role column (and on the person page) so one role reads the same everywhere.

#### m5 · Fixed (frontend) · The locked-user toast repeats the full name
The toast reads "Password changed. Lou Locked is unlocked. Lou Locked is signed out everywhere, and any reset link you sent them no longer works." It follows my spec literally, but it reads badly.
**New copy:** **Password changed. {Name} is unlocked and signed out everywhere, and any reset link you sent them no longer works.** The unlocked-free version is unchanged. I will update `LMS-17-18-25-user-forms.md` §4 to match when the frontend changes it.

### Noted, not a finding
- When the password error shows on Add, the hint "At least 6 characters." stays under "Use at least 6 characters." This is near-duplicate text. On Edit, the hint also says "Leave empty to keep the current password.", which is still useful, so both are kept. This is unlike LMS-16 m7, where the hint added nothing.

---

## T9 · LMS-22: "No length set" badge in the course builder (frontend T8)

Task: T9 · Date: 2026-12-22 · Spec: `LMS-22-no-length-badge.md` · Code: commit `6b9428b` plus the uncommitted `public/app.js` in the working tree

### Summary

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 1 | 0 (M1 fixed by frontend after the review) | 0 |
| Minor | 2 | 0 (both fixed by frontend after the review) | 0 |

**The LMS-22 build itself matches the spec at 1280px and 375px in light and dark mode.** That covers the badge, the summary alert, **Set length**, focus going into Duration, focus coming back on Cancel, h:mm:ss lengths, wrapping and no full page reload. The one Major is older than this sprint: the builder route has no staff check in the browser, so a learner who types `#/admin/course/:id` sees the builder, badges included. LMS-22 AC3 ("A learner never sees it in the builder") therefore holds only for learners who use the menus. The server blocks every write and leaks nothing, so this is a UX and acceptance issue, not a security one. No CSS fix was needed: `.item-text { flex:1; min-width:0; overflow-wrap:anywhere }` already makes long titles wrap.

### How this was tested
- Temp-DB server on port 3983 with the cleanup trap. Lessons: 270 s, 3870 s, a text lesson, and two video lessons set to `duration_sec = 0` directly in the temp DB, with one long title. The DB was reset before each of the four width/theme runs.
- Playwright (Chromium) used the e2e helpers. "No reload" was checked with a `window` marker that stayed set after each save.
- Screenshots: `/tmp/claude-0/-home-user-learning-hub/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/t9/shots/`.

### Spec conformance (all four of 1280/375 × light/dark)

| Check | Result |
|---|---|
| Summary `#noLengthSummary`, plural and singular copy, gone at 0, not a live region | ✓ "**2 video lessons have no length.** Learners can't complete them until you set one." → "**1 video lesson has no length.** … complete it …" → removed |
| Badge **No length set** only on video lessons with 0 s. Never on text lessons or timed videos | ✓ (2 badges, then 1, then 0) |
| Meta `Video · 4:30` and `Video · 1:04:30` (h:mm:ss, fixes Sprint 2 m10) | ✓ |
| **Set length** replaces **Edit**, `aria-label="Set length for {title}"`. Edit buttons are named `Edit {title}` | ✓ |
| Set length (mouse or Enter) → focus in `#lfDuration` | ✓ |
| Cancel (mouse or keyboard) → focus back on that row's **Set length** | ✓ |
| Tab order in a row: **Set length** → ✕ | ✓ |
| Save → `Lesson saved` toast, badge gone, row shows `Video · 2:05`, count updates, no full reload (AC2) | ✓ |
| Lesson form fields now labelled (Sprint 2 M2): `lfTitle`, `lfType`, `lfVideoUrl`, `lfAttachUrl`, `lfContent`, `aria-label` on both file inputs | ✓, so **Sprint 2 M2 is fixed** |
| Learner course page: no badge, no summary, no Set length | ✓ |
| 375px: no sideways scroll, no row overflows (`scrollWidth − clientWidth = 0` on every row), the long title wraps and the badge sits under the meta | ✓ (`builder-375-*.png`) |

### Contrast (WCAG 1.4.3, measured independently from rendered colours)

| Text | Light | Dark |
|---|---|---|
| `.badge.warn` "No length set" (12px, weight 600) | **4.61:1** | **8.76:1** |
| Summary alert (`--text` on `--warn-soft`, 15px) | 15.10:1 | 12.04:1 |

These match the frontend's figures. The badge passes AA for small text, but only just in light mode (4.61 against 4.5): **`--warn` and `--warn-soft` must not be lightened.** The badge is a word, so colour is never the only signal.

### Major

#### M1 · FIXED (frontend, verified in browser T21 + T25: learner typing `#/admin/paths` is sent to the dashboard with a toast) · Staff-only builder pages render for learners on a direct URL
Signed in as `learner@lms.local`, opening `#/admin/course/{id}` (a course they're enrolled in) shows the full builder: the summary alert, both **No length set** badges, **Set length**, **+ Add module**, Delete and Course settings (`learner-course-*.png`). No redirect and no message. The `on()` route table has no role option, and `/admin/course/:id` doesn't check `isStaff()`. This applies to every `#/admin/*` route.
- **Not a security hole:** the server refuses every write (learner `PUT /api/lessons/:id` → 403). `GET /api/quizzes/:id` sends a learner no `correct` field. The learner sees only lesson titles they can already see, and every write they try is refused with a 403. I did not check the message each button shows: some builder handlers have no `catch`, so a few may fail silently.
- **Why Major:** it contradicts LMS-22 AC3 ("A learner never sees it in the builder") for anyone who follows a shared or bookmarked staff link, and the result is a page full of controls that don't work.
- **Fix (frontend, small):** add a `staff: true` option to `on()` for `/admin/courses`, `/admin/course/:id`, `/admin/quiz/:id` (and the coming `/admin/paths` routes). In `router()`, a non-staff user is sent to `#/dashboard` with the toast **You don't have access to that page.** QA can cover this in the LMS-22 e2e test (learner → `#/admin/course/:id` → dashboard, no badge). The PO decides whether LMS-22 is accepted with M1 open or whether the guard goes into LMS-22.

### Minor

#### m1 · Fixed (frontend) · Focus drops to `<body>` after **Save lesson**
`router()` re-renders the builder, so keyboard users lose their place right after fixing a lesson. This is the same pattern as T6 m2.
**Fix:** after the re-render, focus the saved lesson's row button (`[data-editl="{id}"]`, which is now **Edit**). Because the button has an accessible name, "Edit Legacy two" also confirms which row was fixed.

#### m2 · Fixed (frontend) · The delete buttons are named only "✕"
Every lesson and quiz row has `<button class="btn sm danger">✕</button>`, which screen readers read as "multiplication x" or "times", with no object. Spec §6 puts this button straight after **Set length** in the focus order. The module title field in `.module-head` has no label either.
**Fix:** `aria-label="Delete {lesson title}"` / `aria-label="Delete {quiz title}"`. For the module field: `aria-label="Module {n} title"`.

### Noted, not a finding
- In this run, reading the length from the video failed ("Couldn't read the length from this video. Enter it yourself."). The e2e helpers' network stubbing has changed in this branch, and the seed host video wasn't served. The failure message, the empty field and the kept focus all behave as LMS-16 specifies. The successful read was verified in Sprint 2 T21.

---

## T15 · LMS-6: Questions per attempt and randomised quizzes (frontend T14)

Task: T15 · Date: 2026-12-22 · Spec: `LMS-6-question-bank.md` · Code: commit `6b9428b` plus the uncommitted `public/app.js` in the working tree

### Summary

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 2 | 0 (M2, M3 fixed by frontend after the review) | 0 |
| Minor | 1 | 0 (m1 fixed by frontend after the review) | 0 |
| Accepted deviation | 2 | n/a | n/a |

**Everything LMS-6 built matches the spec at 1280px and 375px in light and dark mode.** That covers the editor field and its hint states, the errors, the busy Save, the learner intro, resume with the started time and time left, the taking screen and the review of only the drawn set. Both Majors are older than this sprint, but they sit on screens this story changes:
- **M2:** the **Add question** form, which builds the pool, has no programmatic labels.
- **M3:** the review screen marks the correct answer by colour alone.

Each fix is small. No CSS change was needed.

### How this was tested
- Temp-DB server on port 3980 with the cleanup trap. For each width/theme run: a new course and a quiz with **6 questions**, pass mark 50%, a **10-minute time limit**, Shuffle off, and Questions per attempt set to **4** through the UI. The learner is enrolled.
- Learner flow: start, answer one, leave the page, come back, **Resume**, answer two in total, submit with two unanswered.
- The server 400 is real: `page.route` rewrote `draw_count` to 99 and the real server answered.
- Screenshots: `/tmp/claude-0/-home-user-learning-hub/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/t15/shots/`.

### Spec conformance (all four of 1280/375 × light/dark)

| Check | Result |
|---|---|
| Settings card: every field labelled (`qsTitle`, `qsPass`, `qsAttempts`, `qsTime`, `qsDraw`, `qsDesc`; Shuffle wrapped in its label) | ✓ |
| `getByLabel('Questions per attempt')`, `aria-describedby="qsDrawHint"` | ✓ |
| Hint `0` / empty | ✓ "**All 6 questions, every attempt.** Each attempt draws this many questions at random. Leave 0 to ask all 6." |
| Hint `4` | ✓ "**4 of 6 questions per attempt, drawn at random.**" + the AC8 sentence |
| Hint `2` (fewer than 3) | ✓ adds "With so few questions, scores vary a lot between attempts." |
| Hint `6` (= pool) | ✓ "**All 6 questions, in a new order each attempt if Shuffle is on.** Leave 0 to ask all 6." |
| Hint `9` (above pool; non-error, pool shrank) | ✓ "**Set to 9, but the pool has only 6. Each attempt asks all 6.**" |
| Client errors `2.5`, `-1` → **Enter a whole number, or 0 for all questions.**; `9` → **This quiz has only 6 questions. Enter 6 or fewer, or 0 for all.** | ✓ `aria-invalid`, `qsDrawErr qsDrawHint` (error first), focus on the field, cleared on input |
| Server 400 inline, value kept | ✓ "Questions per attempt must be between 1 and 6 (or 0 for all)" |
| **Save settings** → **Saving…** (disabled) → `Saved` toast; heading becomes **Questions in the pool (6)** | ✓ |
| Learner intro | ✓ stat **4 / Questions per attempt**, "You'll answer 4 questions picked at random from 6. Each attempt picks a new set." |
| Resume | ✓ **Resume assessment** + "You started this attempt on Dec 22, 2026, 2:38 PM. Resume to carry on with the same questions. Time left: 9:59." Same 4 questions after resume, timer continues from the original deadline |
| Focus after Start and after Resume | ✓ the quiz `h1` (`tabindex="-1"`) |
| Taking | ✓ one `<fieldset>` per question, legend "Question i of 4", `#quizProgress` "1 of 4 answered" updates on change (not a live region) |
| Unanswered confirm | ✓ "2 of 4 questions are unanswered. Submit anyway?" |
| Result and review | ✓ "You scored 50% (2/4 points)", "Review: the 4 questions in this attempt", exactly 4 cards (the drawn ones), emoji `aria-hidden` + sr-only **Correct.** / **Incorrect.** |
| 375px: no sideways scroll on the editor, intro, taking or review screens | ✓ |

### Contrast (WCAG 1.4.3, measured)

| Text | Light | Dark |
|---|---|---|
| Draw hint, legend (`--muted` on `--surface`, 13.6px) | 5.34:1 | 6.72:1 |
| Draw error (`--bad`) | 6.47:1 | 6.29:1 |
| Intro line, resume line, `#quizProgress` (`--muted` on `--bg`) | 4.99:1 | 7.29:1 |

All pass AA.

### Accepted deviations (frontend's choices, accepted here)

**D2 · ACCEPTED · `#qsDraw` uses `step="any"` with no `min` or `max`.** With `min`, `max` or `step="1"`, Chromium blocks the submit with its own tooltip ("Value must be greater than or equal to 0"). That tooltip is not the inline error, isn't linked by `aria-describedby`, and differs between browsers. Without them, `2.5`, `-1` and `9` all reach the spec's inline errors (verified). The spin buttons still step by 1, and `inputmode="numeric"` still gives a number keypad.

**D3 · ACCEPTED · Visible `<legend>` "Question i of k" instead of an sr-only legend plus a duplicate visible span.** It is better than my spec: one element, read once, with the same visible text. See m1 for a follow-up on the group's name.

### Major

#### M2 · FIXED (frontend T24, verified in browser T25) · The **Add question** form has no programmatic labels (WCAG 1.3.1, 4.1.2)
On the same editor page, the form that builds the pool has `<label>Question</label><input name="text">` with no `for`/`id`, and the same for **Type**, **Points** and **Explanation**. The four option inputs have only placeholders ("Option 1"). The radios and checkboxes that mark the correct answer have **no name at all**, so a screen reader user cannot tell which option they're marking as correct. This is the same defect class as Sprint 2 M2 (the lesson form, now fixed). LMS-6 makes the pool the centre of the feature, so this form is now on the main path for instructors.
**Fix:**
- Add `for`/`id` pairs: `nqText`, `nqType`, `nqPoints`, `nqExpl`.
- Each option: `<input aria-label="Option {i}">`.
- Each correct-marker: `aria-label="Option {i} is correct"`.
- Wrap the options in `<fieldset><legend>Options (tick the correct one)</legend>`. The True/False radios already sit inside their labels.

#### M3 · FIXED (frontend T24, verified in browser T25) · In the review, the correct answer is shown by colour alone (WCAG 1.4.1)
After a pass, the correct option of a question the learner got wrong or skipped is marked only by the green `.option.correct` border and background ("○ Right", `review-375-dark.png`, questions 3 and 4). A wrong choice is "●" plus red. The ● / ○ symbols show what was chosen, but nothing in text says which option is correct. The sr-only **Correct./Incorrect.** added in this story covers the question, not the option. LMS-6 AC9 puts this screen in scope.
**Fix:** inside each option, add a visible word badge after the text: `<span class="badge ok">Correct answer</span>` on correct options (only when `r.passed`, as today), and `<span class="badge">Your answer</span>` on chosen options. Badge contrast is already AA (ok 4.85:1 light).

### Minor

#### m1 · FIXED (frontend T24, verified in browser T25) · The question group's name doesn't include the question
With the visible legend (D3), each `<fieldset>` is named "Question 1 of 4". The question text is in an `<h3>` inside the fieldset but outside the legend. Screen reader users who Tab between options hear "Question 1 of 4, group, Right, radio button 1 of 2" and never the question itself, unless they browse.
**Fix:** move the question text into the legend and keep the look. Use `<legend><span class="muted small">Question 1 of 4</span><span class="q-text">{text} <span class="muted small">(1 pt)</span></span></legend>`, styled as today's `h3` (`display:block; font-weight:600`). Drop the separate `h3`, or keep it `aria-hidden`.

### Not checked here (QA)
- Randomness of the draw: in each run the drawn set differed, for example q12–q15, then q17/q19/q20/q21. The 20-attempt rule (AC5) is a server test.
- A time limit expiring while the learner is away: the code submits on resume with the existing "Time is up" toast. I did not wait the 10 minutes.

---

## T21 · LMS-5a: Learning paths: builder, assign, My paths, path page (frontend T20)

Task: T21 · Date: 2026-12-22 · Spec: `LMS-5-learning-paths.md` (with the PO's 404 copy and the ADR-0007 error strings) · Code: commit `67fe874` (app.js committed)

### Summary

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 0 | 0 | 0 |
| Minor | 4 | 1 (m1; m2–m4 fixed by frontend after the review) | 0 |
| Accepted | 1 | n/a | n/a |

**There are no open Blockers or Majors.** The builder can be operated fully from the keyboard: Move up, Move down and Remove buttons with names, focus that follows the moved item, and `#pfLive` announcements. Inline errors follow the house pattern, and draft courses are handled. The assign form, My paths with the Team paths tab, the path page, the certificate banner, the 404 copy and the role gate all match the spec at 1280px and 375px in light and dark mode. One small 375px layout issue was fixed in CSS (m1).

### How this was tested
- Temp-DB server on port 3977 with the cleanup trap.
- Data: "New hire onboarding" with Workplace Safety Essentials, Effective Communication and a third course that was then unpublished (draft). It was assigned through the API to Leo and Lina (Maya's direct reports), due 2030-01-31. Leo completed one lesson. A one-course "Tiny path" was completed by Leo, so a path certificate exists. An "Unassigned path" covers the 404 check.
- Each of the four width/theme runs also created a new path through the UI.
- The server 400 is real: `page.route` rewrote `course_ids` to `[1, 1]` and the real server answered.
- Screenshots: `/tmp/claude-0/-home-user-learning-hub/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/t21p/shots/`. Files ending in `-after` were taken after the CSS fix.

### Spec conformance (all four of 1280/375 × light/dark)

| Area | Check | Result |
|---|---|---|
| Builder | Labels: `pfTitle`, `pfDesc`, `pfAdd` (`for`/`id`); courses in a `fieldset`/`legend` "Courses in this path" | ✓ |
| | Blank title → **Enter a title for the path.** (`aria-invalid`, `aria-describedby`, focus) | ✓ |
| | No courses → **Add at least one course.** on `#pfAdd` (`aria-invalid`, `pfCoursesErr`, focus); cleared when a course is added | ✓ |
| | Server 400 about courses → inline under the list, focus on `#pfAdd` ("A course can appear only once in a path") | ✓ |
| | Add select offers only published courses that aren't in the path, alphabetical. After **Add**, focus stays on the select and `#pfLive` says "Effective Communication added at position 1 of 1." | ✓ |
| | **Move down** → "Effective Communication moved to position 2 of 2.", focus moves to **Move … up** because Down is now disabled at the bottom (the spec rule) | ✓ |
| | **Remove** → "Tiny course removed from the path.", focus goes to the next item's **Remove** | ✓ |
| | Button names "Move {title} up/down", "Remove {title} from this path". First ↑ and last ↓ are `disabled` | ✓ |
| | Touch targets: 40×40px at 375px (31×30 at 1280px with a mouse) | ✓ |
| | Draft course already in a path: **Draft: hidden from learners** badge, can't be re-added | ✓ |
| | **Create path** → toast **Path created**, opens "Edit path: …"; **Save path**, **Saving…**; **Delete path** with the spec's confirm copy | ✓ (Delete reviewed in code; same `confirm()` pattern as the course builder) |
| Staff list | Cards "{n} courses · {n} learners assigned", **New path** | ✓ |
| My paths (learner) | Cards: "7% · 0 of 2 courses complete"; the completed path shows a **Completed** badge | ✓ (see m3) |
| Team paths (manager) | Tabs **My paths** / **Team paths** with `aria-current="page"`; "0 of 2 team members complete", "1 of 1 team member complete" | ✓ |
| Path page (learner) | Progress card "Path progress: 7%", "0 of 2 courses complete · Due Jan 31, 2030"; draft course hidden; badges **In progress** / **Not started** (words, not colour alone); position number `aria-hidden`; no assign form | ✓ |
| | Certificate banner "You completed this path. View your certificate" (link) | ✓ |
| | Unassigned path and unknown id → "This path doesn't exist or isn't assigned to you." + ← My paths | ✓ (PO copy) |
| Path page (staff/manager) | Assign: `paUsers` labelled + Ctrl hint; nothing selected → **Select at least one learner.** inline (`aria-invalid`, `paUsersErr paUsersHint`, focus); due hint **This due date is set on every course in the path.**; past date appends the LMS-11 sentence | ✓ |
| | Manager whose team all has the path: **Everyone you can assign already has this path.**, **Assign path** disabled and `aria-describedby` the empty-state text | ✓ |
| | Learners table: progress bar + %, per-course cells with sr-only "{course}: {p}%", Due; scrolls inside `.table-wrap` | ✓ (see m4) |
| Role gate | Learner typing `#/admin/paths` → dashboard + "You don't have access to that page." (T9 M1 fix in place) | ✓ |
| 375px | No sideways scroll on any paths screen | ✓ |

### Contrast (WCAG 1.4.3, measured)

| Text | Light | Dark |
|---|---|---|
| Errors (`--bad`) | 6.47:1 | 6.29:1 |
| Hints (`--muted`) | 5.34:1 | 6.72:1 |
| **Draft: hidden from learners** (`.badge.warn`, 12px) | 4.61:1 | 8.76:1 |
| **In progress** (`.badge.info`) | 5.55:1 | 4.85:1 |
| **Not started** (`.badge`) | 4.77:1 | 6.05:1 |
| Certificate banner (`.alert.ok`) | 14.73:1 | 11.80:1 |

All pass AA. The `warn` badge (4.61:1) and the dark `info` badge (4.85:1) only just clear the 4.5:1 limit, so do not lighten their colours.

### Accepted
**A1 · ACCEPTED (orchestrator note) · My paths makes one `GET /api/paths/:id` per assigned path** to show "x of n courses complete". The page shows nothing until those calls finish, but the delay is small at realistic path counts. Revisit if the list API adds the counts.

### Minor

#### m1 · FIXED (CSS) · Course titles broke mid-word at 375px
On the path page, the mini progress bar and the badge left the title column about 100px wide. In the builder, the three buttons did the same. With `.item-text { overflow-wrap:anywhere }`, words split in the middle: "Effective Communicatio / n" (`path-learner-375-light.png`, `builder-draft-375-dark.png`). `hyphens:auto` was tried first, but Chromium on Linux has no hyphenation dictionary.
**Fix** (end of `public/styles.css`, ≤ 480px only):
- In builder rows, the title takes the full line and the buttons move to their own line, right-aligned.
- The path page drops the duplicate mini bar. Each row still says "14% complete" and has a status badge, and the progress card has the bar.

Verified at 375px in light and dark mode (`hyphen-*-375-*-after.png`, file names from the first attempt): whole words, no sideways scroll.

#### m2 · FIXED (frontend T24, verified in browser T25) · Focus drops to `<body>` after Create path, Save path and other route re-renders
After **Create path**, the app goes to the edit page, and focus ends up on the page itself, not on any element. The same happens after Save and after assigning (`router()`). This is the third screen with this pattern (T6 m2, T9 m1).
**Suggested one-time fix:** at the end of `router()`, after a successful render, move focus to the new page's `h1` with `tabindex="-1"` (the pattern the quiz and reset pages already use), unless the handler has already placed focus. That fixes all three findings at once.

#### m3 · FIXED (frontend T24, verified in browser T25) · "View certificate" on a My paths card is not a link
The completed card shows "**Completed** View certificate", but the whole card links to the path page, so the words promise a different destination. **Fix:** change the text to **Certificate ready**. The path page banner already links to the certificate.

#### m4 · FIXED (frontend T24, verified in browser T25) · Learners table course columns are headed only "C1", "C2"
Each cell has sr-only text with the course name, so screen readers are fine. Sighted users only see the course name on hover (`title`), which doesn't work on touch. **Fix:** add a caption under the table in the style of the course report, for example "C1 = Workplace Safety Essentials · C2 = Effective Communication". Alternatively, use short visible names in the header with `<abbr title>`.

---

## T25 · LMS-5b: Path certificate (frontend T24) + verification of T15/T21 fixes

Task: T25 · Date: 2026-12-22 · Spec: `LMS-5-learning-paths.md` §5 · Code: snapshot `6c38fc3`

### Summary

| Severity | Found | Fixed in this review (CSS) | Open |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 0 | 0 | 0 |
| Minor | 2 | 1 (m1) | 1 (`public/app.js`) |

Earlier findings verified as **FIXED** with evidence (details below): T15 **M2**, **M3** and **m1**; T21 **m2**, **m3** and **m4**. **Sprint 3 now has no open Blocker or Major in any UX section.** The other "Fixed (frontend)" tags in the T6 and T9 sections were set by the frontend. I checked them in **code only**, not in a browser:
- T6 m2: Cancel returns focus to the opener, and Save goes through the `router()` h1 focus.
- T6 m4: `roleLabel`.
- T9 m1: Save lesson goes through `router()`, so focus lands on the h1 rather than the row's **Edit** button as I suggested. That is acceptable.
- T9 m2: `aria-label="Delete {title}"` and `Module {n} title`.

T6 m1, m3 and m5 were not checked. QA's e2e or the next UX pass should confirm all of these in a browser.

### How this was tested
- Temp-DB server on port 3975 with the cleanup trap.
- Leo was assigned a two-course path ("Original path title": "Original course A", "Course B") and completed both courses, so one path certificate (`P` + 12 hex) and two course certificates exist. **Afterwards**, the path was renamed to "Renamed path" and course A to "Renamed course A", to test the snapshot.
- A fresh learner with no certificates covers the empty state.
- For the review badges, each width/theme run used a new two-question quiz: one answer right, one wrong, pass mark 50%.
- 1280px and 375px, light and dark, Playwright (Chromium). Screenshots: `/tmp/claude-0/-home-user-learning-hub/8744f387-ccb8-595e-b4d4-36adbba8bfd9/scratchpad/t25/shots/`.

### LMS-5b conformance (all four of 1280/375 × light/dark)

| Check | Result |
|---|---|
| `#/certificates`: path certificates first, each card has a **Learning path** or **Course** word badge, title, "Issued … · CODE" | ✓ |
| Path card uses the **stored** title after a rename ("Original path title") | ✓ |
| Empty state | ✓ "Complete a course or a learning path to earn a certificate." |
| Path certificate view: "has successfully completed the learning path **Original path title** which covers: • Original course A • Course B" | ✓ The stored snapshot is shown as is, with no links inside the certificate and no "renamed/deleted" labels |
| `.cert-courses` is a real `<ul>` (list semantics), centred, wraps at 375px | ✓ |
| 375px padding rule: `.certificate` padding 24px 16px (48px 40px at 1280px) | ✓ |
| Print: toolbar (`.no-print`) hidden under `media: print` | ✓ (`path-cert-print.png`) |
| Public verify, signed out: path code typed in **lower case** still verifies (case-insensitive); course code verifies, with an unchanged layout | ✓ |
| Unknown code | ✓ "Certificate not found" + "Check the code and try again." (no case-sensitivity copy) |
| Path page banner | ✓ "You completed this path. View your certificate" (a link) |
| My paths card | ✓ "Completed · Certificate ready" (T21 m3) |

Course certificates show the **live** course title ("Renamed course A"). This is unchanged existing behaviour: only path certificates keep a snapshot (ADR-0007), so it is not a finding.

### Contrast (measured)

| Text | Light | Dark |
|---|---|---|
| **Learning path** (`.badge.info`, 12px) | 5.55:1 | 4.85:1 |
| **Course** (`.badge`) | 4.77:1 | 6.05:1 |
| **Correct answer** (`.badge.ok`) on the green option | 4.85:1 | 8.22:1 |
| **Your answer** (`.badge`) | 4.77:1 | 6.05:1 |
| `#paKey` (`--muted`) | 4.99:1 | 7.29:1 |

All pass AA. The certificate keeps its fixed paper colours in dark mode, as before.

### Verification of earlier findings

| Finding | Evidence | Status |
|---|---|---|
| T15 **M2** Add-question labels | `getByLabel` finds exactly one each of Question, Type, Points, Explanation (shown after passing), Option 1, **Option 1 is correct**, Option 3 (optional). Options sit in `group "Options (tick the correct one)"`, True/False in `group "Correct answer"` | **FIXED** |
| T15 **M3** correct answer by colour only | Review options read "● Right **Your answer** **Correct answer**", "○ Right **Correct answer**", "● Wrong **Your answer**". Words, not colour; no sideways scroll at 375px (`review-badges-375-*.png`) | **FIXED** |
| T15 **m1** group name | Accessible names: `group "Question 1 of 2 Pick Right, first question (1 pt)"` (`aria-labelledby` = legend + text) | **FIXED** |
| T21 **m2** focus after re-render | Focus lands on the page `h1` after **Create path** ("Edit path: …"), after **Save path**, and after **Assign path** ("Renamed path") | **FIXED** |
| T21 **m3** "View certificate" text | Now "Certificate ready" | **FIXED** |
| T21 **m4** C1/C2 key | `#paKey`: "C1 = Renamed course A · C2 = Course B · ✓ complete, • started" | **FIXED** |

### Minor

#### m1 · FIXED (CSS) · The public verify page had no page padding
Signed out, the certificate renders without the app shell, so `#view` had 0 padding. The certificate's gold border and the **Print / Save PDF** button touched the screen edges at 375px (`public-path-375-light.png`). Fixed with `#root > #view:has(> .certificate) { padding: 1rem; }`. Only the bare certificate page is affected: the signed-in view and the bare reset page keep their own padding (verified: reset `#view` padding is still 0, and the signed-in padding is unchanged). After the fix, the certificate starts 16px from the edge at 375px with no sideways scroll (`public-cert-*-after.png`).

#### m2 · Fixed (frontend) · A signed-out visitor sees "← Certificates" on the verify page
On the public verify page, the toolbar link goes to `#/certificates`, which sends a signed-out visitor (an employer checking a code) to the sign-in screen.
**Fix:** render the "← Certificates" link only when `state.user` is set. Keep **Print / Save PDF** for everyone.
