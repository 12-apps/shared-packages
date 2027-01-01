import type { Theme } from '@mui/material/styles/index.js';

import { cardGround, surfaceGround, tileGround, type Ground } from './mapGround';
import { groundStops, mapInk } from './MapPreview.ink';
import { CONTROL_FACE, MARKER } from './MapPreview.metrics';
import type { MapType } from './MapPreview.types';
import { uiInk } from '../../../tokens/ui-ink';
import { roleGradient } from '../../../tokens/role-paint';
import { rem } from '../../../tokens/relative';

const cssGradient = (ground: Ground): string => roleGradient(135, ...groundStops(ground));

export const cardBackground = (theme: Theme): string => cssGradient(cardGround(theme.palette.background.paper, false));

export const surfaceBackground = (mapType: MapType, theme: Theme): string =>
  cssGradient(surfaceGround(mapType, theme, uiInk(theme).mapSurface));

export const tileBackground = (mapType: MapType, theme: Theme): string =>
  cssGradient(tileGround(mapType, theme, uiInk(theme).mapSurface));

/** The inks on a map of `mapType`. */
export const inkOf = (theme: Theme, mapType: MapType): ReturnType<typeof mapInk> =>
  mapInk(theme, mapType, uiInk(theme).mapSurface, theme.palette.error);

export const bounceKeyframes = (theme: Theme) =>
  ({
    '0%, 100%': { transform: 'translateY(0)' },
    '50%': { transform: `translateY(${rem(theme, MARKER.bounce)})` },
  }) as const;

/** Where a piece ends, one gap clear of the column of controls. */
export const clearOfControls = (theme: Theme): string =>
  `calc(${theme.spacing(2)} + ${rem(theme, CONTROL_FACE)} + ${theme.spacing(1)})`;
