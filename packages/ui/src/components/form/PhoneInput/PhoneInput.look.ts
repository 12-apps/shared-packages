import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { PhoneInputProps } from './PhoneInput.types';
import { isAsTyped } from '../../../tokens/page-around';
import { markOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { maybeOver, roleWash } from '../../../tokens/role-paint';
import { paintsOf } from '../frosted-field';

/** What the field paints under its adornments, by the name `paintsOf` knows it. */
export const paintedAs = (variant: PhoneInputProps['variant']): string => (variant === 'glass' ? 'frosted' : (variant ?? 'outlined'));

/** The wash under the country a pointer is over. */
export const countryWash = (theme: Theme): string => roleWash(theme.palette.primary, 0.08);

/** The words on the wash a pointer lays over the field, which keep one ink with it and without. A disabled field keeps its own. */
export const countryWords = (theme: Theme, field: string): CSSObject => {
  if (!isAsTyped(theme)) return {};
  const paints = [...paintsOf(theme, field), maybeOver(countryWash(theme))];
  const { primary, secondary } = theme.palette.text;
  return {
    '.MuiInputBase-root:not(.Mui-disabled) &': { color: wordOnPaint(theme, primary, paints), '& .MuiTypography-body2': { color: wordOnPaint(theme, secondary, paints) } },
  };
};

/** The trailing icon, on what the field paints: green once the number validates. */
export const validityInk = (theme: Theme, field: string, isValid: boolean): string => {
  const paints = paintsOf(theme, field);
  return isValid ? markOnPaint(theme, theme.palette.success, paints) : wordOnPaint(theme, theme.palette.text.secondary, paints);
};
