---
description: Run the GMS design review on a screen or URL
argument-hint: [path or url] [optional focus]
---

Use the **design-review** agent in `.claude/agents/design-review.md`.

Target: $1
Focus (optional): $2

Open the mock app and the routes in `apps/web/e2e/a11y-routes.ts`. Screenshot
390, 768, 1024, and 1440. Return the agent's report. Only Blocker and High
gate the merge. Tended and `CLAUDE.md` override the skill when they conflict.

If no target was given, ask which screen. If a browser cannot be opened, say
so and do not invent findings. The CI stand-in is
`apps/web/e2e/design-heuristics.spec.ts`. Do not vendor a design-audit script.
