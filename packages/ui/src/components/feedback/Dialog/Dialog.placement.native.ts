import type { DialogLook } from './Dialog.look.native';
import { DIALOG_PLACEMENT } from './Dialog.placement.metrics';
import type { UiTheme } from '../../../tokens/theme';

export interface DialogPlacementOptions {
  /** The room left free above the dialog at every width, in dp. */
  topOffset?: number;
  /** The end panel's width in dp, from 900dp. Left out, it is as wide as its content. */
  endWidth?: number;
}

/** The value of `Dialog`'s `placement`: the look, placed by the window's size. */
export type DialogPlacement = (
  theme: UiTheme,
  look: DialogLook,
  window: { width: number; height: number },
) => DialogLook;

/** The web's `placeByWidth`, from the window: full under 390dp, a sheet at the foot, from 900dp the end panel. */
export function placeByWidth({ topOffset = 0, endWidth }: DialogPlacementOptions = {}): DialogPlacement {
  return (theme, look, { width, height }) => {
    const end = width >= DIALOG_PLACEMENT.endFromPx;
    const foot = !end && width >= DIALOG_PLACEMENT.footFromPx;
    const most = Math.min((height * DIALOG_PLACEMENT.footMaxHeightPercent) / 100, height - topOffset);
    return {
      radius: foot ? look.radius : 0,
      squareFoot: true,
      overlay: { flex: 1, paddingTop: topOffset, justifyContent: 'flex-end', alignItems: 'flex-end' },
      paper: {
        ...look.paper,
        backgroundColor: theme.palette.background.default,
        borderRadius: foot ? look.radius : 0,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        width: end ? endWidth : '100%',
        maxWidth: '100%',
        height: foot ? undefined : '100%',
        maxHeight: foot ? most : '100%',
        // Gives way when the keyboard takes room from the sheet.
        flexShrink: 1,
      },
    };
  };
}
