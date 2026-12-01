---
description: "Turn an idea or piece of feedback into a ready backlog story (Product Owner + Tech Lead + UX)"
argument-hint: "<idea or feedback>"
---
New product idea from the stakeholder: **$ARGUMENTS**

Refine it into a "Ready" backlog item with the Scrum team:
1. Use the **product-owner** agent to write the story or stories in `docs/scrum/backlog.md`, with Given/When/Then acceptance criteria and a priority.
2. Then run **tech-lead** and **ux-designer** in parallel:
   - tech-lead: write the technical design notes under the story and give a story-point estimate (split anything above 8);
   - ux-designer: write `docs/design/LMS-<n>-*.md` if the story has UI.
3. Have the product-owner set the status to Ready once there are no open questions.
Finally, summarise the story, its estimate and any questions for me.
