import type { MapType } from './MapPreview.types';
import type { MAP_SURFACE } from '../../../tokens/ink.core';
import { neutralTones, type GreyTheme } from '../../../tokens/neutral-tones';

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

export type GroundInk = Record<keyof typeof MAP_SURFACE, string>;
type GroundTheme = GreyTheme & { palette: { mode: 'light' | 'dark' } };

const ground = (from: string, to: string, fromOpacity = 1, toOpacity = fromOpacity): Ground => [
  { color: from, opacity: fromOpacity },
  { color: to, opacity: toOpacity },
];

/** The card under the map: the theme's paper, which lets a little of the page through, and more as glass. */
export const cardGround = (paper: string, glass: boolean): Ground => (glass ? ground(paper, paper, 0.7) : ground(paper, paper, 0.9, 0.8));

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

export const tileGround = (mapType: MapType, theme: GroundTheme, ink: GroundInk): Ground => {
  if (mapType === 'satellite') return ground(ink.satelliteTileFrom, ink.satelliteTileTo, 0.9);
  if (mapType === 'terrain') return ground(ink.terrainTileFrom, ink.terrainTileTo, 0.1);
  const tones = neutralTones(theme);
  // By night the tiles are a step up from the dark backdrop: a light tile over it is a mid grey that no ink reads on.
  return theme.palette.mode === 'dark' ? ground(tones.strong, tones.raised, 0.5) : ground(tones.surface, tones.faint, 0.5);
};
