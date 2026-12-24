import type { Theme } from '@mui/material/styles/index.js';
import { alpha } from '@mui/material/styles/index.js';

import { surfaceGround, tileGround, type Ground, type GroundStop } from './mapGround';
import { CONTROL_FACE, MARKER } from './MapPreview.metrics';
import type { MapType } from './MapPreview.types';
import { blend } from '../../../tokens/color';
import { uiInk } from '../../../tokens/ink';
import { surfaceAround } from '../../../tokens/page-around';
import { rem } from '../../../tokens/relative';

const cssGradient = ([from, to]: Ground): string =>
  `linear-gradient(135deg, ${alpha(from.color, from.opacity)} 0%, ${alpha(to.color, to.opacity)} 100%)`;

/**
 * Terrain is see-through. Where the stops of a surface around moved it lies on the paper, so the marks on the map
 * keep what they are drawn on (FUT-8028).
 */
export const surfaceBackground = (mapType: MapType, theme: Theme): string => {
  const [from, to] = surfaceGround(mapType, theme, uiInk(theme).mapSurface);
  const { grounds = [], typedOn = [] } = surfaceAround(theme) ?? {};
  const covers = mapType === 'terrain' && grounds.some((ground, at) => ground !== typedOn[at]);
  const laid = (stop: GroundStop): GroundStop => ({ color: blend(theme.palette.background.paper, stop.color, stop.opacity), opacity: 1 });
  return cssGradient(covers ? [laid(from), laid(to)] : [from, to]);
};

export const tileBackground = (mapType: MapType, theme: Theme): string =>
  cssGradient(tileGround(mapType, theme, uiInk(theme).mapSurface));

export const bounceKeyframes = (theme: Theme) =>
  ({
    '0%, 100%': { transform: 'translateY(0)' },
    '50%': { transform: `translateY(${rem(theme, MARKER.bounce)})` },
  }) as const;

/** Where a piece ends, one gap clear of the column of controls. */
export const clearOfControls = (theme: Theme): string =>
  `calc(${theme.spacing(2)} + ${rem(theme, CONTROL_FACE)} + ${theme.spacing(1)})`;
