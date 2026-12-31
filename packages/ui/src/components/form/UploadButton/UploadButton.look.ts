import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { fillOf, markedEdge, wordOnPaint } from '../../../tokens/painted-ground';
import { roleWash } from '../../../tokens/role-paint';

/** The label and the quiet words of the surface at rest inside a filled `Box`. On the page they are the theme's own. */
export const restWords = (theme: Theme): CSSObject =>
  fillOf(theme)
    ? {
        color: wordOnPaint(theme, theme.palette.text.primary, []),
        '& [data-quiet]': { color: wordOnPaint(theme, theme.palette.text.secondary, []) },
      }
    : {};

/** The surface while a file is over it or a pointer is: its tint, with the line, the label and the quiet words read on it. */
export const washed = (theme: Theme, share: number): CSSObject => {
  const { primary, text } = theme.palette;
  const tint = roleWash(primary, share);
  return {
    borderColor: markedEdge(theme, primary, [tint]),
    backgroundColor: tint,
    color: wordOnPaint(theme, text.primary, [tint]),
    '& [data-quiet]': { color: wordOnPaint(theme, text.secondary, [tint]) },
  };
};
