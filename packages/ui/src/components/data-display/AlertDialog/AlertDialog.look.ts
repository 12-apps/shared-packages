import { alpha, type Theme } from '@mui/material/styles/index.js';

import type { AlertDialogProps } from './AlertDialog.types';
import { ALERT_DIALOG_CLOSE, ALERT_DIALOG_FOOT, ALERT_DIALOG_PAPER } from './AlertDialog.metrics';
import { blend, rgbValues } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { disabledInk } from '../../../tokens/disabled-ink';
import { absoluteInk, neutralTones } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { exactRatio, heldText, inkOn, stepUntilHeld } from '../../form/Button/Button.hover';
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

/** `text.secondary` on the dialog's own paper, held there at the theme's number (FUT-7781). */
export const dialogWordsInk = (theme: Theme, variant: Variant): string =>
  heldText(theme.palette.text.secondary, () => paperGrounds(theme, variant), absoluteInk(theme), resolveContrast(theme.contrast).text);

/**
 * The two action buttons while they are off, in the range the theme declares for a disabled label: on MUI's disabled fill
 * and on the bare paper. A destructive dialog's paper is its own tint, any other the theme's, whatever `Box` it was opened from.
 */
export function dialogOffInks(theme: Theme, variant: Variant) {
  const on = variant === 'destructive' ? paperGrounds(theme, variant) : [theme.palette.background.paper];
  return {
    '& > .MuiButton-contained.Mui-disabled': { color: disabledInk(theme, { filled: true, on }) },
    '& > .MuiButton-outlined.Mui-disabled': { color: disabledInk(theme, { on }) },
  };
}

/** The lowest ratio the X makes over the paper, under its hover wash, and under its own focus ripple on top. */
const worstClose = (theme: Theme, grounds: readonly string[]) => (ink: string): number => {
  const { active, hoverOpacity } = theme.palette.action;
  const painted = grounds.flatMap((paper) => {
    const hovered = inkOn(alpha(active, hoverOpacity), paper);
    return [paper, hovered, blend(hovered, ink, ALERT_DIALOG_CLOSE.focusRippleAlpha)];
  });
  return Math.min(...painted.map((ground) => exactRatio(rgbValues(ink), rgbValues(ground))));
};

/** The X's muted grey, held at the theme's number for a mark at rest, hovered and focused (FUT-7781). */
export function dialogCloseInk(theme: Theme, variant: Variant): string {
  const { muted } = neutralTones(theme);
  try {
    return stepUntilHeld(muted, worstClose(theme, paperGrounds(theme, variant)), resolveContrast(theme.contrast).nonText, absoluteInk(theme));
  } catch {
    return muted;
  }
}

/**
 * At the foot of its place: the paper across it, its content no wider than the
 * measure, and, in a `container`, the dialog and its veil held to that element.
 */
export function footStyle(theme: Theme, contentMaxWidth?: number, held?: boolean) {
  const radius = theme.spacing(ALERT_DIALOG_PAPER.radiusUnits);
  const measure =
    contentMaxWidth === undefined ? null : `max(0px, (100% - ${rem(theme, contentMaxWidth)}) / 2)`;
  return {
    ...(held && { position: 'absolute' as const, '& .MuiBackdrop-root': { position: 'absolute' as const } }),
    '& .MuiDialog-container': { alignItems: 'flex-end' },
    '& .MuiDialog-paper': {
      margin: 0,
      width: '100%',
      maxWidth: 'none',
      borderRadius: `${radius} ${radius} 0 0`,
      ...(measure !== null && { paddingLeft: measure, paddingRight: measure }),
      paddingBottom: theme.spacing(ALERT_DIALOG_FOOT.bottomUnits),
    },
  };
}
