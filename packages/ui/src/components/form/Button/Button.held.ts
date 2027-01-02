import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import type * as React from 'react';

import { heldColors } from './Button.held.colors';
import { rem } from '../../../tokens/relative';

export { HELD_LABEL_MIN_CONTRAST, heldColors } from './Button.held.colors';
export type { HeldColors, HeldTokens } from './Button.held.colors';

/** The held look as an inline style, for a button whose `sx` the caller cannot set. */
export function heldButtonStyle(theme: Theme): React.CSSProperties {
  return { ...heldColors(theme), boxShadow: 'none' };
}

/**
 * The keyboard ring of a focusable button that will not act: MUI draws none
 * but its ripple, which is no cue at all on a button that does nothing. Two
 * tones, so it reads on any page, light or dark: an ink ring 2 px out, in a
 * halo of the page surface, or of `halo`: the ground the button is told it
 * sits on (`ground`, FUT-7256).
 */
export function heldFocusRing(theme: Theme, halo: string = theme.palette.background.paper): CSSObject {
  const ring: CSSObject = {
    outline: `${rem(theme, 2)} solid ${theme.palette.text.primary}`,
    outlineOffset: rem(theme, 2),
    boxShadow: `0 0 0 ${rem(theme, 6)} ${halo}`,
    // The button eases `all` its properties; a focus ring that fades in reads
    // as late, so the ring appears at once.
    transition: 'none',
  };
  return { '&&:focus-visible': ring, '&&.Mui-focusVisible': ring };
}

/** The held submit's styles: the held look, unchanged under the pointer, and the ring. */
export function buttonHeldStyles(theme: Theme): CSSObject {
  const look = { ...heldColors(theme), borderColor: 'transparent', boxShadow: 'none', outline: 'none', cursor: 'default' };
  return { '&&': look, '&&:hover': look, ...heldFocusRing(theme) };
}
