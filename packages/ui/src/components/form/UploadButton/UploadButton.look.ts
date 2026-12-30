import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { markedEdge, wordOnPaint } from '../../../tokens/painted-ground';
import { roleWash } from '../../../tokens/role-paint';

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
