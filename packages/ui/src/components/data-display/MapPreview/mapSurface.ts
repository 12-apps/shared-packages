import type { Theme } from '@mui/material/styles/index.js';
import { alpha } from '@mui/material/styles/index.js';

import { surfaceGround, tileGround, type Ground } from './mapGround';
import { MARKER } from './MapPreview.metrics';
import type { MapType } from './MapPreview.types';
import { uiInk } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';

const cssGradient = ([from, to]: Ground): string =>
  `linear-gradient(135deg, ${alpha(from.color, from.opacity)} 0%, ${alpha(to.color, to.opacity)} 100%)`;

export const surfaceBackground = (mapType: MapType, theme: Theme): string =>
  cssGradient(surfaceGround(mapType, theme, uiInk(theme).mapSurface));

export const tileBackground = (mapType: MapType, theme: Theme): string =>
  cssGradient(tileGround(mapType, theme, uiInk(theme).mapSurface));

export const bounceKeyframes = (theme: Theme) =>
  ({
    '0%, 100%': { transform: 'translateY(0)' },
    '50%': { transform: `translateY(${rem(theme, MARKER.bounce)})` },
  }) as const;
