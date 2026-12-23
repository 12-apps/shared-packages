import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { rem } from '../../../tokens/relative';
import { CHECK_MARK, METRICS } from './CategorySelect.metrics';

// The marks a row is chosen with, split out of `./CategorySelect.styles` at its 400-line cap.

/** The tri-state checkbox: unchecked, checked, or the partial bar. */
export const checkboxSx = (theme: Theme, state: 'off' | 'partial' | 'on'): CSSObject => ({
  width: rem(theme, METRICS.boxSizePx),
  height: rem(theme, METRICS.boxSizePx),
  flex: '0 0 auto',
  border: `${rem(theme, CHECK_MARK.borderWidth)} solid ${state === 'off' ? theme.palette.divider : theme.palette.primary.main}`,
  borderRadius: rem(theme, CHECK_MARK.radius),
  background: state === 'off' ? theme.palette.background.paper : theme.palette.primary.main,
  display: 'grid',
  placeItems: 'center',
  transition: 'background .1s, border-color .1s',
  '& svg': {
    width: rem(theme, CHECK_MARK.iconSize),
    height: rem(theme, CHECK_MARK.iconSize),
    color: theme.palette.primary.contrastText,
  },
});

/** The partial bar drawn inside a half-selected checkbox. */
export const checkboxBarSx = (theme: Theme): CSSObject => ({
  width: rem(theme, CHECK_MARK.barWidth),
  height: rem(theme, CHECK_MARK.barHeight),
  background: theme.palette.primary.contrastText,
  borderRadius: rem(theme, CHECK_MARK.barRadius),
});

export const radioSx = (theme: Theme, on: boolean): CSSObject => ({
  width: rem(theme, METRICS.boxSizePx),
  height: rem(theme, METRICS.boxSizePx),
  flex: '0 0 auto',
  borderRadius: '50%',
  background: theme.palette.background.paper,
  border: on
    ? `${rem(theme, CHECK_MARK.radioOnBorderWidth)} solid ${theme.palette.primary.main}`
    : `${rem(theme, CHECK_MARK.borderWidth)} solid ${theme.palette.divider}`,
  boxSizing: 'border-box',
});
