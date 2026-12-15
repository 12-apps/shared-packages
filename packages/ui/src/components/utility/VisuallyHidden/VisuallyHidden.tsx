import Box from '@mui/material/Box/index.js';
import React from 'react';

import type { VisuallyHiddenProps } from './VisuallyHidden.types';
import { resolveTestId } from '../../../platform/test-id';
import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';

/**
 * Text a screen reader hears and the screen does not draw, such as the unit of
 * a bare number. The package's one clip pattern (`platform/visually-hidden`):
 * one pixel, clipped to nothing, out of the flow — never `display: none` or
 * `visibility: hidden`, which hide it from assistive technology too.
 */
export const VisuallyHidden: React.FC<VisuallyHiddenProps> = ({ children, id, ...testIdProps }) => (
  <Box component="span" id={id} data-testid={resolveTestId(testIdProps)} sx={VISUALLY_HIDDEN_SX}>
    {children}
  </Box>
);
