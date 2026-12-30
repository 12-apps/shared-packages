import type { EdgeInsets } from 'react-native-safe-area-context';

import type { DialogLook } from './Dialog.look.native';
import { DIALOG_PLACEMENT } from './Dialog.placement.metrics';
import type { UiTheme } from '../../../tokens/theme';

export interface DialogPlacementOptions {
  /** The room left free above the dialog at every width, in dp. */
  topOffset?: number;
  /** The end panel's width in dp, from 900dp. Left out, it is as wide as its content. */
  endWidth?: number;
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
export type DialogPlacement = (
  theme: UiTheme,
  look: DialogLook,
  window: DialogPlacementWindow,
) => DialogLook;

/** The insets padded inside the paper; a side is named only where there is one, or it beats the caller's `padding`. */
function insidePadding(left: number, right: number, bottom = 0) {
  return {
    ...(left ? { paddingLeft: left } : null),
    ...(right ? { paddingRight: right } : null),
    ...(bottom ? { paddingBottom: bottom } : null),
  };
}

/** The web's `placeByWidth`, from the window: full under 390dp, a sheet at the foot, from 900dp the end panel. */
export function placeByWidth({ topOffset = 0, endWidth }: DialogPlacementOptions = {}): DialogPlacement {
  return (theme, look, { width, height, insets, safeBottom }) => {
    const { top, left, right } = { top: 0, left: 0, right: 0, ...insets };
    // The device's own top is never drawn over, whatever the host asks for.
    const above = Math.max(topOffset, top);
    const end = width >= DIALOG_PLACEMENT.endFromPx;
    const foot = !end && width >= DIALOG_PLACEMENT.footFromPx;
    const most = Math.min((height * DIALOG_PLACEMENT.footMaxHeightPercent) / 100, height - above);
    const radius = foot ? look.radius : 0;
    return {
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
      },
    };
  };
}
