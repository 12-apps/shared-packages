import { chosenSx, paintSx } from './ToggleGroup.chosen';
import { framedRestSx } from './ToggleGroup.framed';
import type { ToggleGroupTint } from './ToggleGroup.types';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { tintOf } from '../../../tokens/tint';

/**
 * The value `ToggleGroup`'s `selection` takes for outlined options. Each is
 * lined in the divider on the paper, washed under a hovering pointer as the
 * framed look's parts are. A label folds as a filled option's does: between
 * words, never inside one. The chosen one is a wash of the colour with its line
 * and its dark step, held at the theme's text contrast on that wash.
 * `!important` meets MUI's own `border-left` between two parts.
 */
export const tinted: ToggleGroupTint = (theme, palette) => {
  const { main } = palette;
  const colours = tintOf(theme, palette);
  return {
    ...framedRestSx(colours),
    border: `${FIELD_BORDER_WIDTH}px solid ${theme.palette.divider} !important`,
    ...chosenSx(theme, colours.ring, { ...paintSx(colours.chosen), borderColor: `${main} !important` }),
    '&.Mui-disabled': { color: colours.off.ink },
    '&.Mui-selected.Mui-disabled': paintSx(colours.chosenOff),
  };
};
