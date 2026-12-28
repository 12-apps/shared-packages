import { getOverlayAlpha, lighten, type Theme } from '@mui/material/styles/index.js';

import { blend, getContrastRatio } from '../../../tokens/color';
import { absoluteInk } from '../../../tokens/ink';

/** WCAG 2.1 AA for text (4.5), plus what `getLuminance`'s three decimals can hide. */
const MIN_CONTRAST = 4.55;
/** MUI's highest elevation, where its white wash is strongest. */
const TOP_ELEVATION = 24;
/** How far one try moves the ink towards white. */
const STEP = 0.02;

/** The lightest dark paper a host may still paint: MUI's own, washed at the top elevation. Ours paint it plain. */
export function lightestPaper(theme: Theme): string {
  return blend(theme.palette.background.paper, absoluteInk(theme).white, Number(getOverlayAlpha(TOP_ELEVATION)));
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
 * for the flat paper; a host's own MUI dialog is lighter by night, and a red that
 * passed on the page read 3.13:1 there (FUT-7907). So on dark it is lifted by the
 * least that reads at AA on that paper, and reads higher on ours. On light it is `error.main`, and
 * so it is where a palette colour cannot be measured (a CSS variable, a name).
 */
export function errorTextInk(theme: Theme): string {
  const { main } = theme.palette.error;
  if (theme.palette.mode !== 'dark') return main;
  try {
    return liftedInk(main, lightestPaper(theme));
  } catch {
    return main;
  }
}
