import { alpha, type Theme } from '@mui/material/styles/index.js';

import type { AlertDialogProps } from './AlertDialog.types';
import { ALERT_DIALOG_CLOSE, ALERT_DIALOG_PAPER } from './AlertDialog.metrics';
import { blend, rgbValues } from '../../../tokens/color';
import { absoluteInk, neutralTones } from '../../../tokens/ink';
import { BOUNDARY_MIN_CONTRAST, exactRatio, heldText, inkOn, stepUntilHeld } from '../../form/Button/Button.hover';
import { dialogPaper } from '../../../tokens/dialog-paper';

type Variant = AlertDialogProps['variant'];

/**
 * The paper as each variant paints it: the error's tint, or MUI's white
 * elevation overlay in a dark theme. None for `glass`, whose ground is whatever
 * page is behind it: its inks stay as the palette gives them.
 */
function paperGrounds(theme: Theme, variant: Variant): string[] {
  const { background, error, mode } = theme.palette;
  if (variant === 'glass') return [];
  if (variant === 'destructive') return [blend(background.paper, error.main, ALERT_DIALOG_PAPER.destructiveTintAlpha)];
  return [mode === 'dark' ? dialogPaper(theme) : background.paper];
}

/** `text.secondary` on the dialog's own paper, held at 4.5:1 there (FUT-7781). */
export const dialogWordsInk = (theme: Theme, variant: Variant): string =>
  heldText(theme.palette.text.secondary, () => paperGrounds(theme, variant), absoluteInk(theme));

/** The lowest ratio the X makes over the paper, under its hover wash, and under its own focus ripple on top. */
const worstClose = (theme: Theme, grounds: readonly string[]) => (ink: string): number => {
  const { active, hoverOpacity } = theme.palette.action;
  const painted = grounds.flatMap((paper) => {
    const hovered = inkOn(alpha(active, hoverOpacity), paper);
    return [paper, hovered, blend(hovered, ink, ALERT_DIALOG_CLOSE.focusRippleAlpha)];
  });
  return Math.min(...painted.map((ground) => exactRatio(rgbValues(ink), rgbValues(ground))));
};

/** The X's muted grey, held at 3:1 at rest, hovered and focused (FUT-7781). */
export function dialogCloseInk(theme: Theme, variant: Variant): string {
  const { muted } = neutralTones(theme);
  try {
    return stepUntilHeld(muted, worstClose(theme, paperGrounds(theme, variant)), BOUNDARY_MIN_CONTRAST, absoluteInk(theme));
  } catch {
    return muted;
  }
}
