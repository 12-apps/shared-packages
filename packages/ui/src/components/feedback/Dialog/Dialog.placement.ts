import type { SxProps, Theme } from '@mui/material/styles/index.js';

import { DIALOG_PLACEMENT } from './Dialog.placement.metrics';
import { rem } from '../../../tokens/relative';

export interface DialogPlacementOptions {
  /**
   * The room left free above the dialog at every width, for what the host pins
   * there. A number is px (written in rem); a string is any CSS length, a
   * `var()` included.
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
 * Exclusive ranges: a key spelled like one of the theme's `up()` queries is moved
 * ahead of the others by MUI's `sx`, so the order of two minimums is not kept.
 */
const AT_FOOT = `@media (min-width:${DIALOG_PLACEMENT.footFromPx}px) and (max-width:${DIALOG_PLACEMENT.endFromPx - 0.02}px)`;
const AT_END = `@media (min-width:${DIALOG_PLACEMENT.endFromPx}px)`;

/**
 * The screen under 390px; to 899px a sheet at the foot, 90% of the height at
 * most, with the dialog's `borderRadius` on its top corners; from 900px a
 * full-height panel on the end edge. The paper stands on the page's ground
 * (`background.default`). Media queries, so the first paint is already placed.
 */
export function placeByWidth({ topOffset = '0px', endWidth = 'auto' }: DialogPlacementOptions = {}): DialogPlacement {
  return (theme, look) => {
    const length = (value: number | string) => (typeof value === 'number' ? rem(theme, value) : value);
    const top = length(topOffset);
    const screen = `calc(100dvh - ${top})`;
    const column = `calc(100% - ${top})`;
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
      // A content or actions slot scrolls by itself; a body with neither still scrolls the paper.
      '&:has(> .MuiDialogContent-root, > .MuiDialogActions-root)': { overflow: 'hidden' },
      [AT_FOOT]: {
        height: 'auto',
        maxHeight: `min(${DIALOG_PLACEMENT.footMaxHeightPercent}dvh, ${screen})`,
        borderRadius: `${look.borderRadius} ${look.borderRadius} 0 0`,
      },
      [AT_END]: {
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
