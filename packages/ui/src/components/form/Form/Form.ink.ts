import { lighten, type Theme } from '@mui/material/styles/index.js';

import { blend, getContrastRatio } from '../../../tokens/color';
import { absoluteInk } from '../../../tokens/ink';
import { CARD_DARK_LIFT } from '../../../utils/raised-paper';

/** WCAG 2.1 AA for text (4.5), plus what `getLuminance`'s three decimals can hide. */
const MIN_CONTRAST = 4.55;
/** How far one try moves the ink towards white. */
const STEP = 0.02;

/** The lightest paper a dark form sits on: a card's, under MUI's wash. A dialog or a sheet paints the plain one. */
export function cardPaper(theme: Theme): string {
  return blend(theme.palette.background.paper, absoluteInk(theme).white, CARD_DARK_LIFT);
}

/** `ink`, moved towards white by the least that reads on `ground`. Throws on a colour it cannot read. */
function liftedInk(ink: string, ground: string): string {
  for (let lift = 0; lift < 1; lift += STEP) {
    const lifted = lift === 0 ? ink : lighten(ink, lift);
    if (getContrastRatio(lifted, ground) >= MIN_CONTRAST) return lifted;
  }
  return lighten(ink, 1);
}

/**
 * The `error` hue as a form's label and message write it. `error.main` is tuned
 * for the flat paper, and a dark card's is lighter (FUT-7907). So on dark it is
 * lifted by the least that reads at AA on the card. On light it is `error.main`, and
 * so it is where a palette colour cannot be measured (a CSS variable, a name).
 */
export function errorTextInk(theme: Theme): string {
  const { main } = theme.palette.error;
  if (theme.palette.mode !== 'dark') return main;
  try {
    return liftedInk(main, cardPaper(theme));
  } catch {
    return main;
  }
}
