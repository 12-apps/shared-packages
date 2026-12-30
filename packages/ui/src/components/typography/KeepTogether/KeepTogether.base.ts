import type { ReactNode } from 'react';

import type { BoxContainerLine } from '../../layout/Box/box-below-entry';

/**
 * A FEW WORDS HELD ON ONE LINE, FOR BOTH RENDERERS.
 *
 * A piece inside a longer `Text`: a name and what qualifies it, a number and
 * its unit. The text round it still wraps, at its own spaces.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */
export interface KeepTogetherBaseProps {
  /** The words to hold: strings, and another `KeepTogether` for a part that must stay whole once this one lets go. */
  children: ReactNode;
  /**
   * Hold them only while the container is at least this wide, as in `Box`
   * `below`: design px through the type scale, or `'px(800)'`, that very px.
   * Unset, at every width.
   */
  from?: BoxContainerLine;
  /** The `Box container` that `from` measures. Unset, the nearest one. */
  container?: string;
  /**
   * `false` lets the words go: they no longer widen the box round them, and
   * wrap where they do not fit. For a caller that measured its own layout and
   * found no room. The piece stays mounted. Default `true`.
   */
  held?: boolean;
}

const NO_BREAK_SPACE = '\u00A0';
/** Zero width: no line may end where it stands. */
const WORD_JOINER = '\u2060';

/**
 * The marks a line may end beside, even with a no-break space there: hyphens,
 * dashes, the slash, the question mark, the bar and the ellipsis. Some let it
 * end before them and some after, so each is joined on both sides.
 */
const BREAKING_MARK = /[-?|/\u2010\u2012-\u2014\u2026]/g;

/** `text` with no place left to end a line at its spaces and its marks. */
export const joined = (text: string): string =>
  text.replace(/\s/g, NO_BREAK_SPACE).replace(BREAKING_MARK, `${WORD_JOINER}$&${WORD_JOINER}`);
