import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import type * as React from 'react';

import { heldColors } from './Button.held.colors';
import { pageAround } from '../../../tokens/page-around';
import { rem } from '../../../tokens/relative';

export { heldColors } from './Button.held.colors';
export type { HeldColors, HeldTokens } from './Button.held.colors';

/** The held look as an inline style, for a button whose `sx` the caller cannot set. */
export function heldButtonStyle(theme: Theme): React.CSSProperties {
  return { ...heldColors(theme), boxShadow: 'none' };
}

/**
 * The keyboard ring of a focusable button that will not act: MUI draws none
 * but its ripple, which is no cue at all on a button that does nothing. Two
 * tones, so it reads on any page, light or dark: an ink ring 2 px out, in a
 * halo of the page surface, both the page's own inside a filled Card too.
 */
export function heldFocusRing(theme: Theme): CSSObject {
  const { palette } = pageAround(theme) ?? theme;
  const ring: CSSObject = {
    outline: `${rem(theme, 2)} solid ${palette.text.primary}`,
    outlineOffset: rem(theme, 2),
    boxShadow: `0 0 0 ${rem(theme, 6)} ${palette.background.paper}`,
    // The button eases `all` its properties; a focus ring that fades in reads
    // as late, so the ring appears at once.
    transition: 'none',
  };
  return { '&&:focus-visible': ring, '&&.Mui-focusVisible': ring };
}

/** The held submit's styles: the held look, unchanged under the pointer, and the ring. */
export function buttonHeldStyles(theme: Theme): CSSObject {
  // A gradient is an image, which paints over the held grey; its hover filter would lift the grey.
  const look = { ...heldColors(theme), backgroundImage: 'none', filter: 'none', borderColor: 'transparent', boxShadow: 'none', cursor: 'default' };
  return { '&&': look, '&&:hover': look, ...heldFocusRing(theme) };
}
