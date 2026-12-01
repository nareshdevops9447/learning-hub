# Learning Hub LMS: team working agreement

This project is built by a **Scrum team of Claude Code subagents** (in `.claude/agents/`). The main session acts as the team's orchestrator. It delegates every piece of work to the agent that owns it and does not implement stories itself.

| Role | Agent | Owns |
|---|---|---|
| Product Owner | `product-owner` | `docs/scrum/backlog.md`, priorities, acceptance |
| Scrum Master | `scrum-master` | `docs/scrum/sprints/`, `docs/scrum/retros.md`, the process |
| Tech Lead / Architect | `tech-lead` | `docs/adr/`, design, estimates, code review |
| Backend Developer | `backend-developer` | `server/`, API tests |
| Frontend Developer | `frontend-developer` | `public/` |
| UX/UI Designer | `ux-designer` | `docs/design/`, accessibility |
| QA Engineer | `qa-engineer` | `test/`, `docs/qa/` |
| DevOps Engineer | `devops-engineer` | Docker, CI, `docs/ops/`, `CHANGELOG.md` |

## Workflow (slash commands)
- `/story <idea>`: refine an idea into a Ready backlog story.
- `/sprint-planning [N] [points]`: set the goal, estimate, and build the task board. Waits for human approval.
- `/run-sprint`: build in parallel groups, then code review, QA, UX review, PO acceptance, changelog and retro.
- `/standup`: status, blockers and burndown.
- `/sprint-review`: regression, acceptance, changelog and retro.

The human is the **stakeholder**. Only the human approves a sprint plan and makes product decisions that the PO flags as open questions.

## Definition of Ready
The story has a persona, a benefit, Given/When/Then acceptance criteria, an estimate of 8 points or less, a design note (and a UX spec if it has UI), and no open questions.

## Definition of Done
1. Every acceptance criterion is met and covered by an automated test.
2. `npm test` is green. E2E scripts in `test/e2e/` pass when the story touches the UI.
3. The tech-lead review has no open Blocker or Major findings.
4. QA verdict is "Ready for PO acceptance", with no open Critical or Major bugs for the story.
5. The UX review has no open Blocker issues, and the screens work at 375px in light and dark mode.
6. Docs are updated: the README (features/API), an ADR if architecture changed, and `CHANGELOG.md`.
7. The Product Owner has accepted the story.

## Engineering rules
- Zero runtime dependencies (Node ≥ 22.13: `node:http`, `node:sqlite`). Adding one needs an ADR.
- SQL always uses bound parameters. Frontend output always goes through `esc()`.
- Every endpoint enforces authorisation server-side. Never send quiz answers to learners. Video completion stays server-capped.
- Schema changes are idempotent migrations in `server/db.js`.
- Agents working in parallel must not edit the same file.
- Run the app for browser checks with a temp DB: `LMS_DB=/tmp/x.db PORT=3999 node server/server.js`.
