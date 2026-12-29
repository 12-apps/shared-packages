import type { SxProps, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { fieldHeight } from '../../../tokens/field-height';
import { Alert, type AlertProps } from '../Alert';

import { COMPACT_ACTION_UNITS, COMPACT_PADDING_UNITS } from './CompactAlert.metrics';

export type CompactAlertProps = AlertProps;

const compactSx = (theme: Theme) => ({
  px: COMPACT_PADDING_UNITS.horizontal,
  py: COMPACT_PADDING_UNITS.vertical,
  '& .MuiAlert-action': {
    alignItems: 'flex-start',
    py: 0,
    pl: COMPACT_ACTION_UNITS.paddingLeft,
    mr: COMPACT_ACTION_UNITS.marginRight,
  },
  '& .MuiAlert-action .MuiIconButton-root': { minWidth: fieldHeight(theme), minHeight: fieldHeight(theme) },
});

/**
 * An `Alert` for a tight place, such as over a sticky foot: less air around the
 * words, and a close button as tall and as wide as a field, so that a thumb
 * finds it. It takes every prop `Alert` takes.
 */
export const CompactAlert = React.forwardRef<HTMLDivElement, CompactAlertProps>(({ sx, ...props }, ref) => (
  <Alert ref={ref} {...props} sx={[compactSx, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>} />
));

CompactAlert.displayName = 'CompactAlert';
