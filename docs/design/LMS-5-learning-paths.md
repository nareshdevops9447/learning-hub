# UX spec: LMS-5a/5b Learning paths and path certificate

Owner: ux-designer · Sprint 3 · Stories: LMS-5a (AC7), LMS-5b (AC6) · Assumptions A4–A7 · Schema/API: tech lead's ADR (not repeated here)

## 0. Navigation
| Role | Sidebar entry | Route |
|---|---|---|
| Everyone | **My paths** (under My learning) | `#/paths` |
| Admin, instructor | **Learning paths** (Manage section, after Course builder) | `#/admin/paths`, `#/admin/path/:id` |
| Manager | no builder entry. **My paths** has a **Team paths** tab, which leads to the path page where they assign (3.3) and see their team (3.4) | `#/paths?tab=team`, `#/path/:id` |

Rationale: managers can assign (AC3) and see their team's progress (AC4), but they can't build paths. So they get an "assign + progress" view, not the builder.

## 1. Flows

**Staff: build**
1. Learning paths → **New path**. They type a title, optionally a description, and add courses from a select.
2. They reorder with **Move up / Move down**, remove with **Remove**, then **Create path**.
3. They land on the path's admin page with the toast **Path created**. Saving an edit shows **Path saved**. Edit there, or **Delete path** (with confirmation).

**Staff or manager: assign**
1. Path page → **Assign learners** (`<details class="card">`, the same pattern as the course report).
2. They pick learners (multi-select with the Ctrl hint) and an optional due date (LMS-11 past-date hint and inline 400), then **Assign path**.
3. Toast (see 3.3 for the exact copy). The Learners table updates.

**Learner: follow**
1. My paths → a path card (progress bar) → path page.
2. They see the ordered course list with per-course progress, and open a course.
3. When every published course is complete, the path page shows the certificate banner, and **Certificates** lists the path certificate.

## 2. Path builder (`#/admin/paths`, `#/admin/path/:id`), admin and instructor

### 2.1 List
- `.row`: `<h1>Learning paths</h1>` + `<button class="btn primary" id="newPath">New path</button>`.
- `.grid` of `a.card` (same as the Course builder cards): title, `<div class="muted small">{c} courses · {a} learners assigned</div>`.
- Empty: `<p class="muted">No learning paths yet. Group courses into a path, such as "New hire onboarding", and assign it in one step.</p>` + the **New path** button.

### 2.2 Path form (create and edit share it; `form.card#pf`)
| Field | Markup | Notes |
|---|---|---|
| Title | `<label for="pfTitle">Title</label><input id="pfTitle" required maxlength="120">` + `#pfTitleErr` | |
| Description (optional) | `<label for="pfDesc">Description (optional)</label><textarea id="pfDesc" maxlength="2000">` + `#pfDescErr` | kept (ADR-0007 `paths.description`, at most 2000 characters). A server 400 (`Description must be 2000 characters or fewer`) is shown inline here |
| Courses in this path | `<fieldset><legend>Courses in this path</legend>` + ordered list (below) + `#pfCoursesErr` | |
| Add a course | `<label for="pfAdd">Add a course</label><select id="pfAdd">` (published courses not yet in the path, alphabetical) + `<button type="button" class="btn" id="pfAddBtn">Add</button>` | Draft courses are not offered (AC1). If none are left: the select is replaced by `<p class="muted small">Every published course is already in this path.</p>` |

**Ordered course list**: `<ol class="path-courses">`, each `<li class="item">`:
```
{position}. {course title}  [Draft badge if unpublished]   [↑ Move up] [↓ Move down] [Remove]
```
- Buttons: `<button type="button" class="btn sm" aria-label="Move {title} up">↑</button>`, `aria-label="Move {title} down"` (↓), `aria-label="Remove {title} from this path"` (**Remove**, `.btn.sm.danger`).
- First item: **Move up** disabled. Last: **Move down** disabled. Use `disabled`, not hidden, so positions stay predictable.
- **Keyboard and focus rule:** after a move, focus stays on the same button of the moved course at its new position. If that button is now disabled (moved to the top or bottom), focus goes to the other move button. After **Remove**, focus goes to the next item's **Remove**, or to `#pfAdd` if the list is empty.
- **Announcement:** one persistent `<div id="pfLive" class="sr-only" role="status">` (inside the form, not a toast). It reads **"{title} moved to position {p} of {n}."** / **"{title} removed from the path."** / **"{title} added at position {n}."**
- No drag-and-drop in Sprint 3. If it is added later, it must be an extra, not the only way.
- Order and removal changes are local until **Save**. Leaving with unsaved changes: no guard in Sprint 3 (out of scope).
- Unpublished course already in a saved path (published later turned off): the row shows `<span class="badge warn">Draft: hidden from learners</span>`. It doesn't count in progress (AC5). It can be removed, and it can't be re-added while it is a draft.

**Buttons:** **Create path** / **Save path** (primary, **Saving…** while busy) · **Cancel** · on edit only, **Delete path** (`.btn.danger`, separated by `.spacer`).

**Validation** (inline, LMS-10 pattern: `aria-invalid`, error first in `aria-describedby`, focus on the first invalid field, no request sent for client errors):
| Case | Field | Text |
|---|---|---|
| Title blank or spaces only | Title | **Enter a title for the path.** |
| No courses | Courses (focus goes to `#pfAdd`) | **Add at least one course.** |
| Server 400 about title | Title | server text as is |
| Server 400 about courses (unknown, unpublished, duplicate) | Courses | server text as is, e.g. *Only published courses can be added: 7* |
| Other errors | toast | server text |

The course list error sits under the `<ol>`. `aria-describedby` goes on `#pfAdd` (the fieldset can't take `aria-invalid`). The `<fieldset>` also gets `aria-describedby="pfCoursesErr"`.

**Delete confirmation:** native `confirm()`, as used everywhere in the builder: **Delete "{title}"? Learners keep their course enrolments and progress. The path and its assignments are removed.** Success toast: **Path deleted**. Then back to the list.

## 3. Path page (shared by roles; `#/path/:id`)

### 3.1 Header
- `<p class="small"><a href="#/paths">← My paths</a></p>`. Staff see `← Learning paths`, plus **Edit path** (`a.btn.sm`).
- `<h1>{title}</h1>`, description `.muted`.
- Learner who is assigned: `.card` with `<strong>Path progress: {p}%</strong>` + `progressBar(p)` + `<div class="small muted">{done} of {n} courses complete{ · Due {date} if all courses share one}</div>`.

### 3.2 Course list
`.module` with `.module-head` "Courses in this path", then one `a.item` per published course in order:
`{position}` in `.icon` (`.icon.done` + ✓ when complete) · title · `<div class="small muted">{p}% complete</div>` · `progressBar` (min-width 80px) · status badge (`Completed` ok / `Overdue` bad / `In progress` info / `Not started` plain).
- Every status is a word badge. The ✓ icon is never the only signal.
- Order is a recommendation, not a lock (AC out of scope: prerequisites). Under the head: `<p class="small muted">Take the courses in any order. The list shows the suggested order.</p>`.

### 3.3 Assign learners (staff and managers)
Same component as the course report (Sprint 2 m2/m3 fixed versions):
- `<details class="card"><summary><strong>Assign learners</strong></summary>`
- `<label for="paUsers">Learners</label>` multi-select (managers see only direct reports) + hint **Hold Ctrl (Cmd on Mac) to select more than one.**
- `<label for="paDue">Due date (optional)</label>` + hint `#paDueHint`: **This due date is set on every course in the path.** Past dates get the LMS-11 hint: **This date is in the past, so the courses will show as overdue straight away.**
- **Assign path** (primary, **Assigning…**, disabled while busy).
- No one left to assign: **Everyone you can assign already has this path.** Disable the button, and link the text to it with `aria-describedby`.
- No learners selected: inline under the select, not a toast. **Select at least one learner.** (`#paUsersErr`, `aria-invalid` on the select, focus). This is the improved pattern; the course report keeps its toast until it is migrated.
- Success toast: **Assigned to 1 learner. They're enrolled in every course in this path.** / **Assigned to {n} learners. They're enrolled in every course in this path.** Already-assigned users are counted silently (AC6 idempotent).
- 400 due date: inline under the date (LMS-11). 403 (manager → not their team): toast with the server text.

### 3.4 Learners table (staff: everyone; manager: direct reports; learners don't see it)
`.card.table-wrap` table: **Learner** · **Path progress** (bar + %) · one column per course (`.cell`: ✓ done / • started / blank, with `title` and an `sr-only` text "{course}: {p}%") · **Due**.
Empty: `<td colspan=…>No one has this path yet. Use Assign learners above.</td>`.

## 4. Learner "My paths" (`#/paths`)
- `<h1>My paths</h1>`, then a `.grid` of `a.card` per assigned path: title, `progressBar(p)`, `<div class="small muted">{p}% · {done} of {n} courses complete</div>`, and a `Completed` ok badge with "View certificate" when done.
- Empty: `<p class="muted">No learning paths assigned to you yet. Your manager or L&D team assigns paths.</p>`
- Manager: tabs above the grid, as two `<a class="btn sm">` with `aria-current="page"` on the active one: **My paths** · **Team paths**. Team paths lists paths assigned to direct reports, with "{x} of {y} team members complete".
- Dashboard: if a learner has paths, add a `.stats` card **Paths** `{completed}/{assigned}` linking to `#/paths`. Optional if it doesn't fit; not required by an AC.

## 5. Path certificate (LMS-5b)

### 5.1 Certificates list (`#/certificates`)
- One `.grid`. Each card shows a kind badge: `<span class="badge info">Learning path</span>` or `<span class="badge">Course</span>`, then the title and "Issued {date} · {code}". Path certificates come first.
- Empty copy is unchanged, plus: **Complete a course or a learning path to earn a certificate.**

### 5.2 Certificate view and public verify (`#/certificate/:code`, public)
Reuse `.certificate` exactly. Differences for `kind: path`:
```
LEARNING HUB
Certificate of Completion
This certifies that
{Name}
has successfully completed the learning path
{Path title}                        (h2, same size as the course title)
which covers:
  • {Course 1}  • {Course 2}  • {Course 3}     (<ul class="cert-courses">, centred, wraps)
on {date}
Verification code: {CODE} · verify at {origin}/#/certificate/{CODE}
```
- **Snapshot (ADR-0007):** the path title and the course list come from the certificate's own snapshot (`path_title`, `courses`), taken at issue time. They are never read from the live path. The certificate therefore reads the same after the path is renamed or deleted, or after a course is renamed, unpublished or deleted. Show the snapshot text as is: no "deleted" or "renamed" labels, no links to the path or the courses (they may no longer exist), and no error. The learner's Certificates list and the path page link only by `code`.
- Use `<ul>` (list semantics) for the course list, visually centred, with bullets that wrap at 375px. If a snapshot has no courses (not expected), leave out the "which covers:" line and the list. Do not show an empty list.
- Path codes are `P` + 12 hex characters (13 characters, for example `P3FA91C0B7D2E`). Course codes are 12 hex characters and are unchanged. Show the code exactly as the API returns it (upper case). Verification is not case-sensitive (the server upper-cases its input), so the copy never asks the user to match the case.
- All text goes through `esc()` (AC6).
- Unknown code: the existing 404 handling, but with copy: `<h1>Certificate not found</h1><p class="muted">Check the code and try again.</p>` (applies to course certificates too).
- Print: unchanged (`no-print` on the toolbar).
- The certificate keeps its fixed paper colours (`#fffdf6` / `#2b2b2b`) in dark mode, as today. Contrast is 14:1. At 375px, reduce padding (`.certificate { padding: 1.5rem 1rem }` under 480px) and let the `.name` underline wrap. Frontend adds this CSS.

### 5.3 Banner on the path page when complete
`<div class="alert ok">You completed this path. <a href="#/certificate/{code}">View your certificate</a></div>`. Text, not colour alone.

## 6. States summary
| Screen | Loading | Empty | Error | Permission |
|---|---|---|---|---|
| Learning paths (staff) | existing route behaviour | "No learning paths yet…" | toast | learner/manager opening `#/admin/paths`: existing 403 toast and redirect to dashboard |
| Path form | — | course list empty: `<p class="muted small">No courses yet. Add one below.</p>` | inline (2.2) | — |
| Path page | — | no published courses left: **This path has no published courses right now.** (no progress card) | 404 (unknown id, or a learner it isn't assigned to, per ADR-0007): **This path doesn't exist or isn't assigned to you.** + link back to **My paths** | learner not assigned: same 404 as above (there is no separate 403 message, so a learner can't tell whether a path exists) |
| My paths | — | "No learning paths assigned to you yet…" | toast | — |
| Certificate | — | — | "Certificate not found" | public |

## 7. 375px and themes
- The builder list items: title takes `flex:1; min-width:0` and wraps. The three buttons stay on one line (`flex:none`). The ↑/↓ buttons are at least 40×40px on touch (`.btn.sm` with `min-width:40px; min-height:40px` under 860px).
- Learners table: inside `.table-wrap` (scrolls itself, not the page).
- Colours come only from theme variables. Badges: `warn` 4.61:1 light / 8.76:1 dark, `ok` 4.85:1 light, `info` 5.55:1 light / 4.85:1 dark. All pass AA for 12px bold.

## 8. Accessibility checklist (for the UX review)
- Every input and select has `<label for>`. The course list is a `<fieldset>` with a `<legend>`.
- Ordering works with keyboard only. Focus follows the moved item, and `#pfLive` announces the new position.
- Inline errors set `aria-invalid` and `aria-describedby` (error first) and move focus. Toasts go through `#toasts`.
- Progress is always given as a number ("45%") next to every bar. Bars keep `title`, and the number is visible text.
- Delete uses a native `confirm()`, which keeps the same pattern as the rest of the builder.
