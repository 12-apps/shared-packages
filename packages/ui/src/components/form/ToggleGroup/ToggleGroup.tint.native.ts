import type { ToggleGroupTint } from './ToggleGroup.types.native';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { tintOf } from '../../../tokens/tint';

/** The native `tinted`, over the grouped paint: the web's outlined options and washed choice. */
export const tinted: ToggleGroupTint = (paint, theme, fill) => {
  const { paper } = theme.palette.background;
  const tint = tintOf(theme, fill);
  return {
    ...paint,
    content: { maxWidth: '100%' },
    part: (chosen, disabled, first, previousChosen) => ({
      ...paint.part(chosen, disabled, first, previousChosen),
      minWidth: 0,
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: chosen ? fill.main : theme.palette.divider,
      backgroundColor: chosen ? tint.ground : paper,
    }),
    label: (chosen, disabled) => ({
      ...paint.label(chosen, disabled),
      textAlign: 'center',
      flexShrink: 1,
      minWidth: 0,
      ...(chosen ? { color: tint.ink } : {}),
    }),
  };
};
