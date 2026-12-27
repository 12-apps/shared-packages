import type * as React from 'react';

import { plainText } from '../../../platform/text-runs';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import type { ButtonProps } from './Button.types';

/**
 * What lets a `noWrap` label give way inside its button (FUT-7256): without it
 * a squeezed button's label is painted past its edge. `clip` on the inline axis
 * only: `hidden` would also cut the descenders and move the baseline. The
 * padding is room for the ink a glyph draws past its own advance (an "f", an
 * italic), which the clip would shave off; the margin gives it back.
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

/** Whether a label is words and nothing else: one with an element in it, or with no words, is drawn as given. */
export const isTextLabel = (label: React.ReactNode): boolean => Boolean(plainText(label)?.trim());

/**
 * The room beside a `noWrap` text label: both paddings of a centred one, the
 * end's alone of one that starts at the button's start. After the children,
 * which keep their DOM place.
 *
 * The button takes its text baseline from its first item, here the start's
 * room: the empty inline block gives it a line of text, with no character
 * added. Before a progress spinner it is `spinnerSize` high: that line stands
 * on its edge.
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
          {spinnerSize === undefined && <span style={{ display: 'inline-block' }} />}
        </span>
      )}
      <span aria-hidden style={roomStyle(1, variant)} />
    </>
  );
}

/**
 * A `noWrap` button's text label in a span that ends in an ellipsis when the
 * button is too narrow for it. The span takes the place of the flex item the
 * text already was, so a label that fits does not move.
 */
export function oneLineLabel(label: React.ReactNode): React.ReactNode {
  return isTextLabel(label) ? <span style={ONE_LINE_LABEL_STYLE}>{plainText(label)}</span> : label;
}
