import type { Theme } from '@mui/material/styles/index.js';

import { rem } from '../../../tokens/relative';
import type { UiTheme } from '../../../tokens/theme';
import { markHere } from '../../../tokens/words-on-fill';
import type { BoxHalo } from '../Box/box-halo';

type CardLook = Record<string, unknown>;

/** The shadow a card has under its ring: what its look states, else the one MUI's `Paper` gives it. */
const ownShadow = ({ boxShadow = 'var(--Paper-shadow)' }: CardLook): string | undefined =>
  boxShadow === 'none' ? undefined : String(boxShadow);

/**
 * `look` with a `halo` on it: the ring, over the card's own shadow, and the
 * border in the ring's colour, whatever drew it (the variant, a dashed border,
 * an accent's edge) and at the width that one gave it. A hover changes neither:
 * the ring says something waits, with the pointer over the card too.
 */
export function withHalo(look: CardLook, { color, sx }: BoxHalo, theme: Theme, uiTheme: UiTheme): CardLook {
  const edge = markHere(theme, uiTheme.palette[color]);
  const drawn = { ...sx?.(uiTheme, (px) => rem(theme, px), ownShadow(look)), borderColor: edge };
  // Written apart from `borderColor`: an accent writes its edge after it.
  return { ...look, ...drawn, borderLeftColor: edge, '&:hover': { ...(look['&:hover'] as CardLook), ...drawn } };
}
