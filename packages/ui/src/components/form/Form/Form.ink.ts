import { getOverlayAlpha, lighten, type Theme } from '@mui/material/styles/index.js';

import { blend, getContrastRatio } from '../../../tokens/color';
import { absoluteInk } from '../../../tokens/ink';

/** WCAG 2.1 AA for text (4.5), plus what `getLuminance`'s three decimals can hide. */
const MIN_CONTRAST = 4.55;
/** The elevation MUI draws a dialog at: the lightest paper a host may still paint under a dark form. */
const DIALOG_ELEVATION = 24;
/** How far one try moves the ink towards white. */
const STEP = 0.02;

/** Dark paper under MUI's white elevation overlay, as a host's own MUI dialog paints it. Ours paint it plain. */
export function dialogPaper(theme: Theme): string {
  return blend(theme.palette.background.paper, absoluteInk(theme).white, Number(getOverlayAlpha(DIALOG_ELEVATION)));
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
 * for the flat paper; on the dark theme a dialog's paper is lighter, and a red
 * that passed on the page read 3.13:1 there (FUT-7907). So on dark it is lifted
 * by the least that reads at AA on the dialog. On light it is `error.main`, and
 * so it is where a palette colour cannot be measured (a CSS variable, a name).
 */
export function errorTextInk(theme: Theme): string {
  const { main } = theme.palette.error;
  if (theme.palette.mode !== 'dark') return main;
  try {
    return liftedInk(main, dialogPaper(theme));
  } catch {
    return main;
  }
}
