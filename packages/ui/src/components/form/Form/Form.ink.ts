import { getOverlayAlpha, lighten, type Theme } from '@mui/material/styles/index.js';

import { blend, getContrastRatio } from '../../../tokens/color';
import { absoluteInk } from '../../../tokens/ink';

/** WCAG 2.1 AA for text under 18 px. */
const AA_TEXT = 4.5;
/** The elevation MUI draws a dialog at: the lightest paper a dark form sits on. */
const DIALOG_ELEVATION = 24;
/** How far one try moves the ink towards white. */
const STEP = 0.02;

/** Dark paper under MUI's white elevation overlay, as a dialog paints it. */
export function dialogPaper(theme: Theme): string {
  return blend(theme.palette.background.paper, absoluteInk(theme).white, Number(getOverlayAlpha(DIALOG_ELEVATION)));
}

/**
 * The `error` hue as a form's label and message write it. `error.main` is tuned
 * for the flat paper; on the dark theme a dialog's paper is lighter, and a red
 * that passed on the page read 3.13:1 there (FUT-7907). So on dark it is lifted
 * by the least that reads at AA on the dialog. On light it is `error.main`.
 */
export function errorTextInk(theme: Theme): string {
  const { main } = theme.palette.error;
  if (theme.palette.mode !== 'dark') return main;
  const ground = dialogPaper(theme);
  for (let lift = 0; lift < 1; lift += STEP) {
    const ink = lift === 0 ? main : lighten(main, lift);
    if (getContrastRatio(ink, ground) >= AA_TEXT) return ink;
  }
  return lighten(main, 1);
}
