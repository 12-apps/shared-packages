import type { CSSObject, Theme } from '@mui/material/styles';

import { disabledGround, gradientStops, INPUT_GRADIENT } from './Input.metrics';

import { disabledFieldTints } from '../../../tokens/disabled-field';
import { fillOf } from '../../../tokens/painted-ground';
import { roleGradient } from '../../../tokens/role-paint';

type FieldTint = 'rest' | 'hover' | 'focused';

/** The tint of a disabled gradient field ({@link disabledGround}). Written after the tint of every other state, and in the same box: the `background` shorthand would paint it under the border too. */
export const disabledGradient = (theme: Theme): CSSObject => ({
  '&.Mui-disabled': { backgroundImage: roleGradient(INPUT_GRADIENT.angleDeg, ...disabledFieldTints(theme, disabledGround(theme, 'gradient'))), backgroundClip: 'padding-box' },
});

/** The 135° fill between the two brand hues, in one state. */
export const gradientFill = (theme: Theme, state: FieldTint, share?: number): string => roleGradient(INPUT_GRADIENT.angleDeg, ...gradientStops(theme, state, share));

/** What a `gradient` field paints otherwise on a paper: its ring stays behind, unseen, and its fill deepens less. */
export const gradientOnPaper = (theme: Theme): CSSObject => ({
  isolation: 'auto',
  '&:hover': { backgroundImage: gradientFill(theme, 'hover', INPUT_GRADIENT.fillOnPaper.hover), backgroundClip: 'padding-box' },
  '&.Mui-focused': { backgroundImage: gradientFill(theme, 'focused', INPUT_GRADIENT.fillOnPaper.focused), backgroundClip: 'padding-box' },
  ...disabledGradient(theme),
});

/** The ring of a focused `gradient` field, a darker shade. On a dark page that alone would near the page, so the fill lies over it. */
export const focusedRing = (theme: Theme): string => {
  const { mode, primary, secondary } = theme.palette;
  const ring = roleGradient(INPUT_GRADIENT.angleDeg, primary.dark, secondary.dark);
  return mode === 'dark' && !fillOf(theme) ? `${gradientFill(theme, 'focused')}, ${ring}` : ring;
};
