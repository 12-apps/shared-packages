import { getOverlayAlpha, lighten, type Theme } from '@mui/material/styles/index.js';

import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { holdContrast, worstRatio } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { surfaceAround } from '../../../tokens/page-around';
import { onGrounds, roleInk } from '../../../tokens/palette-role';

/** The elevation MUI draws a dialog at: the lightest paper a dark form sits on. */
const DIALOG_ELEVATION = 24;
/** How far one try moves the ink towards white. */
const STEP = 0.02;

/** Dark paper under MUI's white elevation overlay, as a dialog paints it. */
export function dialogPaper(theme: Theme): string {
  return blend(theme.palette.background.paper, absoluteInk(theme).white, Number(getOverlayAlpha(DIALOG_ELEVATION)));
}

/** `ink`, moved towards white by the least that reads at `min` on `ground`. Throws on a colour it cannot read. */
function liftedInk(ink: string, ground: string, min: number): string {
  for (let lift = 0; lift < 1; lift += STEP) {
    const lifted = lift === 0 ? ink : lighten(ink, lift);
    if (worstRatio(lifted, [ground], min) >= min) return lifted;
  }
  return lighten(ink, 1);
}

/**
 * The `error` hue as a form's label and message write it. `error.main` is tuned
 * for the flat paper; on the dark theme a dialog's paper is lighter, and a red
 * that passed on the page read 3.13:1 there (FUT-7907). So on dark it is lifted
 * by the least that reads at the theme's `contrast.text` on the dialog. On light it is `error.main`, and
 * so it is where a palette colour cannot be measured (a CSS variable, a name).
 * On the grounds a theme states (a gradient Card's stops) it is held there, and on dark so it is on a filled Box.
 */
export function errorTextInk(theme: Theme): string {
  const held = onGrounds(theme);
  if (held.heldOn) return roleInk(held, held.palette.error);
  const { main } = theme.palette.error;
  if (theme.palette.mode !== 'dark') return main;
  try {
    const around = surfaceAround(theme);
    if (around) return holdContrast(main, around.grounds, themeContrast(theme).text, absoluteInk(theme));
    return liftedInk(main, dialogPaper(theme), themeContrast(theme).text);
  } catch {
    return main;
  }
}
