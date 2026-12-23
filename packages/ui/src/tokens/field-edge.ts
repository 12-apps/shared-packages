import type { Theme } from '@mui/material/styles/index.js';

import { themeContrast } from './contrast';
import { controlEdge, keptEdge, paperEdge, resolveFieldEdgeOnAll } from './field-edge.core';

/**
 * THE EDGE THAT TELLS YOU WHERE A FIELD IS.
 *
 * Every outlined control in this package drew its resting border from
 * `alpha(theme.palette.divider, 0.23)` — or 0.2, or 0.18, or 0.42 for the
 * underline. On the MUI default theme that expression is harmless, and that is
 * exactly why it survived: MUI's own light `divider` is `rgba(0, 0, 0, 0.12)`,
 * and `alpha()` REPLACES the alpha channel rather than multiplying it, so
 * `alpha(divider, 0.23)` resolves to `rgba(0, 0, 0, 0.23)` — byte for byte the
 * border MUI's own `OutlinedInput` ships. The line reads like a restatement of
 * the default because, against the default, it is one.
 *
 * Give it a theme whose `divider` is an OPAQUE hex and the same expression
 * collapses. A themed divider is already a hairline — a pale warm cream, a pale
 * green-grey — chosen to separate two rows INSIDE a card. Fading that to 23%
 * over the card it sits on leaves a border the same colour as the card:
 *
 * | theme                          | resolved border | ratio |
 * |--------------------------------|-----------------|-------|
 * | MUI default (`rgba(0,0,0,.12)`)| `#C4C4C4`       | 1.74:1|
 * | a warm hairline `#EBD9C7`      | `#FAF6F2`       | 1.08:1|
 * | a cool hairline `#D7DDD5`      | `#EDF0EC`       | 1.06:1|
 *
 * 1.06:1 is not a faint border, it is no border: the field is invisible until
 * you click into it. Both failing rows are real adopter themes, and neither
 * adopter did anything wrong — they set `palette.divider`, which is what a theme
 * is for.
 *
 * **So the fault is using `divider` for this at all**, not the alpha on top of
 * it. Even at FULL strength those hairlines are 1.26:1 and 1.27:1 against their
 * own paper. A row separator and a control boundary are different jobs with
 * different floors, and only one of them has a number in the spec.
 *
 * ## The floor, and why it is measured rather than picked
 *
 * WCAG 2.1 SC 1.4.11 (Non-text Contrast) puts a control's own boundary at 3:1, and a theme
 * states its own number as `contrast.nonText`. A hex cannot satisfy that on its own, because the
 * ratio is a fact about a PAIR — the same border is fine on white and gone on a
 * dark card. So {@link fieldEdge} takes the theme's hairline as a SEED and walks
 * it away from the surface until it clears, which means:
 *
 *  - a theme whose divider already clears keeps its own colour, untouched;
 *  - one that does not gets the nearest tone of ITS OWN hairline that does, so
 *    the border still looks like the theme's, just visible;
 *  - dark mode needs no second table — the walk lightens on a dark surface for
 *    the same reason it darkens on a light one.
 *
 * This is the argument `readableInk` makes for text in `@12-apps/app-shell`,
 * applied to the boundary rather than the ink. It is not imported from there:
 * that package depends on THIS one, so the edge would be a cycle.
 *
 * ## What this does NOT touch
 *
 * Hover and focus, which every control already draws in `primary.main` — a
 * corrected brand colour that clears the floor by construction. The resting
 * state was the only one you could not see, and it is the one that matters,
 * because it is the state a field is in before anyone has found it.
 *
 * ## Where the walk itself lives
 *
 * `./field-edge.core.ts`, over two colour strings and this package's own
 * colour arithmetic. The native `Input` and `Select` draw the same border and
 * have neither a MUI `Theme` to pass nor `@mui/material/styles` to import, so
 * the algorithm sits one file below this one and both renderers call it. This
 * file is the MUI-typed door onto it, and the argument above.
 */

/**
 * The resting boundary for a form control on `surface`.
 *
 * `surface` defaults to `background.paper` because that is what a field sits on
 * in the overwhelming majority of cases — a dialog, a card, a form panel. A
 * control on a deliberately different ground (a tinted strip, a glass pane over
 * a photo) should pass the ground it is actually on; the answer is only as good
 * as the pair it is given.
 */
export function fieldEdge(theme: Theme, surface?: string): string {
  const { nonText } = themeContrast(theme);
  return surface ? paperEdge(theme, nonText, surface) : controlEdge(theme, nonText);
}

/**
 * The resting boundary for a control that sits on the card OR on the page:
 * `contrast.nonText` or more against both `background.paper` and `background.default`
 * (FUT-6181). A setting's switch is the case — `SettingToggle`'s `card` draws
 * on paper, its `row` has no surface and draws on whatever is behind it, most
 * often the page. A host that paints its page outside the palette states that
 * colour as `theme.uiSurfaces.page`, and it is measured too. Where the page is
 * the paper, this is {@link fieldEdge}.
 */
export function groundFieldEdge(theme: Theme): string {
  const { nonText } = themeContrast(theme);
  const edge = resolveFieldEdgeOnAll(theme.palette.divider, [
    theme.palette.background.paper,
    theme.palette.background.default,
    theme.uiSurfaces?.page ?? theme.palette.background.default,
  ], nonText);
  return keptEdge(theme, edge, nonText);
}
