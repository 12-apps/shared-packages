import { TINT_ALPHA } from './ToggleGroup.metrics';
import type { ToggleGroupTint } from './ToggleGroup.types.native';
import { alpha } from '../../../tokens/color';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { inkFor } from '../../../tokens/ink-for';

/** The native `tinted`, over the grouped paint: the web's outlined options and washed choice. */
export const tinted: ToggleGroupTint = (paint, theme, fill) => {
  const { paper } = theme.palette.background;
  const wash = alpha(fill.main, TINT_ALPHA);
  const ink = inkFor(theme, { ink: fill.dark, on: [wash] });
  return {
    ...paint,
    labelLines: 1,
    part: (chosen, disabled, first, previousChosen) => ({
      ...paint.part(chosen, disabled, first, previousChosen),
      minWidth: 0,
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: chosen ? fill.main : theme.palette.divider,
      backgroundColor: chosen ? wash : paper,
    }),
    label: (chosen, disabled) => ({ ...paint.label(chosen, disabled), ...(chosen ? { color: ink } : {}) }),
  };
};
