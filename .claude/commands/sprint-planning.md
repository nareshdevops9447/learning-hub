---
description: "Sprint planning: PO sets the goal, Tech Lead estimates and splits, Scrum Master builds the sprint board"
argument-hint: "[sprint number] [capacity in points, default 20]"
---
Run **Sprint Planning** for sprint/capacity: `$ARGUMENTS` (if blank, use the next sprint number after the files in `docs/scrum/sprints/`, and 20 points).

1. **product-owner**: re-prioritise `docs/scrum/backlog.md` and propose a sprint goal and candidate stories.
2. **tech-lead**: estimate any unestimated candidates, add design notes and break each story into tasks, giving an owner agent and the files for each task.
3. **scrum-master**: create `docs/scrum/sprints/sprint-<N>.md` from the template. Commit stories within capacity, and assign parallel groups so that no two parallel tasks touch the same file.

Show me the sprint goal, the committed stories with points, and the task board. **Stop and wait for my approval before any development starts.**
