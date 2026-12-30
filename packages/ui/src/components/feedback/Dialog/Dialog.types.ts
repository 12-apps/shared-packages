import type { DialogProps as MuiDialogProps } from '@mui/material/Dialog/index.js';

import type {
  DialogActionsBaseProps,
  DialogBaseProps,
  DialogContentBaseProps,
  DialogHeaderBaseProps,
} from './Dialog.base';
import type { DialogPlacement } from './Dialog.placement';

export type {
  DialogActionsAlignment,
  DialogActionsBaseProps,
  DialogBaseProps,
  DialogBorderRadius,
  DialogContentBaseProps,
  DialogHeaderBaseProps,
  DialogSize,
  DialogVariant,
} from './Dialog.base';

/** The web `Dialog`: the shared contract, plus everything MUI's own `Dialog` takes. */
export interface DialogProps
  extends DialogBaseProps,
    Omit<MuiDialogProps, 'variant' | 'title' | keyof DialogBaseProps> {
  /**
   * Places the paper by the window's width: `placeByWidth()` of
   * `@12-apps/ui/dialog-placement`. A `drawer` or `side-panel` places itself
   * and ignores it.
   */
  placement?: DialogPlacement;
}

export type DialogHeaderProps = DialogHeaderBaseProps;

export type DialogContentProps = DialogContentBaseProps;

export type DialogActionsProps = DialogActionsBaseProps;
