import type { Theme } from '@mui/material/styles/index.js';
import { alpha } from '@mui/material/styles/index.js';

import type { MapPreviewProps } from './MapPreview.types';
import { rem } from '../../../tokens/relative';

export { resolveMapCopy, resolveMapPreviewProps, type ResolvedMapPreviewProps } from './mapProps';

export const glassStyles = (variant: MapPreviewProps['variant'], theme: Theme) =>
  variant === 'glass'
    ? {
        background: alpha(theme.palette.background.paper, 0.7),
        backdropFilter: `blur(${rem(theme, 20)})`,
        WebkitBackdropFilter: `blur(${rem(theme, 20)})`,
        border: `1px solid ${alpha(theme.palette.divider, 0.1)}`,
      }
    : {};
