import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { InputVariant } from './Input/Input.base';
import { FILLED_WASH, INPUT_GRADIENT } from './Input/Input.metrics';
import { fieldLabelInk, type FieldWash } from '../../tokens/field-label';

/** What a focused field paints under its own label. `glass` washes the paper with itself. */
const washOf = ({ palette }: Theme, variant?: InputVariant | 'default'): FieldWash | undefined => {
  if (variant === 'filled') return { of: [palette.action.hover], share: FILLED_WASH.focused };
  if (variant === 'gradient') return { of: [palette.primary.main, palette.secondary.main], share: INPUT_GRADIENT.fill.focused };
  return undefined;
};

/** The label of a focused field, as a word. Error and disabled are left out, for MUI's own rules to win. */
export const focusedLabelStyles = (theme: Theme, variant?: InputVariant | 'default'): CSSObject => ({
  '& .MuiInputLabel-root.Mui-focused:not(.Mui-error):not(.Mui-disabled)': {
    color: fieldLabelInk(theme, washOf(theme, variant)),
  },
});
