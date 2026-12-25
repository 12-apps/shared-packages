/**
 * THE MAP'S NUMBERS, FOR BOTH RENDERERS (FUT-7843).
 *
 * Design px. The web puts each through `rem()`; a device lays them out as dp.
 */

/** The map's own height, where the host names none. */
export const DEFAULT_MAP_HEIGHT = 400;

/** One tile is drawn at one design px per world unit; six a side leave a margin to pan into. */
export const TILES = {
  perSide: 6,
  labelFontSize: 10,
  /** Tile coordinates are only legible once the grid is reasonably fine. */
  labelMinZoom: 10,
  labelOpacity: 0.3,
  borderOpacity: { light: 0.1, dark: 0.15 },
} as const;

/** The mock streets, in the px of the box that holds them. */
export const ROADS = {
  box: { top: '20%', left: '15%', width: '70%', height: '60%', opacity: 0.2 },
  paths: [
    { d: 'M 10,50 Q 30,30 50,50 T 90,50', strokeWidth: 2, opacity: 0.3 },
    { d: 'M 50,10 L 50,90', strokeWidth: 1.5, opacity: 0.3 },
    { d: 'M 20,30 L 80,70', strokeWidth: 1, opacity: 0.2 },
  ],
} as const;

export const DECORATIVE_PINS = {
  size: 20,
  opacity: 0.6,
  places: [
    { top: '30%', left: '25%' },
    { top: '65%', left: '70%' },
  ],
} as const;

export const COMPASS = { size: 40, glyph: 24, turn: '-45deg' } as const;

export const MARKER = { size: 32, centreSize: 36, bounce: -10, bounceMs: 2000 } as const;

export const SCALE_BAR = {
  width: 40,
  thickness: 2,
  cap: { width: 2, height: 6, top: -2 },
} as const;

/** The two overlays' drawings, in the user units of their own viewBox. */
export const HEAT = {
  /** The hottest point's radius; a point's weight scales it. */
  maxRadius: 30,
  maxOpacity: 0.3,
  unitsPerDegree: 10,
} as const;

export const ROUTE = {
  viewBox: '0 0 100 100',
  d: 'M 20,20 Q 40,10 50,30 T 80,80',
  strokeWidth: 3,
  dash: '5,5',
  opacity: 0.8,
  /** Marching-ants dashes, to suggest the direction of travel. */
  march: { distance: 10, ms: 1000 },
} as const;

export const SEARCH_MAX_WIDTH = 400;

/** A control's drawn face, a `small` icon button on the web. */
export const CONTROL_FACE = 32;

/** The web's column of controls: its room to the map's edges, and between two of them. */
const COLUMN = { edge: 16, gap: 8 } as const;

/** The height a web map needs for a piece this tall to stand under the five controls. */
const roomUnderControls = (piece: number): number =>
  COLUMN.edge + 5 * (CONTROL_FACE + COLUMN.gap) + piece + COLUMN.edge;

/**
 * On the web, a map under this height cuts the fifth control, so there the
 * column and the bottom row stand closer to the edges, each with a smaller gap.
 * At the normal spacing the column is whole from 192 up.
 */
export const SHORT_MAP = {
  height: COLUMN.edge + 5 * CONTROL_FACE + 4 * COLUMN.gap,
  edge: 8,
  gap: 4,
} as const;

/**
 * On the web, the bottom row ends before the controls on a map too short for the
 * scale under them, and on a narrow one too short for three lines of coordinates.
 */
export const TIGHT_MAP = {
  height: roomUnderControls(28),
  narrow: { width: 528, height: roomUnderControls(88) },
} as const;
