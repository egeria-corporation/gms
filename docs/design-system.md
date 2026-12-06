# OpenGrants GMS design system

The product look is named Tended. It uses the OpenGrants brand (Ubuntu, Lato, Raleway, the palette in `apps/web/src/theme/tokens.css`) and changes how those pieces are used. `tokens.css` is the brand export and is not edited. Product tokens live in `apps/web/src/theme/product.css` and load after it. Component and screen CSS live in `app.css` and `screens.css`.

## Tokens

Color, type, space, radius, shadow, and motion in the product come from `product.css`. A new color is an alias of a brand token, one line, called out in the pull request. Do not add a hex in a `.tsx` file. The style lint (`eslint.config.js`) rejects a hex literal and an inline `color`, `background`, `backgroundColor`, `borderColor`, `fontSize`, or `borderRadius`. The styleguide boards and the OG share cards (`apps/web/src/edge/og`) are excluded: the boards are design references, and the card paints a canvas that cannot read a CSS variable.

Two switches:

- `--canvas` (`#F6F7F4`) is the workspace page. Public pages (`.gms.pub`) stay on `--surface` (white).
- `--btn-radius` is `8px` (`--r-sm`) on product buttons. `.btn-cta` and every button inside `.gms.pub` stay sharp, which is the brand's `0`.

`--ink-400` (`#5F6F6D`) is the secondary ink, 4.91:1 on the canvas. `--line-strong` (`#748382`) is the control outline, 3.68:1 on the canvas. Status color is never the only signal: a status is an icon and a label. Joy colors (`--joy-1`, `--joy-2`, `--joy-3`) are decorative. Mint on the canvas is below 4.5:1, so it is not used for text.

`tokens.css` still has two literal radii of its own (`code` at 4px, `pre` at 10px). Those stay, because that file is frozen.

## Type scale

Product type uses one scale:

| Token | Size | Use |
| --- | --- | --- |
| `--fs-xs` | 12px | Meta, kbd, counters |
| `--fs-sm` | 13px | Secondary UI, comfortable table cells are `--fs-md` in the row and `--fs-xs` when compact |
| `--fs-md` | 14px | Body UI |
| `--fs-lg` | 16px | Question labels, emphasis in the UI |
| `--fs-xl` | 18px | Section titles |
| `--fs-2xl` | 22px | Card amounts, moment headlines |
| `--fs-3xl` | 28px | Statistics |
| `--fs-4xl` | 36px | The largest product heading |

Line heights: `--lh-display` 1.15, `--lh-heading` 1.25, `--lh-ui` 1.45, `--lh-body` 1.65, `--lh-prose` 1.7. Space is `--sp-1` (4px) through `--sp-18` (72px), in steps of 4. Radii are `--r-xs` 4, `--r-sm` 8, `--r-md` 12, `--r-lg` 16, `--r-pill` 999. A 50% radius is a circle and stays `border-radius: 50%`.

Ubuntu (`--font-display`) is for headings, the logo, statistics, and amounts. Lato (`--font-body`) is for body and UI. Raleway (`--font-emphasis`) is for a celebration headline and for a quotation. It is not for buttons, table cells, navigation, or status.

## Motion

Four durations: `--dur-1` 120ms, `--dur-2` 200ms, `--dur-3` 320ms, `--dur-4` 560ms. Easing is `--ease-out`, `--ease-in-out`, or `--ease-in`.

Motion never carries meaning by itself. A change that animates also has text or an icon. `prefers-reduced-motion: reduce` collapses animation and transition to 1ms in `product.css`, stops the skeleton shimmer, the check draw, and the badge entrance, and hides confetti.

## Celebration tiers

A celebration reacts to a transition the API has already reported. It does not write a status and it does not show success before the response.

- **Quiet.** The check drawing on, a badge arriving, a number counting up to a value already on screen. Reduced motion shows the end state at once.
- **Warm.** A toast (`.toast-warm`) with a teal accent bar and one `.voice` sentence under the fact.
- **Moment.** A dialog (`.moment`): accent bar, check, a Raleway headline, the people already on the payload as initials, and a "what happens next" list taken from stages and dates already loaded. One 560ms confetti run in the joy colors. Focus moves to the headline. Escape closes it. It is stored in `localStorage` as `gms.moment.<id>` and does not open again in that browser profile. Reduced motion skips the confetti.

## Voice

Write the sentence a person would say to a colleague. Name the thing and the next step. Prefer "Today" on the funder rail (Spanish: "Hoy"); the route and the identity key stay `Dashboard`, and the applicant rail stays "Dashboard" / "Panel principal".

Every user-facing string goes through the catalogs in `packages/i18n/catalogs/en` and `es`. Leave room for Spanish to run about a third longer. A status is an icon plus a label in both languages. Amounts and states are fine in a celebration. Bank and identity data are not: `last4` and `bankName` appear only where the payee credential already shows them.
