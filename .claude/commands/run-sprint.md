---
description: "Execute the current sprint end to end with the agent team (develop → review → test → accept → retro)"
argument-hint: "[sprint number, default latest]"
---
Execute sprint `$ARGUMENTS` (default: the highest-numbered file in `docs/scrum/sprints/`). Read that sprint file first. If it doesn't exist, tell me to run `/sprint-planning`.

Work through the task board in order of dependencies:
1. **Design first**: run any ux-designer or tech-lead design tasks that are not yet done.
2. **Build**: for each parallel group, launch that group's developer agents (**backend-developer**, **frontend-developer**, **devops-engineer**) **in parallel in one message**. Give each agent its task, story ID, acceptance criteria, files and the API contract from the design. Wait for the whole group to finish before starting the next group. Run `npm test` between groups. After each group, ask the **scrum-master** to update the task statuses (that is the stand-up).
3. **Code review**: use **tech-lead** to review all the changes. Send blocker and major findings back to the owning developer agent, then review again (at most 2 loops).
4. **Test**: use **qa-engineer** for test plans, automated tests, regression and exploratory testing. Send bugs back to the developers. Repeat until QA says "Ready for PO acceptance" or 2 loops have passed.
5. **UX review**: use **ux-designer** on the changed screens. Fix Blocker and Major issues.
6. **Sprint review**: the **product-owner** accepts or rejects each story against its criteria. Rejected stories go back to the backlog with notes.
7. **Release**: **devops-engineer** updates `CHANGELOG.md`.
8. **Retrospective**: **scrum-master** writes the review section and the retro in `docs/scrum/retros.md`.

Never let two agents edit the same file at the same time. Finish with a report covering stories accepted or rejected, test counts, bugs still open, a demo script, and the retro action items.
