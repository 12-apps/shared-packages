import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { UNDERLINE_COLOR } from './Input.metrics';
import { activeEdge, errorEdge } from './Input.styles';

import { type DisabledGround, disabledFieldInk } from '../../../tokens/disabled-field';
import { edgeOnPaint, fillOf } from '../../../tokens/painted-ground';

interface FilledGround {
  /** What the field paints in each state. */
  tints: (state: 'rest' | 'hover' | 'focused') => readonly string[];
  disabled: DisabledGround;
}

/**
 * The underline of a `filled` field inside a filled `Box`, between the fill and the tint of the field, where MUI's grey and
 * the primary can vanish (FUT-8240). MUI writes it anywhere else.
 */
export const underlineStyles = (theme: Theme, { tints, disabled }: FilledGround): CSSObject => {
  if (!fillOf(theme)) return {};
  const line = UNDERLINE_COLOR[theme.palette.mode];
  const error = errorEdge(theme, [(['rest', 'hover', 'focused'] as const).flatMap(tints)]);
  return {
    '&::before': { borderBottomColor: edgeOnPaint(theme, line, [tints('rest')]) },
    '&:hover:not(.Mui-disabled, .Mui-error)::before': { borderBottomColor: edgeOnPaint(theme, theme.palette.text.primary, [tints('hover')]) },
    '&::after': { borderBottomColor: activeEdge(theme, [tints('focused')]) },
    '&.Mui-error::before, &.Mui-error::after': { borderBottomColor: error },
    '&.Mui-disabled::before': { borderBottomColor: disabledFieldInk(theme, line, disabled, { as: 'nonText', straddles: true }) },
  };
};
