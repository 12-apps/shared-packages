import type * as React from 'react';

import { renderTextRuns } from '../../../platform/text-runs';

/**
 * What lets a `noWrap` label give way inside its button (FUT-7256). Without it
 * the label is wider than a squeezed button, is painted past its edge, and the
 * parent cuts it.
 *
 * `clip` on the inline axis only, never `hidden`: `hidden` would also cut the
 * descenders and move the label's baseline. The padding is room for the ink a
 * glyph draws past its own advance (an "f", an italic), which the clip would
 * shave off; the margin gives it back, so nothing moves.
 */
export const ONE_LINE_LABEL_STYLE: React.CSSProperties = {
  minWidth: 0,
  paddingInline: '0.25em',
  marginInline: '-0.25em',
  overflowX: 'clip',
  overflowY: 'visible',
  textOverflow: 'ellipsis',
};

/**
 * A `noWrap` button's children, each run of text in a span that ends in an
 * ellipsis when the button is too narrow for it. It is native's rule: an
 * element child is drawn as given, and cuts itself (`<Text truncate>`).
 *
 * The span takes the place of the anonymous flex item the run already was, so a
 * label that fits is drawn where it was. A run of spaces makes no flex item, so
 * it gets no span: an empty one would add a gap.
 */
export function oneLineLabel(children: React.ReactNode): React.ReactNode {
  return renderTextRuns(children, (run, key) => {
    const words = run.join('');
    if (words.trim() === '') return words;
    return (
      <span key={key} style={ONE_LINE_LABEL_STYLE}>
        {words}
      </span>
    );
  });
}
