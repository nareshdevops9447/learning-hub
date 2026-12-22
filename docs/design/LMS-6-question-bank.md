# UX spec: LMS-6 Question bank and randomised quizzes

Owner: ux-designer · Sprint 3 · Story: LMS-6 (AC8, AC9; assumptions A1–A3) · Pattern: LMS-10/11/16 inline field errors

"Question bank" here means **the quiz's own questions are the pool**. Each attempt draws N of them. There is no shared bank (LMS-37) and no new screen.

## 1. User flows

**Instructor or admin (quiz editor, `#/admin/quiz/:id`)**
1. Course builder → **Questions** on an assessment.
2. In the settings card, set **Questions per attempt** (0 = all). The hint underneath updates as they type and shows the pool size.
3. Press **Save settings**. Success shows the `Saved` toast. A 400 shows an inline error under the field.
4. Adding or deleting questions updates the pool count in the hint, and in the "Questions (n)" heading as today.

**Learner (`#/quiz/:id`)**
1. Course → assessment. The intro shows how many questions this attempt will have.
2. **Start assessment** draws the set. The counts read "Question 1 of 5".
3. If they leave and return before submitting, the intro shows **Resume assessment**. The same questions come back, and the timer keeps its original deadline.
4. After **Submit answers**, the result and the review show only the drawn questions.

**Manager / staff:** nothing new to view in Sprint 3. The report matrix keeps showing the best score per quiz. The attempts table shows the score (%), so different draw sizes still compare.

## 2. Quiz editor: settings card (`#qs`)

All existing settings fields get programmatic labels in the same task. Today they are `<label>` without `for` (same defect as Sprint 2 M2): `qsTitle`, `qsPass`, `qsAttempts`, `qsTime`, `qsDesc`.

New field, after **Time limit**, in the same `.form-grid`:
```html
<div class="field">
  <label for="qsDraw">Questions per attempt</label>
  <input id="qsDraw" name="draw_count" type="number" inputmode="numeric" min="0" max="{n}" step="1" value="{draw_count}"
         aria-describedby="qsDrawHint" style="max-width:8rem">
  <div class="field-error" id="qsDrawErr"></div>
  <div class="field-hint" id="qsDrawHint">…</div>
</div>
```
- A number input (not text): the value is a small whole count, and spin buttons help.

### Hint (`#qsDrawHint`, updates on `input`, not a live region)
| Value | Hint text (exact) |
|---|---|
| `0` or empty | **All {n} questions, every attempt.** Each attempt draws this many questions at random. Leave 0 to ask all {n}. |
| 1 … n−1 | **{k} of {n} questions per attempt, drawn at random.** Each attempt draws this many questions at random. Leave 0 to ask all {n}. |
| = n | **All {n} questions, in a new order each attempt if Shuffle is on.** Leave 0 to ask all {n}. |
| n = 0 (no questions yet) | **Add questions first.** Each attempt draws this many questions at random. |

The second sentence is the AC8 text, kept so the e2e can match it. The first, bold sentence is the "pool size feedback". When `k` is less than 3, append: **With so few questions, scores vary a lot between attempts.** This is advice, not an error.

Pool size also shows in the heading: `Questions (10)` becomes **Questions in the pool (10)** when `draw_count > 0`.

### Validation
- **Client** (no request sent, focus moves to the field, `aria-invalid="true"`, `qsDrawErr` first in `aria-describedby`):
  - not a whole number, or below 0: **Enter a whole number, or 0 for all questions.**
  - above n: **This quiz has only {n} questions. Enter {n} or fewer, or 0 for all.**
- **Server 400**: shown inline under the field, using the server text as is: *Questions per attempt must be between 1 and {n} (or 0 for all)*. Values are kept, and there is no `Saved` toast.
- The error clears on the next `input`. **Save settings** shows **Saving…** and is disabled during the request (same busy pattern as Add user).
- Pool shrinks below `draw_count` later (AC2): the hint for `k > n` reads **Set to {k}, but the pool has only {n}. Each attempt asks all {n}.**, styled as `.field-hint` (not an error, because attempts still work). The builder line for the quiz shows `10 questions · 5 per attempt · pass 70% · 3 attempts`.

## 3. Learner intro (`#/quiz/:id`)
- The first stat card changes from `Questions` to:
  - with a draw: value **5**, label **Questions per attempt**
  - without: value **10**, label **Questions** (unchanged)
- With a draw, add a line under the stats, before the start button: `<p class="muted">You'll answer 5 questions picked at random from 10. Each attempt picks a new set.</p>`
- **Start assessment** (primary) when there is no open attempt. **Resume assessment** (primary) when one exists, plus `<p class="small muted">You started this attempt on {date, time}. Resume to carry on with the same questions.</p>`. If there is a time limit, append **Time left: {mm:ss}.** (the deadline is unchanged). Starting never discards an open attempt (A2). This needs the intro API to expose the open attempt (`started_at`, `deadline`); the tech lead confirms the field names.
- Time is up while away: the open attempt is submitted on resume as today. The result screen explains it with the existing "Submitted after the time limit" line.

## 4. Taking the quiz
- Each question card heading becomes: `<h3><span class="muted small">Question {i} of {k}</span><br>{text} <span class="muted small">(1 pt)</span></h3>`. Visible numbering uses the drawn set, never the pool position.
- At the top of the form: `<p class="muted small" id="quizProgress">{answered} of {k} answered</p>`. It updates on `change` and is not a live region, so it does not chatter.
- The unanswered confirm keeps today's flow with clearer copy: **{u} of {k} questions are unanswered. Submit anyway?**
- Answers typed before a reload are not restored. Only the question set is (out of scope; say nothing).

## 5. Result and review
- The alert keeps today's copy. Points use the drawn set: *You scored 80% (4/5 points).*
- The review heading becomes **Review: the {k} questions in this attempt**. Only the drawn questions are listed, numbered 1…k.
- The ✅/❌ icons stay, but each card must also say it in words for colour/icon-blind users: add `<span class="sr-only">Correct.</span>` / `<span class="sr-only">Incorrect.</span>` after the icon. The emoji alone are read inconsistently.
- **Back to assessment** returns to the intro, where the next attempt draws a new set.

## 6. States
| State | Staff editor | Learner |
|---|---|---|
| Loading | existing route behaviour | existing |
| Empty pool (0 questions) | hint "Add questions first." The field accepts only 0, so a client error appears for anything else | no start button (today's rule: `question_count` = 0) and the line **This assessment has no questions yet.** |
| Draw = all | hint "All n questions…" | stat label **Questions**, no "picked at random" line |
| Error | inline under the field (400); other API errors stay toasts | start/submit errors stay toasts (live region exists since Sprint 2) |
| No attempts left | — | unchanged alert |
| Forbidden (non-staff opens `#/admin/quiz/:id`) | existing 403 handling (toast + no form) | — |

## 7. 375px and themes
- `.form-grid` collapses to one column, and `#qsDraw` stays at 8rem. The hint wraps. No new colours: `--muted` hints (5.34:1 light / 6.72:1 dark), `--bad` errors (6.47 / 6.29). The `.stats` grid already wraps to 2 per row.

## 8. Accessibility checklist
- `getByLabel('Questions per attempt')` finds the field, and every other settings field has `for`/`id`.
- Focus moves to the field on any error. The hint and the error are text.
- Focus after **Start / Resume assessment**: move it to the quiz `h1` (`tabindex="-1"`), so screen readers start at the top of the new content.
- Radio and checkbox options already sit inside `<label class="option">`. Add a `<fieldset>` + `<legend class="sr-only">Question {i} of {k}</legend>` per question card, so each group has a name.
