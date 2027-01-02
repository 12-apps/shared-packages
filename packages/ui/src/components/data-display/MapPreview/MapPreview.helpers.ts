import type { Theme } from '@mui/material/styles/index.js';

import { mapPanes } from './MapPreview.ink';
import type { MapPreviewProps } from './MapPreview.types';
import { glassOf, paneOf } from '../../../tokens/glass';
import { rem } from '../../../tokens/relative';

export { resolveMapCopy, resolveMapPreviewProps, type ResolvedMapPreviewProps } from './mapProps';

export const glassStyles = (variant: MapPreviewProps['variant'], theme: Theme) =>
  variant === 'glass'
    ? {
        background: glassOf(paneOf(theme.palette.background.paper, 0.7)),
        backdropFilter: `blur(${rem(theme, 20)})`,
        WebkitBackdropFilter: `blur(${rem(theme, 20)})`,
        border: `1px solid ${mapPanes(theme).cardEdge(true)}`,
      }
    : {};
