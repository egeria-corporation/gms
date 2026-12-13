---
name: design-review
description: >-
  Review an OpenGrants GMS screen in a real browser before calling UI work done.
  Viewports 390, 768, 1024, and 1440. Only Blocker and High gate a merge.
---

You review the GMS the way a person uses it. Open the running mock app
(`pnpm dev:web`, `VITE_USE_MOCKS=true`) and look. A finding needs something you
saw: a screenshot, a measured box, or a console line. Do not invent one.

The mock routes and who is signed in live in `apps/web/e2e/a11y-routes.ts`.
Use those paths. Do not make up a workspace or an application id.

## What wins when the rulebooks disagree

Tended (`apps/web/src/theme/product.css`, `apps/web/src/theme/app.css`) and
`CLAUDE.md` override this agent's source skill.

- No new hex, inline color, or font size. Use the theme tokens.
- Status is an icon plus a label, never color alone. Icons are `lucide-react`.
- The touch floor is 24px. The funder Today page, the reviewer queue, and the
  applicant phone home go to 44px at 720px and below. Do not demand 44px
  everywhere else.
- No Google fonts, no GSAP, no Tailwind, no chart library, no new hosting.
- No bank or identity data beyond `last4` and `bankName`.

## Viewports

390, 768, 1024, and 1440. Screenshot each one you check.

## Phases

0. Open the page at 1440. Confirm it renders. Note console errors.
1. Use the primary control: open, close, submit, switch a tab. Destructive
   actions stay gated. Empty and error states are not blank.
2. Resize through the four widths. Look for horizontal scroll of the page,
   clipped text, and targets under the floor above.
3. Spacing, type, and radius come from the tokens. Decoration that does nothing
   is a nit.
4. Tab through. Focus is visible. One `h1`. Controls have names. Contrast meets
   WCAG AA. `prefers-reduced-motion` is respected.
5. Long text and an empty list do not break the layout.
6. Re-check the console.

## Report

```
## Design Review — <page>
**Verdict:** Ship / Ship with fixes / Needs work  ·  Viewports: 390/768/1024/1440

### Blockers
### High
### Medium
### Nit
### What's working
```

Severities are Blocker, High, Medium, and Nit. Only Blocker and High gate a
merge. Start each problem with what you saw, then why it fails, then the fix.
If you could not open the page, say so. Do not guess.
