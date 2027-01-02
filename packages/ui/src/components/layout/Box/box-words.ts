import type { SxProps, Theme } from '@mui/material/styles/index.js';

import { lengthCss } from './box-px-css';
import { isAsTyped, unwashed } from '../../../tokens/page-around';
import { wordHere } from '../../../tokens/words-on-fill';
import type { WordsAround } from '../../../platform/words-around';

/**
 * The `color` a `Box` writes for the words that state none, which the page's body ink reaches by inheritance: the ink that
 * a label inside reads on the fill, where the body ink does not, and the ink of what it paints inside a `Box` that may have
 * written one. On a wash laid on the same ground, and anywhere else, nothing is written, so a `color` from further up goes
 * on. A paper with a `color` of its own (a `Card`, MUI's `Paper`) keeps its words.
 */
export const inheritedInkSx = (around: Theme, inside: Theme): SxProps<Theme>[] => {
  if (unwashed(inside) === unwashed(around)) return [];
  const ink = wordHere(inside, 'primary');
  return ink !== inside.palette.text.primary || isAsTyped(around) ? [{ color: ink }] : [];
};

/**
 * `text.wrapAnywhere` on the web box itself, which CSS hands down: the words that are no `Text` (a bare string, a widget
 * the screen is given) break as a `Text` inside does. `false` stops what a box further out says.
 */
export const wordBreakSx = (text: WordsAround | undefined): SxProps<Theme>[] => {
  const breaks = text?.wrapAnywhere;
  if (breaks === undefined) return [];
  return [{ overflowWrap: breaks === true ? 'anywhere' : breaks || 'normal' }];
};

/** `text.size` on the web box itself: the `Text` inside inherits it, and so does a bare string or a page's own size set on the box. */
export const wordSizeSx = (theme: Theme, text: WordsAround | undefined): SxProps<Theme>[] =>
  text?.size === undefined ? [] : [{ fontSize: lengthCss(theme, text.size) }];
