import { LIGHTNESS_STEP, NEUTRALS, type NeutralStops, PAGE_BAND, SELECTED } from './brand-palette.constants';
import { cap, type Direction, lch, minContrast, type Oklch, over, rgbToOklch, WHITE } from './brand-palette.math';
import type { BrandPaletteMode } from './brand-palette.types';
import { overlayAlpha } from './raised-paper.core';

/** THE GROUND OF A SOLVED PALETTE. It is chosen first, and every ink of `./brand-palette.roles` is solved on it. */

/** One of the two colours as typed, beside its own OKLCH. */
export interface Typed extends Oklch {
  hex: string;
}

export const typed = (hex: string): Typed => ({ hex, ...rgbToOklch(hex) });

/** The page, the card and what an action paints on them. */
export interface Ground {
  mode: BrandPaletteMode;
  /** The way an ink walks to read better here. */
  dir: Direction;
  /** The mode's neutral lightnesses, moved as far as the page was. */
  stops: NeutralStops;
  page: string;
  paper: string;
  /** `page` and `paper`: what a fill is seen on. */
  flat: readonly string[];
  /** What a word, a mark and a line are held on: `flat`, and by night the {@link raisedPaper} too. */
  surfaces: readonly string[];
  hover: string;
  selected: string;
  focus: string;
}

/** The neutrals that lie on the page, `by` lighter (or darker): the gap between any two of them stays. */
const moved = (stops: NeutralStops, by: number): NeutralStops => {
  const at = ([lightness, chroma]: readonly [number, number]): readonly [number, number] => [lightness + by, chroma];
  return {
    ...stops,
    page: at(stops.page),
    paper: at(stops.paper),
    hover: at(stops.hover),
    divider: at(stops.divider),
    disabledGround: stops.disabledGround + by,
  };
};

const surfacesOf = ({ page, paper }: NeutralStops, primary: Typed): [string, string] => [
  lch(page[0], cap(page[1], primary), primary.H),
  lch(paper[0], cap(paper[1], primary), primary.H),
];

/** A step in floating point lands a hair past the end of its band. */
const EPSILON = 1e-9;

/**
 * The mode's neutrals, moved with the card (which never passes white) to the nearest page on which both fills read `nonText`, on the page and on the card. As
 * they are where they already do, and where no page of the mode's band does: a fill carries an `outline` there.
 */
function stopsUnder(mode: BrandPaletteMode, primary: Typed, secondary: Typed, nonText: number): NeutralStops {
  const today = NEUTRALS[mode];
  const [least, most] = PAGE_BAND[mode];
  const first = mode === 'dark' ? -LIGHTNESS_STEP : LIGHTNESS_STEP;
  const reach = Math.ceil((most - least) / LIGHTNESS_STEP);
  const steps = [0, ...Array.from({ length: reach }, (_, i) => [(i + 1) * first, -(i + 1) * first]).flat()];
  const inBand = (by: number): boolean => today.page[0] + by >= least - EPSILON && today.page[0] + by <= most + EPSILON && today.paper[0] + by <= 1;
  const holds = (stops: NeutralStops): boolean => {
    const surfaces = surfacesOf(stops, primary);
    return [primary, secondary].every(({ hex }) => minContrast(hex, surfaces) >= nonText);
  };
  return steps.filter(inBand).map((by) => (by === 0 ? today : moved(today, by))).find(holds) ?? today;
}

/** The paper of a card, which by night MUI lightens at elevation 1: `raisedEdgeColor(paper, 1)`, as hex. Nothing by day. */
export const raisedPaper = (mode: BrandPaletteMode, paper: string): string[] => (mode === 'dark' ? [over(WHITE, paper, overlayAlpha(1))] : []);

/** The grounds two colours are painted on, in `mode`, at the theme's `nonText`. */
export function groundOf(mode: BrandPaletteMode, primary: Typed, secondary: Typed, nonText: number): Ground {
  const stops = stopsUnder(mode, primary, secondary, nonText);
  const [page, paper] = surfacesOf(stops, primary);
  const { hover } = stops;
  return {
    mode,
    dir: mode === 'dark' ? 1 : -1,
    stops,
    page,
    paper,
    flat: [page, paper],
    surfaces: [page, paper, ...raisedPaper(mode, paper)],
    hover: lch(hover[0], cap(hover[1], secondary), secondary.H),
    selected: over(primary.hex, paper, SELECTED),
    focus: lch(hover[0] + stops.focusStep, cap(hover[1], secondary), secondary.H),
  };
}
