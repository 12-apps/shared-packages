import type * as React from 'react';

import { renderTextRuns } from '../../../platform/text-runs';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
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

/** What of the button's inline padding the label may use, written by the root's styles next to the padding (all but `LABEL_EDGE`). */
export const LABEL_ROOM_VAR = '--button-label-room';

/** These draw a line outside the padding, which is part of what the label leaves free. */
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
  const line = LINED_VARIANTS.includes(variant ?? '') ? `${FIELD_BORDER_WIDTH}px` : '0px';
  const room = `max(0px, var(${LABEL_ROOM_VAR}, -1 * ${line}) + ${line})`;
  return { order, width: room, minWidth: 0, flexShrink: 1000000, marginInlineEnd: `calc(-1 * ${room})` };
};

const BASELINE_STYLE: React.CSSProperties = { display: 'inline-block' };

/**
 * The room beside a `noWrap` label: both paddings of a centred one, and the
 * end's alone when the label starts at the button's start, which it keeps.
 * After the children, so theirs keep their place in the DOM.
 *
 * The start's room is the first item of the line, which the button takes its
 * text baseline from: the empty inline block gives it a line of text to have
 * one, with no character added to the button's text. Before a spinner of
 * progress, `spinnerSize` high instead: that line stands on the spinner's edge.
 */
export function LabelRoom({
  variant,
  labelAlign,
  spinnerSize,
}: Pick<ButtonProps, 'variant' | 'labelAlign'> & { spinnerSize: string | undefined }): React.ReactElement {
  return (
    <>
      {labelAlign !== 'start' && (
        <span aria-hidden style={{ ...roomStyle(-1, variant), height: spinnerSize }}>
          {spinnerSize === undefined && <span style={BASELINE_STYLE} />}
        </span>
      )}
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
