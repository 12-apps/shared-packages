import type { SxProps, Theme } from '@mui/material/styles/index.js';

import { DIALOG_PLACEMENT } from './Dialog.placement.metrics';
import { rem } from '../../../tokens/relative';

export interface DialogPlacementOptions {
  /**
   * The room left free above the dialog at every width, for what the host pins
   * there. A number is px (written in rem); a string is any CSS length, a
   * `var()` included. A `var()` must resolve to a length with a unit (`0px`,
   * not `0`), or the browser drops the height.
   */
  topOffset?: number | string;
  /**
   * The end panel's width, from 900px; written as `topOffset` is. Left out, the
   * panel is as wide as its content, so give the content a width.
   */
  endWidth?: number | string;
}

/** The value of `Dialog`'s `placement`: the paper's look, placed by the window's width. */
export type DialogPlacement = (theme: Theme, look: Record<string, unknown>) => SxProps<Theme>;

/**
 * The screen under 390px; to 899px a sheet at the foot, 90% of the height at
 * most, with the dialog's `borderRadius` on its top corners; from 900px a
 * full-height panel on the end edge. The paper stands on the page's ground
 * (`background.default`). Media queries, so the first paint is already placed.
 */
export function placeByWidth({ topOffset = '0px', endWidth = 'auto' }: DialogPlacementOptions = {}): DialogPlacement {
  return (theme, look) => {
    const length = (value: number | string) => {
      if (typeof value === 'number') return rem(theme, value);
      // `calc()` takes no unitless zero.
      return value.trim() !== '' && Number(value) === 0 ? '0px' : value;
    };
    const top = length(topOffset);
    const screen = `calc(100dvh - ${top})`;
    const column = `calc(100% - ${top})`;
    // Exclusive ranges: a key spelled like one of the theme's `up()` queries is moved ahead of
    // the others by MUI's `sx`, so the order of two minimums is not kept.
    const { footFromPx, endFromPx } = DIALOG_PLACEMENT;
    const atFoot = theme.breakpoints.between(footFromPx, endFromPx);
    const atEnd = theme.breakpoints.up(endFromPx);
    return {
      ...look,
      backgroundColor: theme.palette.background.default,
      backgroundImage: 'none',
      // The container centres; an auto margin is what stands the paper on an edge.
      margin: 0,
      marginTop: 'auto',
      width: '100vw',
      maxWidth: 'none',
      height: screen,
      maxHeight: screen,
      borderRadius: 0,
      // DialogContent scrolls by itself. Actions do not: without a content slot the paper scrolls.
      '&:has(> .MuiDialogContent-root)': { overflow: 'hidden' },
      [atFoot]: {
        height: 'auto',
        maxHeight: `min(${DIALOG_PLACEMENT.footMaxHeightPercent}dvh, ${screen})`,
        borderRadius: `${look.borderRadius} ${look.borderRadius} 0 0`,
      },
      [atEnd]: {
        width: length(endWidth),
        maxWidth: '100%',
        height: column,
        maxHeight: column,
        marginTop: top,
        marginInlineStart: 'auto',
        // A phone held sideways keeps the content clear of its sensor housing.
        paddingRight: 'env(safe-area-inset-right, 0px)',
      },
    } as SxProps<Theme>;
  };
}
