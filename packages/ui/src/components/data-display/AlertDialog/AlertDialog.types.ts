import type { DialogProps as MuiDialogProps } from '@mui/material/Dialog/index.js';

import type { AlertDialogBaseProps } from './AlertDialog.base';

export interface AlertDialogProps
  extends Omit<MuiDialogProps, keyof AlertDialogBaseProps>,
    AlertDialogBaseProps {}
