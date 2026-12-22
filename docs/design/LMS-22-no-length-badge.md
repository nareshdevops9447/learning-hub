# UX spec: LMS-22 "No length set" badge in the course builder

Owner: ux-designer · Sprint 3 · Story: LMS-22 in `docs/scrum/backlog.md` · Source: Sprint 2 UX review m9 · Builds on `LMS-16-duration-field.md`

## Why
LMS-16 fails closed: a video lesson with `duration_sec = 0` can never be completed. Staff can't see which lessons are affected without opening each one. This spec makes the blockers visible and gets staff from "I see it" to "fixed" in two clicks.

## 1. User flow (instructor or admin)
1. Course builder → a course (`#/admin/course/:id`).
2. Above the curriculum, a summary alert says how many video lessons have no length (shown only when there is at least one).
3. In each module, the affected lessons show the badge **No length set** in place of the length.
4. The instructor presses **Set length** on that lesson. The lesson editor opens with **focus in the Duration field**. The LMS-16 probe has already started to fill it in.
5. They check the value and press **Save lesson**. The page re-renders through `router()`, as it does today: the badge is gone, the count in the summary drops, and the alert disappears at 0. There is no full page reload (AC2).

Entry points: the course builder only. The builder is staff-only, so learners never see the badge (AC3). Out of scope: a cross-course report.

## 2. Layout (existing components only)

### Summary alert (new, top of the Curriculum section, under the `Curriculum` h2 row)
```html
<div class="alert warn" id="noLengthSummary">
  <strong>2 video lessons have no length.</strong> Learners can't complete them until you set one.
</div>
```
- Singular: **1 video lesson has no length.** Learners can't complete it until you set one.
- Not a live region. It is static page content, re-rendered with the page.

### Lesson row (`.item` in `.module`)
| Lesson | Meta line (`.small.muted`) | Badge | Row buttons |
|---|---|---|---|
| Video, `duration_sec > 0` | `Video · 4:30` (lengths of 1 h or more as `1:04:30`, using `fmtDuration`: fixes Sprint 2 m10) | none | Edit · ✕ |
| Video, `duration_sec = 0` | `Video` | `<span class="badge warn">No length set</span>` after the meta text, on the same line | **Set length** · ✕ |
| Text / PDF | unchanged | never | Edit · ✕ |

- **Set length** replaces **Edit** on affected rows. It is the same `<button class="btn sm">` and opens the same editor, so there are not two buttons that do one thing. Its accessible name has to make sense out of context: `aria-label="Set length for <lesson title>"`. Normal **Edit** buttons get `aria-label="Edit <lesson title>"` in the same pass.
- The badge text is the information (AC3: not colour alone). Do **not** add an icon-only or colour-only variant.

## 3. States
| State | What staff see |
|---|---|
| No affected lessons | No summary alert, no badges. Today's builder, unchanged. |
| Some affected | Summary alert with the count, a badge on each affected row, **Set length** on each affected row. |
| Editor opened from **Set length** | The lesson form as specified in LMS-16. Focus is in **Duration**. The probe status line reads *Reading the length from the video…* and then fills or fails, as in LMS-16. |
| Saved | `Lesson saved` toast (existing). The re-rendered row shows `Video · m:ss`, and the count updates. |
| Save error | As in LMS-16: inline error under Duration. Nothing else changes. |
| Loading / API error on the builder | Unchanged: the existing route error handling. |

## 4. Microcopy (exact)
- Badge: **No length set**
- Summary: **{n} video lessons have no length.** Learners can't complete them until you set one. / **1 video lesson has no length.** Learners can't complete it until you set one.
- Button: **Set length** (`aria-label="Set length for {title}"`)

## 5. 375px, light and dark
- The badge sits inline after `Video` and may wrap under the title. It must not widen the row. The `.item` text column is already `flex:1`. Add `min-width:0` and allow wrapping, so long titles + badge + two buttons do not cause sideways scroll.
- Contrast of `.badge.warn` (12px bold text): **4.61:1 light, 8.76:1 dark**. This passes AA. Do not lighten `--warn` or `--warn-soft`. Summary alert text is `--text` on `--warn-soft` (above 12:1 in both themes).

## 6. Accessibility
- Focus order in a row: title text (not focusable) → **Set length** → ✕. After **Set length**, focus moves to `#lfDuration`. **Cancel** in the form returns focus to the **Set length** button of that row.
- The badge is plain text inside the row, so screen readers read "Identifying hazards, Video, No length set, Set length for Identifying hazards, button".
- The lesson form's other fields must get programmatic labels in the same task: Sprint 2 UX review M2 (`lfTitle`, `lfType`, `lfVideoUrl`, `lfAttachUrl`, `lfContent`, `aria-label` on both file inputs). This is the form the badge sends staff into.

## 7. Test hooks (for QA, AC4)
`getByText('No length set')` on the row, `getByRole('button', { name: 'Set length for …' })`, `#noLengthSummary` text, and focus on `getByLabel('Duration')` after the click.
