import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { ButtonBelow } from './Button.base';
import { densePadding } from './Button.styles';
import { ICON_SIZES } from '../../../icons/Icon.types';
import { rem } from '../../../tokens/relative';
import { belowQuery } from '../../layout/Box/box-below-query';
import { textStepOf } from '../../typography/Text/Text.metrics';

/** The states that switch `dense` off, as `buttonShape` reads them. */
interface ButtonBelowShape {
  tapSize?: number;
  inline?: boolean;
  iconOnly?: boolean;
  noWrap?: boolean;
}

/**
 * The svg in the icon slot. The slot's wrapper keeps its inline 20px pin
 * (`iconGlyphStyle`), which no rule beats; the svg under it is reached from the
 * root, so an svg sized in em (an MUI `SvgIcon`, the lib's `Icon`) follows.
 */
const SLOT_SVG = '& .MuiButton-startIcon svg, & .MuiButton-endIcon svg';

/** `dense` has no inline padding to step down on an `inline`, icon-only or `tapSize` button. */
const takesDense = ({ tapSize, inline, iconOnly }: ButtonBelowShape): boolean => !inline && !iconOnly && tapSize === undefined;

/**
 * `below` (FUT-9156): ONE container query, spread last into the button's
 * `sx`, holding what the button changes while its container is narrower than
 * the width: `dense`'s inline padding, the label's size (the root `font-size`
 * the label inherits) and the icon slot's svg size. The height stays the
 * size's: none of the three writes it. Unset adds no entry at all, so a button
 * without it writes the class it always wrote.
 */
export const buttonBelow = (size: string, below: ButtonBelow | undefined, shape: ButtonBelowShape): Array<(theme: Theme) => CSSObject> => {
  if (below === undefined) return [];
  const { dense, labelSize, iconSize } = below;
  return [
    (theme) => ({
      [belowQuery(theme, below)]: {
        ...(dense && takesDense(shape) ? densePadding(theme, size, shape.noWrap) : {}),
        ...(labelSize === undefined ? {} : { fontSize: rem(theme, textStepOf(labelSize).fontSize) }),
        ...(iconSize === undefined ? {} : { [SLOT_SVG]: { fontSize: rem(theme, ICON_SIZES[iconSize]) } }),
      },
    }),
  ];
};
