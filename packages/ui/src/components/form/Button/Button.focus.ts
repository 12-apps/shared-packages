import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { heldFocusRing } from './Button.held';

/**
 * EVERY VARIANT DRAWS A KEYBOARD RING (FUT-5521, FUT-6374), the glass one too
 * (FUT-8231); on a stated `ground` its halo is the ground's (`buttonGroundRing`).
 *
 * MUI's ButtonBase sets `outline: 0`, and an `outline`, `text` or `ghost` button
 * has no fill whose change could say where focus is. They take the same two-tone ring a held button draws (an ink ring in a halo of the page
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
 *
 * So do `outline`, `text` and `ghost`: the pulsate washed the ground under
 * their label the same way (a dark theme's outline label fell to 3.92:1), and
 * next to the ring it said nothing more. `glass` kept the pulsate alone until
 * FUT-8231, which lowered its label and left nothing to see where it is faint.
 */
const RINGED_VARIANTS: ReadonlySet<string> = new Set(['solid', 'gradient', 'outline', 'text', 'ghost', 'glass']);

/**
 * Whether MUI paints its focus pulsate. Never on a variant that rings: the
 * ring is the cue there, and the pulsate only moves what is under the label
 * toward the label's colour (above).
 *
 * Nor on a button told its `ground` (FUT-7256):
 * the pulsate is a wash of the label's own ink, over a ground the label was only
 * just held on. It rings instead (`buttonGroundRing`).
 */
export const focusRippleFor = (variant: string | undefined, onGround?: object): boolean => !onGround && !RINGED_VARIANTS.has(variant ?? 'solid');

/** The keyboard ring a variant draws, or nothing for one that keeps its own look. */
export const focusRingStyles = (theme: Theme, variant: string | undefined): CSSObject =>
  RINGED_VARIANTS.has(variant ?? '') ? heldFocusRing(theme) : {};
