import type { ToggleGroupTint } from './ToggleGroup.types.native';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { tintOf } from '../../../tokens/tint';

/** The native `tinted`, over the grouped paint: the web's outlined options and washed choice. */
export const tinted: ToggleGroupTint = (paint, theme, fill) => {
  const { paper } = theme.palette.background;
  const tint = tintOf(theme, fill);
  // Yoga has no longest-word minimum, so an equal part trades its side padding for 1dp a side:
  // a phrase folds clear of the line, and only a word that does not fit beside the icon breaks.
  const equal = paint.part(false, false, true, false).flexBasis === 0;
  return {
    ...paint,
    content: equal ? { alignSelf: 'stretch', justifyContent: 'center', gap: 4, paddingHorizontal: 1 } : { maxWidth: '100%' },
    part: (chosen, disabled, first, previousChosen) => ({
      ...paint.part(chosen, disabled, first, previousChosen),
      ...(equal ? { paddingHorizontal: 0 } : {}),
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
