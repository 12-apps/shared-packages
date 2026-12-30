import type { SxProps, Theme } from '@mui/material/styles/index.js';

import { isAsTyped, unwashed } from '../../../tokens/page-around';
import { wordHere } from '../../../tokens/words-on-fill';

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
