import { cardGround, type Ground, type GroundInk, surfaceGround, tileGround } from './mapGround';
import { DECORATIVE_PINS, ROUTE, TILES } from './MapPreview.metrics';
import type { MapType } from './MapPreview.types';
import type { ContrastLevel } from '../../../tokens/contrast.core';
import { glassOf, paneOf } from '../../../tokens/glass';
import { hintPaint } from '../../../tokens/hint-paint';
import type { InkTheme } from '../../../tokens/ink-for';
import type { GreyTheme } from '../../../tokens/neutral-tones';
import { inkOnPaint, type Paints } from '../../../tokens/painted-ground';
import { type PaintedRole, roleMark } from '../../../tokens/role-paint';

/**
 * WHAT A MAP IS DRAWN IN, for both renderers (FUT-8239).
 *
 * The map paints its own ground, which is not the page's: dark for a satellite, green for a terrain. What stands on it is
 * held there, and what stands on a pane over it is held on the pane as the map shows through.
 */

/** A theme of either renderer, as far as the map reads it. */
export interface MapTheme extends InkTheme, GreyTheme {
  palette: InkTheme['palette'] &
    GreyTheme['palette'] & {
      mode: 'light' | 'dark';
      primary: PaintedRole;
      divider: string;
      text: { primary: string; secondary: string };
      action: { active: string };
    };
}

/** How much of the paper each pane is painted at, and of the divider each line. */
const PANE = { solid: 0.95, quiet: 0.9, edge: 0.2 } as const;
const CARD_EDGE = { glass: 0.1, paper: 0.18 } as const;

/** The panes that stand over the map, and the lines round them, the card and the tiles. */
export const mapPanes = ({ palette: { background, divider, mode } }: MapTheme) => ({
  /** Under the controls, the coordinates and the search field. */
  solid: glassOf(paneOf(background.paper, PANE.solid)),
  /** Under the compass and the scale. */
  quiet: glassOf(paneOf(background.paper, PANE.quiet)),
  edge: glassOf(paneOf(divider, PANE.edge)),
  tileEdge: glassOf(paneOf(divider, TILES.borderOpacity[mode])),
  cardEdge: (glass: boolean): string => glassOf(paneOf(divider, glass ? CARD_EDGE.glass : CARD_EDGE.paper)),
});

/** A ground's two stops, each as one see-through colour. */
export const groundStops = (stops: Ground): string[] => stops.map(({ color, opacity }) => glassOf(paneOf(color, opacity)));

/** The inks on a map of `mapType`, whose own colours are `surfaces`. `alarm` is the role a marker is drawn in. */
export const mapInk = (theme: MapTheme, mapType: MapType, surfaces: GroundInk, alarm: PaintedRole) => {
  const { primary, text, action, background } = theme.palette;
  const { solid, quiet } = mapPanes(theme);
  const cards = [false, true].flatMap((glass) => groundStops(cardGround(background.paper, glass)));
  const map: Paints = [cards, groundStops(surfaceGround(mapType, theme, surfaces)), groundStops(tileGround(mapType, theme, surfaces))];
  const held = (ink: string, as: ContrastLevel, paints: Paints = map, fades?: number): string => inkOnPaint(theme, { ink, paints, as, fades });
  const brand = roleMark(theme, primary);
  return {
    tileLabel: held(text.secondary, 'text'),
    coordinates: held(text.primary, 'text', [...map, solid]),
    scale: held(text.secondary, 'text', [...map, quiet]),
    compass: held(brand, 'nonText', [...map, quiet]),
    /** A control's glyph, at rest and on the whole paper it has under a pointer. */
    control: held(action.active, 'nonText', [...map, [solid, background.paper]]),
    marker: held(roleMark(theme, alarm), 'nonText'),
    pin: held(brand, 'nonText', map, DECORATIVE_PINS.opacity),
    route: held(brand, 'nonText', map, ROUTE.opacity),
    ring: held(brand, 'nonText'),
    /** The bubble that names a control or a marker. */
    hint: hintPaint(theme, map),
  };
};
