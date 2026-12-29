import { TINT_ALPHA } from './ToggleGroup.metrics';
import type { ToggleGroupTint } from './ToggleGroup.types.native';
import { alpha } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { onGrounds } from '../../../tokens/palette-role';
import { inkOnWashes } from '../../../tokens/wash-ink.core';

/** The native `tinted`, over the grouped paint: the web's outlined options and washed choice. */
export const tinted: ToggleGroupTint = (paint, theme, fill) => {
  const { paper } = theme.palette.background;
  const page = { page: onGrounds(theme), paper, text: resolveContrast().text, ends: ABSOLUTE_INK };
  const ink = inkOnWashes(page, fill.dark, [[TINT_ALPHA]], fill.main);
  return {
    ...paint,
    labelLines: 1,
    part: (chosen, disabled, first, previousChosen) => ({
      ...paint.part(chosen, disabled, first, previousChosen),
      minWidth: 0,
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: chosen ? fill.main : theme.palette.divider,
      backgroundColor: chosen ? alpha(fill.main, TINT_ALPHA) : paper,
    }),
    label: (chosen, disabled) => ({ ...paint.label(chosen, disabled), ...(chosen ? { color: ink } : {}) }),
  };
};
