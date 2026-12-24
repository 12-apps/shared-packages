import type { MapType } from './MapPreview.types';
import type { MAP_SURFACE } from '../../../tokens/ink.core';
import { blend } from '../../../tokens/color';
import type { GroundedTheme } from '../../../tokens/hold-contrast';
import { neutralTones, type GreyTheme } from '../../../tokens/neutral-tones';
import { surfaceAround } from '../../../tokens/page-around';

/**
 * THE GROUND THE MAP STANDS ON, FOR BOTH RENDERERS (FUT-7843).
 *
 * Each ground is a two-stop diagonal gradient. The web writes it as CSS
 * (`./mapSurface`), a device draws it as SVG (`./GroundFill.native`).
 */
export interface GroundStop {
  color: string;
  opacity: number;
}

export type Ground = readonly [GroundStop, GroundStop];

type GroundInk = Record<keyof typeof MAP_SURFACE, string>;
type GroundTheme = GreyTheme & { palette: { mode: 'light' | 'dark' } };

const ground = (from: string, to: string, fromOpacity = 1, toOpacity = fromOpacity): Ground => [
  { color: from, opacity: fromOpacity },
  { color: to, opacity: toOpacity },
];

// The backdrop behind the tiles: dark for satellite, green for terrain, and
// grey for road maps, following the theme's own light/dark choice.
export const surfaceGround = (mapType: MapType, theme: GroundTheme, ink: GroundInk): Ground => {
  const tones = neutralTones(theme);
  if (mapType === 'terrain') return ground(ink.terrainFrom, ink.terrainTo, 0.2, 0.3);
  if (mapType === 'satellite' || theme.palette.mode === 'dark') {
    return ground(tones.inverseSurface, tones.raised);
  }
  return ground(tones.surface, tones.faint);
};

/**
 * {@link surfaceGround}, on the stops of a surface around. Terrain is see-through: where those stops moved it lies
 * on the paper, so the marks on the map keep what they are drawn on (FUT-8028).
 */
export const laidGround = (
  mapType: MapType,
  theme: GroundTheme & GroundedTheme & { palette: { background: { paper: string } } },
  ink: GroundInk,
): Ground => {
  const [from, to] = surfaceGround(mapType, theme, ink);
  const { grounds = [], typedOn = [] } = surfaceAround(theme) ?? {};
  if (mapType !== 'terrain' || grounds.every((stop, at) => stop === typedOn[at])) return [from, to];
  const { paper } = theme.palette.background;
  return ground(blend(paper, from.color, from.opacity), blend(paper, to.color, to.opacity));
};

export const tileGround = (mapType: MapType, theme: GroundTheme, ink: GroundInk): Ground => {
  if (mapType === 'satellite') return ground(ink.satelliteTileFrom, ink.satelliteTileTo, 0.9);
  if (mapType === 'terrain') return ground(ink.terrainTileFrom, ink.terrainTileTo, 0.1);
  const tones = neutralTones(theme);
  return ground(tones.surface, tones.faint, 0.5);
};
