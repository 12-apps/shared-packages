import type { SxProps, Theme } from '@mui/material/styles/index.js';

import { DIALOG_COLUMN, DIALOG_PLACEMENT } from './Dialog.placement.metrics';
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
  /**
   * From 900px, two columns: the `media` column with the footer under it, and
   * the `content` column beside it, each written as `topOffset` is;
   * `wideMedia` is the media column's width from 1536px. Name the children with
   * `DIALOG_COLUMN`, and leave `endWidth` out: the panel is as wide as the two.
   * The paper takes no row gap with `columns`: put space inside the columns.
   */
  columns?: { media: number | string; content: number | string; wideMedia?: number | string };
  /** Under 900px, the footer (`DialogActions`) is folded away: still mounted, out of reach. */
  footerHidden?: boolean;
}

/**
 * The value of `Dialog`'s `placement`: the paper's look, placed by the window's width.
 * Pass what `placeByWidth` returns as it is: a function around it drops the two marks.
 */
export interface DialogPlacement {
  (theme: Theme, look: Record<string, unknown>): SxProps<Theme>;
  /** With `columns`, the children stay the paper's own: `Dialog` adds no padded body around them. */
  hasColumns: boolean | undefined;
  /** With `footerHidden`, `Dialog` marks its padded body, so the fold tells it from a caller's box. */
  foldsFooter: boolean | undefined;
}

/** The footer, also one a component renders: the dialog's own body then sits between, with no box. */
const FOOTER = '& > .MuiDialogActions-root, & > [data-dialog-body] > .MuiDialogActions-root';

/** From the first row to the footer's: `-1` stops at the one row the template names. */
const ALL_ROWS = `1 / span ${DIALOG_PLACEMENT.footerRow}`;

const named = (name: keyof typeof DIALOG_COLUMN) => `& > [data-dialog-column="${DIALOG_COLUMN[name]['data-dialog-column']}"]`;

/**
 * The media column is the first row and the footer the last, with what else
 * the caller draws (messages) between them, in the caller's order; the content
 * column spans them all, and the close button lies over its top end corner.
 */
function gridOf(
  theme: Theme,
  { media, content, wideMedia }: NonNullable<DialogPlacementOptions['columns']>,
  length: (value: number | string) => string,
) {
  const inset = rem(theme, DIALOG_PLACEMENT.closeInsetPx);
  return {
    display: 'grid',
    // With a wide media column the template is in `wideColumns`' two ranges instead.
    ...(!wideMedia && { gridTemplateColumns: `${length(media)} ${length(content)}` }),
    // The rows under the first are the grid's own, one per child; an empty one has no height.
    gridTemplateRows: 'minmax(0, 1fr)',
    // The columns scroll, never the paper.
    overflow: 'hidden',
    '& > *': { gridColumn: 1 },
    [named('media')]: { gridColumn: 1, gridRow: 1, minHeight: 0 },
    [named('content')]: { gridColumn: 2, gridRow: ALL_ROWS, minHeight: 0 },
    [named('close')]: {
      gridColumn: 2,
      gridRow: 1,
      position: 'absolute',
      top: inset,
      right: inset,
      zIndex: DIALOG_PLACEMENT.closeZIndex,
    },
    [FOOTER]: { gridColumn: 1, gridRow: DIALOG_PLACEMENT.footerRow },
    // A dialog drawn inside this one covers it whole.
    '& > .MuiModal-root': { gridColumn: '1 / -1', gridRow: ALL_ROWS },
  };
}

/**
 * The column template with a wide media column. Both ranges are exclusive, as the foot sheet's is,
 * and written after the grid: of two minimums MUI's `sx` may move the wider one ahead.
 */
function wideColumns(theme: Theme, { media, content, wideMedia = media }: NonNullable<DialogPlacementOptions['columns']>, length: (value: number | string) => string) {
  const { endFromPx, wideFromPx } = DIALOG_PLACEMENT;
  return {
    [theme.breakpoints.between(endFromPx, wideFromPx)]: { gridTemplateColumns: `${length(media)} ${length(content)}` },
    [theme.breakpoints.up(wideFromPx)]: { gridTemplateColumns: `${length(wideMedia)} ${length(content)}` },
  };
}

/**
 * The screen under 390px; to 899px a sheet at the foot, 90% of the height at
 * most, with the dialog's `borderRadius` on its top corners; from 900px a
 * full-height panel on the end edge. The paper stands on the page's ground
 * (`background.default`). Media queries, so the first paint is already placed.
 */
export function placeByWidth({ topOffset = '0px', endWidth = 'auto', columns, footerHidden }: DialogPlacementOptions = {}): DialogPlacement {
  const placement = (theme: Theme, look: Record<string, unknown>): SxProps<Theme> => {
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
    const grid = columns && gridOf(theme, columns, length);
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
      ...(footerHidden && { [theme.breakpoints.down(endFromPx)]: { [FOOTER]: { display: 'none' } } }),
      [atEnd]: {
        width: length(endWidth),
        maxWidth: '100%',
        height: column,
        maxHeight: column,
        marginTop: top,
        marginInlineStart: 'auto',
        // A phone held sideways keeps the content clear of its sensor housing.
        paddingRight: 'env(safe-area-inset-right, 0px)',
        ...grid,
      },
      ...(columns?.wideMedia && wideColumns(theme, columns, length)),
    } as SxProps<Theme>;
  };
  if (columns) placement.hasColumns = true;
  if (footerHidden) placement.foldsFooter = true;
  return placement;
}
