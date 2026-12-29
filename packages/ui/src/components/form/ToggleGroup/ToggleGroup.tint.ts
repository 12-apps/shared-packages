import { alpha } from '@mui/material/styles/index.js';

import { chosenSx } from './ToggleGroup.chosen';
import { framedRestSx } from './ToggleGroup.framed';
import { TINT_ALPHA } from './ToggleGroup.metrics';
import type { ToggleGroupTint } from './ToggleGroup.types';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { inkFor } from '../../../tokens/ink-for';

/**
 * The value `ToggleGroup`'s `selection` takes for outlined options. Each is
 * lined in the divider on the paper, its label on one line, cut at its end when
 * it does not fit, washed under a hovering pointer as the framed look's parts
 * are. The chosen one is a wash of the colour with its line and its dark step,
 * held at the theme's text contrast on that wash. `!important` meets MUI's own
 * `border-left` between two parts.
 */
export const tinted: ToggleGroupTint = (theme, { main, dark }) => {
  const wash = alpha(main, TINT_ALPHA);
  return {
    ...framedRestSx(theme),
    border: `${FIELD_BORDER_WIDTH}px solid ${theme.palette.divider} !important`,
    minWidth: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    justifyContent: 'safe center',
    ...chosenSx(theme, main, {
      backgroundColor: wash,
      borderColor: `${main} !important`,
      color: inkFor(theme, { ink: dark, on: [wash] }),
    }),
  };
};
