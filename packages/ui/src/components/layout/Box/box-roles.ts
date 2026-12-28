import type { SxProps, Theme } from '@mui/material/styles/index.js';

import type { BoxBaseProps } from './Box.base';
import { BOX_TRANSITION } from './Box.metrics';
import { softSignal, surfaces, type SoftSignal } from '../../../tokens/surfaces';

/**
 * WHAT ONLY THE HOST'S MUI THEME CAN ANSWER, for the web `Box`: the soft
 * ground a host states (`theme.uiSoftSignal`), the edge it states for a card
 * on its sunken ground (`theme.uiSurfaces.borderOnSunken`), and the named
 * transition, which is CSS's alone. `box-colors.ts` resolves the defaults for
 * both renderers; these are written after it, so a host's value wins.
 */

/** The signal behind each soft ground; `danger` is the theme's `error`. */
const SOFT_GROUND: Partial<Record<NonNullable<BoxBaseProps['bg']>, SoftSignal>> = {
  'soft-success': 'success',
  'soft-warning': 'warning',
  'soft-danger': 'error',
  'soft-info': 'info',
};

/** Motion only for a reader who has not asked for less: with less, the end state is drawn at once. */
const MOTION = '@media (prefers-reduced-motion: no-preference)';

/** A soft ground as `softSignal` answers it; a `tint` still wins, as over every `bg`. */
function softGroundSx({ bg, tint }: BoxBaseProps, theme: Theme): SxProps<Theme>[] {
  const signal = bg === undefined || tint !== undefined ? undefined : SOFT_GROUND[bg];
  return signal === undefined ? [] : [{ backgroundColor: softSignal(theme, signal) }];
}

/** `borderColor="on-sunken"` under `bordered`: the host's edge, the divider when it states none. */
function onSunkenSx({ bordered, borderColor }: BoxBaseProps, theme: Theme): SxProps<Theme>[] {
  return bordered && borderColor === 'on-sunken' ? [{ borderColor: surfaces(theme).borderOnSunken }] : [];
}

/** `transition`: the named properties, eased over one duration. */
function transitionSx(transition: BoxBaseProps['transition']): SxProps<Theme>[] {
  if (transition === undefined) return [];
  const { durationMs, properties } = BOX_TRANSITION;
  return [{ [MOTION]: { transition: properties[transition].map((property) => `${property} ${durationMs}ms ease`).join(', ') } }];
}

export function roleSx(props: BoxBaseProps, theme: Theme): SxProps<Theme>[] {
  return [...softGroundSx(props, theme), ...onSunkenSx(props, theme), ...transitionSx(props.transition)];
}
