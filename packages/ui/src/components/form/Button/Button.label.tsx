import type * as React from 'react';

import { renderTextRuns } from '../../../platform/text-runs';
import type { ButtonProps } from './Button.types';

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

/** The button's inline padding, which the root's styles write next to the padding itself. None: no room to use. */
export const LABEL_PADDING_VAR = '--button-label-padding';

/** What an over-long label leaves free at the button's edge, its 1px line included where the variant draws one. */
const EDGE_PX = 2.5;
const LINED_VARIANTS = ['outline', 'glass'];

/**
 * An empty item as wide as the padding the label may use, which its own
 * negative margin takes back: it adds nothing to the button's width and moves
 * no label that fits. In a button too narrow for its label it shrinks first
 * (the large `flexShrink`), so the label reaches into the padding, and only
 * then is the label itself cut. It has a `width`, not a flex basis: an empty
 * item's basis is not counted in the button's natural width, its margin is.
 */
const roomStyle = (order: -1 | 1, variant: string | undefined): React.CSSProperties => {
  const line = LINED_VARIANTS.includes(variant ?? '') ? 1 : 0;
  const room = `max(0px, var(${LABEL_PADDING_VAR}, 0px) - ${EDGE_PX - line}px)`;
  return { order, width: room, minWidth: 0, flexShrink: 1000000, marginInlineEnd: `calc(-1 * ${room})` };
};

/**
 * The room beside a `noWrap` label: both paddings of a centred one, and the
 * end's alone when the label starts at the button's start, which it keeps.
 * After the children, so theirs keep their place in the DOM.
 */
export function LabelRoom({ variant, labelAlign }: Pick<ButtonProps, 'variant' | 'labelAlign'>): React.ReactElement {
  return (
    <>
      {labelAlign !== 'start' && <span aria-hidden style={roomStyle(-1, variant)} />}
      <span aria-hidden style={roomStyle(1, variant)} />
    </>
  );
}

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
