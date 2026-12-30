import type { Theme } from '@mui/material/styles/index.js';

import { isReadable } from './color';
import { inkOn } from './hold-contrast';
import { inkFor, type InkTheme } from './ink-for';
import { raisedEdgeColor } from './raised-paper.core';

/** The elevation a web `Card` rests at. */
const CARD_ELEVATION = 1;

/**
 * `word` held on a web `Card`, bare and under the hover wash. By night MUI lays a white wash over a raised paper, a lighter
 * ground than any the theme names, so a word that just reads on the paper falls short there. One that reads is returned as it is.
 */
export const wordOnLiftedCard = (theme: InkTheme & Pick<Theme, 'palette'>, word: string): string => {
  const { mode, background, action } = theme.palette;
  if (mode !== 'dark' || !isReadable(background.paper)) return word;
  const lifted = raisedEdgeColor(background.paper, CARD_ELEVATION);
  return inkFor(theme, { ink: word, on: [[lifted, inkOn(action.hover, lifted)]] });
};
