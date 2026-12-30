import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { PhoneInputProps } from './PhoneInput.types';
import { resolveContrast } from '../../../tokens/contrast.core';
import { disabledInk } from '../../../tokens/disabled-ink';
import { glassOf } from '../../../tokens/glass';
import { worstRatio } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { isAsTyped } from '../../../tokens/page-around';
import { fillOf, groundPainted, markOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { maybeOver, roleWash } from '../../../tokens/role-paint';
import { disabledGroundOf, paintsOf } from '../frosted-field';

/** What the field paints under its adornments, by the name `paintsOf` knows it. */
export const paintedAs = (variant: PhoneInputProps['variant']): string => (variant === 'glass' ? 'frosted' : (variant ?? 'outlined'));

const COUNTRY_WASH = 0.08;

/** The wash under the country a pointer is over: the role's, or inside a filled `Box` the absolute that leaves its words their number where that takes it from them. */
export const countryWash = (theme: Theme, field: string): string => {
  const own = roleWash(theme.palette.primary, COUNTRY_WASH);
  if (!fillOf(theme)) return own;
  const { text } = resolveContrast(theme.contrast);
  const { white, black } = absoluteInk(theme);
  const reads = (wash: string): boolean => {
    const paints = [...paintsOf(theme, field), maybeOver(wash)];
    return worstRatio(wordOnPaint(theme, theme.palette.text.primary, paints), groundPainted(theme, paints), text) >= text;
  };
  return [own, ...[white, black].map((color) => glassOf({ color, share: COUNTRY_WASH }))].find(reads) ?? own;
};

/** The words on the wash a pointer lays over the field, which keep one ink with it and without. A disabled field keeps its own. */
export const countryWords = (theme: Theme, field: string): CSSObject => {
  if (!isAsTyped(theme)) return {};
  const paints = [...paintsOf(theme, field), maybeOver(countryWash(theme, field))];
  const { primary, secondary } = theme.palette.text;
  return {
    '.MuiInputBase-root:not(.Mui-disabled) &': { color: wordOnPaint(theme, primary, paints), '& .MuiTypography-body2': { color: wordOnPaint(theme, secondary, paints) } },
  };
};

/** The trailing icon, on what the field paints: green once the number validates. A disabled field's reads what the theme's own did. */
export const validityInk = (theme: Theme, field: string, { isValid, disabled }: { isValid: boolean; disabled?: boolean }): string => {
  if (disabled) {
    const ground = disabledGroundOf(theme, field);
    return isValid ? disabledInk(theme, theme.palette.success.main, ground, { as: 'nonText' }) : disabledInk(theme, theme.palette.text.secondary, ground);
  }
  const paints = paintsOf(theme, field);
  return isValid ? markOnPaint(theme, theme.palette.success, paints) : wordOnPaint(theme, theme.palette.text.secondary, paints);
};
