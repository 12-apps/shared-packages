import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import type * as React from 'react';

import { ButtonContent } from './Button.content';
import { densePx, sizeOf } from './Button.styles';
import type { ButtonContentProps, ButtonOneLine, ButtonPaddingShape } from './Button.types';
import { plainText } from '../../../platform/text-runs';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';
import { belowQuery } from '../../layout/Box/box-below-query';
import { parsePx, type BoxPx } from '../../layout/Box/box-px';
import { lengthCss } from '../../layout/Box/box-px-css';

/**
 * What lets a `noWrap={oneLine}` label give way inside its button (FUT-7256): without it
 * a squeezed button's label is painted past its edge. `clip` on the inline axis
 * only: `hidden` would also cut the descenders and move the baseline. The
 * padding is room for the ink a glyph draws past its own advance (an "f", an
 * italic), which the clip would shave off; the margin gives it back.
 */
const ONE_LINE_LABEL_STYLE: React.CSSProperties = {
  minWidth: 0,
  paddingInline: '0.25em',
  marginInline: '-0.25em',
  overflowX: 'clip',
  overflowY: 'visible',
  textOverflow: 'ellipsis',
};

/** What of the button's inline padding the label may use, all but {@link LABEL_EDGE}. */
const LABEL_ROOM_VAR = '--button-label-room';

/** What an over-long label leaves free at the button's edge, the button's own line included. */
const LABEL_EDGE = 2.5;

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
const isTextLabel = (label: React.ReactNode): boolean => Boolean(plainText(label)?.trim());

/**
 * The room beside a `oneLine` text label: both paddings of a centred one, the
 * end's alone of one that starts at the button's start. After the children,
 * which keep their DOM place.
 *
 * The button takes its text baseline from its first item, here the start's
 * room: the empty inline block gives it a line of text, with no character
 * added. Before a progress spinner it is `spinnerSize` high: that line stands
 * on its edge.
 */
function LabelRoom({
  variant,
  labelAlign,
  spinnerSize,
}: Pick<ButtonContentProps, 'variant' | 'labelAlign'> & { spinnerSize: string | undefined }): React.ReactElement {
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
 * A `oneLine` button's text label in a span that ends in an ellipsis when the
 * button is too narrow for it. The span takes the place of the flex item the
 * text already was, so a label that fits does not move.
 */
function oneLineLabel(label: React.ReactNode): React.ReactNode {
  return isTextLabel(label) ? <span style={ONE_LINE_LABEL_STYLE}>{plainText(label)}</span> : label;
}

/** The style of the span a filling or a loading button holds its label in: it gives way with the label. */
const labelStyleOf = ({ progress, loading }: ButtonContentProps, isText: boolean): React.CSSProperties | undefined => {
  if (progress) return { minWidth: 0 };
  return loading && isText ? ONE_LINE_LABEL_STYLE : undefined;
};

/** The button's own content, its label cut and the room beside it. */
function OneLineContent(props: ButtonContentProps): React.ReactElement {
  const { progress, loading, theme, variant, labelAlign, children } = props;
  const isText = isTextLabel(progress ? progress.label : children);
  return (
    <>
      <ButtonContent {...props} progress={progress && { ...progress, label: oneLineLabel(progress.label) }} labelStyle={labelStyleOf(props, isText)}>
        {loading ? children : oneLineLabel(children)}
      </ButtonContent>
      {isText && <LabelRoom variant={variant} labelAlign={labelAlign} spinnerSize={progress?.fraction === null ? rem(theme, 16) : undefined} />}
    </>
  );
}


/** The label's room wherever the button's padding is said: `paddingX`, the size's, `dense`'s, and `dense`'s under `below`; none where there is no such padding. */
const oneLineStyles =
  (size: string, { tapSize, sides, dense, equalPart, below, inline, iconOnly }: ButtonPaddingShape) =>
  (theme: Theme): CSSObject => {
    const room = (padding: number | BoxPx): CSSObject => {
      const px = parsePx(padding);
      return { [LABEL_ROOM_VAR]: lengthCss(theme, px === null ? (padding as number) - LABEL_EDGE : `px(${px - LABEL_EDGE})`) };
    };
    const padded = !inline && !iconOnly && !equalPart && tapSize === undefined;
    return {
      // The label gives way, the icon and the bar's spinner never do (the loading spinner lies over the label, in no row).
      '& .MuiButton-startIcon, & .MuiButton-endIcon, & .MuiCircularProgress-root[aria-hidden]': { flexShrink: 0 },
      ...(padded ? room(sides ?? (dense ? densePx(size) : sizeOf(size).paddingHorizontal)) : {}),
      ...(padded && below?.dense ? { [belowQuery(theme, below)]: room(densePx(size)) } : {}),
    };
  };

/**
 * The value `Button`'s `noWrap` takes for an ellipsis (FUT-7256). A value and
 * not a flag: what cuts the label comes in with this import, so an app that
 * never passes it ships none of it. A plain `noWrap` only stops the wrapping.
 */
export const oneLine: ButtonOneLine = { Content: OneLineContent, styles: oneLineStyles };
