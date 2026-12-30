import type { ViewStyle } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import type { DialogLook } from './Dialog.look.native';
import { DIALOG_PLACEMENT } from './Dialog.placement.metrics';
import type { UiTheme } from '../../../tokens/theme';

export interface DialogPlacementOptions {
  /** The room left free above the dialog at every width, in dp. */
  topOffset?: number;
  /** The end panel's width in dp, from 900dp. Left out, it is as wide as its content. */
  endWidth?: number;
  /**
   * From 900dp, two columns, in dp: the `media` column with the footer under
   * it, and the `content` column beside it; `wideMedia` is the media column's
   * width from 1536dp. Name the children with `DIALOG_COLUMN`, and leave
   * `endWidth` out: the panel is as wide as the two.
   */
  columns?: { media: number; content: number; wideMedia?: number };
  /** Under 900dp, the footer (`DialogActions`) is folded away: still mounted, out of reach. */
  footerHidden?: boolean;
}

/** What `Dialog` tells a placement about the screen it is drawn on. */
export interface DialogPlacementWindow {
  width: number;
  height: number;
  /** The device's safe area; none with no provider above. */
  insets?: EdgeInsets | null;
  /** The bottom inset left to clear; none where the caller's `style` pads the bottom itself. */
  safeBottom?: number;
}

/** The value of `Dialog`'s `placement`: the look, placed by the window's size. */
export interface DialogPlacement {
  (theme: UiTheme, look: DialogLook, window: DialogPlacementWindow): DialogLook;
  /** With `footerHidden`, at every width: `Dialog` tells a caller's own rows from its footer. */
  foldsFooter?: boolean;
}

/** The insets padded inside the paper; a side is named only where there is one, or it beats the caller's `padding`. */
function insidePadding(left: number, right: number, bottom = 0) {
  return {
    ...(left ? { paddingLeft: left } : null),
    ...(right ? { paddingRight: right } : null),
    ...(bottom ? { paddingBottom: bottom } : null),
  };
}

/**
 * The web's grid, with no grid: at the end the paper keeps the content
 * column's width clear and that column lies over it, so the children stay
 * siblings in one column whatever the width.
 */
function aroundColumns(content: number, end: boolean, right: number, bottom: number): NonNullable<DialogLook['columns']> {
  const inset = DIALOG_PLACEMENT.closeInsetPx;
  const filling: ViewStyle = { flexShrink: 1, minHeight: 0 };
  if (!end) return { media: { flexGrow: 0, ...filling }, content: { flexGrow: 1, ...filling }, close: {} };
  return {
    media: { flexGrow: 1, ...filling },
    content: { position: 'absolute', top: 0, bottom, right, width: content },
    close: { position: 'absolute', top: inset, right: inset + right, zIndex: DIALOG_PLACEMENT.closeZIndex },
  };
}

/** The end panel's size with its two columns; a given `endWidth` wins over their sum. */
function columnsPaper(
  { media, content, wideMedia = media }: NonNullable<DialogPlacementOptions['columns']>,
  width: number,
  right: number,
  endWidth: number | undefined,
): ViewStyle {
  const mediaWidth = width >= DIALOG_PLACEMENT.wideFromPx ? wideMedia : media;
  return { width: endWidth ?? mediaWidth + content + right, paddingRight: content + right };
}

/** What `columns` and `footerHidden` ask of the panel at this width. */
function arranged(
  { columns, footerHidden, endWidth }: DialogPlacementOptions,
  { width, end, right, bottom = 0 }: { width: number; end: boolean; right: number; bottom: number | undefined },
) {
  return {
    footerHidden: footerHidden && !end,
    columns: columns && aroundColumns(columns.content, end, right, bottom),
    paper: end && columns ? columnsPaper(columns, width, right, endWidth) : null,
  };
}

/** The web's `placeByWidth`, from the window: full under 390dp, a sheet at the foot, from 900dp the end panel. */
export function placeByWidth(options: DialogPlacementOptions = {}): DialogPlacement {
  const { topOffset = 0, endWidth } = options;
  const placement: DialogPlacement = (theme, look, { width, height, insets, safeBottom }) => {
    const { top, left, right } = { top: 0, left: 0, right: 0, ...insets };
    // The device's own top is never drawn over, whatever the host asks for.
    const above = Math.max(topOffset, top);
    const end = width >= DIALOG_PLACEMENT.endFromPx;
    const foot = !end && width >= DIALOG_PLACEMENT.footFromPx;
    const most = Math.min((height * DIALOG_PLACEMENT.footMaxHeightPercent) / 100, height - above);
    const radius = foot ? look.radius : 0;
    const split = arranged(options, { width, end, right, bottom: safeBottom });
    return {
      footerHidden: split.footerHidden,
      columns: split.columns,
      radius,
      squareFoot: true,
      // The end panel stops short of the other edge's inset; its own edge's is padded inside it.
      overlay: { flex: 1, paddingTop: above, paddingLeft: end ? left : 0, justifyContent: 'flex-end', alignItems: 'flex-end' },
      paper: {
        ...look.paper,
        backgroundColor: theme.palette.background.default,
        borderRadius: radius,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        width: end ? endWidth : '100%',
        maxWidth: '100%',
        height: foot ? undefined : '100%',
        maxHeight: foot ? most : '100%',
        // Gives way when the keyboard takes room from the sheet.
        flexShrink: 1,
        ...insidePadding(end ? 0 : left, right, safeBottom),
        ...split.paper,
      },
    };
  };
  if (options.footerHidden) placement.foldsFooter = true;
  return placement;
}
