import type { DescriptionItemAlign } from './DescriptionItem.base';
import { MUI_TYPE } from '../../../tokens/mui-type';

/** `align` in the terms flexbox wants it. */
export const FLEX_ALIGN = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
} as const satisfies Record<DescriptionItemAlign, string>;

/** Between the label and the value of a horizontal pair, in spacing units. */
export const DESCRIPTION_ITEM_ROW_GAP = 1;

/** Under the label of a vertical pair, in design px. */
export const DESCRIPTION_ITEM_LABEL_GAP = 4;

/**
 * The line a plain value is drawn on, in px. The web's value is inline text in
 * a `body1` box, so the box's line and not the text's own is what it takes up;
 * a native `Text` has no line box around it and is given this one.
 */
export const DESCRIPTION_ITEM_VALUE_LINE = MUI_TYPE.body1.fontSize * MUI_TYPE.body1.lineHeight;

/**
 * The most of a horizontal pair a NATIVE label takes before it wraps. The web's
 * label never shrinks, so on a phone a long one pushes its value off the screen.
 */
export const DESCRIPTION_ITEM_LABEL_MAX = '60%';
