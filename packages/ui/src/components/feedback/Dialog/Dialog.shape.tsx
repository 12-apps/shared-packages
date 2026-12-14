import Box from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import type React from 'react';

import type { DialogShape, DialogVariant } from './Dialog.base';
import { dialogShapeOf } from './Dialog.helpers';
import { sheetGripSx } from './Dialog.styles';
import { useStyleAboveHeldSheets } from '../../data-display/Sheet/use-style-above-held-sheets';

/**
 * THE WEB `Dialog`'s SHAPE, AND WHAT `side-panel` ADDS TO IT (FUT-6980).
 *
 * `side-panel` reads the width here, inside the package, so a screen passes one
 * variant and stays portable (ADR 0369 decision 4). `noSsr` answers on the
 * first render, so the panel never slides in as the wrong shape.
 */
export function useDialogShape(
  variant: DialogVariant,
  open: boolean,
  style: React.CSSProperties | undefined,
): { shape: DialogShape; isDrawer: boolean; rootStyle: React.CSSProperties | undefined } {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'), { noSsr: true });
  const shape = dialogShapeOf(variant, wide);
  const isDrawer = shape === 'drawer' || shape === 'sheet';
  // Both drawer shapes open at `zIndex.drawer`, lifted above a held sheet (FUT-4748).
  const rootStyle = useStyleAboveHeldSheets(open, style, isDrawer ? 'drawer' : 'modal');
  return { shape, isDrawer, rootStyle };
}

export interface SidePanelPaper {
  role: 'dialog';
  'aria-modal': true;
  'aria-label': string | undefined;
}

/**
 * What `side-panel` adds to the Drawer's paper, which MUI leaves unnamed: the
 * paper IS the dialog, so a screen reader announces it as one and
 * `focusDialogOnEntered` finds the `role="dialog"` it looks for. A string
 * `title` names it; a caller's own paper props still win.
 */
export function sidePanelPaperOf(title: React.ReactNode): SidePanelPaper {
  return {
    role: 'dialog',
    'aria-modal': true,
    'aria-label': typeof title === 'string' ? title : undefined,
  };
}

/** The `side-panel` sheet's grip: says "this is a sheet", as the kitchen's sheets do. */
export function SheetGrip(): React.JSX.Element {
  return <Box aria-hidden="true" data-dialog-grip="" sx={sheetGripSx} />;
}
