import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { heldFocusRing } from './Button.held';

/**
 * EVERY VARIANT BUT THE GLASS ONE DRAWS A KEYBOARD RING (FUT-5521, FUT-6374);
 * a glass one does only on a stated `ground` (`buttonGroundRing`).
 *
 * MUI's ButtonBase sets `outline: 0`, and an `outline`, `text` or `ghost` button
 * has no fill whose change could say where focus is: all it had was the faint
 * focus pulsate, which is no cue at all with `ripple={false}`. They take the
 * same two-tone ring a held button draws (an ink ring in a halo of the page
 * surface), so it reads on any ground, light or dark, and on any brand colour.
 * `:focus-visible` only, so a mouse click leaves nothing behind.
 *
 * A `solid` button draws it too. Its only focus cue was the pulsate, painted in
 * the label's own `currentColor` over the fill, so it washed the fill toward the
 * label: white 20 px ink on rgb(212, 43, 31) fell from 5.04:1 to 3.26:1 (3.69:1
 * at the pulsate's faintest), under the 4.5:1 a label needs. So a solid button
 * rings instead, and drops the pulsate (`focusRipple` off, see
 * `focusRippleFor`); its press ripple is unchanged. A `gradient` button had the
 * same fault, worse (about 4.1:1 down to 2.74:1), and takes the same cure.
 */
const RINGED_VARIANTS: ReadonlySet<string> = new Set(['solid', 'gradient', 'outline', 'text', 'ghost']);

/**
 * Whether MUI paints its focus pulsate. Never on a filled (`solid` or
 * `gradient`) button: the pulsate lightens the fill under its label (above), and
 * the ring is the cue there.
 */
const UNPULSED_VARIANTS: ReadonlySet<string> = new Set(['solid', 'gradient']);

/**
 * Nor on a button told its `ground` (FUT-7256): the pulsate is a wash of the
 * label's own ink, over a ground the label was only just held on. It rings
 * instead, a `glass` one included (`buttonGroundRing`).
 */
export const focusRippleFor = (variant: string | undefined, grounded = false): boolean =>
  !grounded && !UNPULSED_VARIANTS.has(variant ?? 'solid');

/** The keyboard ring a variant draws, or nothing for one that keeps its own look. */
export const focusRingStyles = (theme: Theme, variant: string | undefined): CSSObject =>
  RINGED_VARIANTS.has(variant ?? '') ? heldFocusRing(theme) : {};
