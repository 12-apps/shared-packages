import { blend } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { declaredPair } from '../../../tokens/declared-role';
import { inkOn, worstRatio } from '../../../tokens/hold-contrast';
import { heldSolid, heldStops, inksFrom } from '../../../tokens/pair';
import { type SolidShades, type SolidTheme, themeEnds } from '../../../tokens/palette-role';

/**
 * WHAT A GRADIENT CARD PAINTS, AND WHAT THAT PUTS BEHIND ITS CONTENT (FUT-8028).
 *
 * The Card is not the page, so nothing on it can be calculated from the page: a neutral solid that
 * stands on white sank into the indigo. The Card's own stops are the `grounds` of the theme its
 * children read, on both renderers, and the one calculation (`tokens/pair.ts`) does the rest.
 *
 * The stops are the roles as typed under the ink that reads on every one of them, and move only where
 * no ink does. So what lies bare on the Card and is not calculated reads as it did. A see-through stop
 * is the colour it shows on the paper under the Card.
 */
export interface CardGradient {
  ink: string;
  rest: string[];
  hover: string[];
  /** Every colour the content can have behind it, the middle of each run included. */
  grounds: string[];
  /** The same colours as the theme typed them, one for one with `grounds`. */
  typed: string[];
}

const run = (stops: readonly string[]): string[] => [
  ...stops,
  ...stops.slice(1).map((stop, i) => blend(stops[i] ?? stop, stop, 0.5)),
];

/** The first ink that reads at `text` on every stop as typed (the stated one, then the theme's own), else the one that reads best. */
const inkOnTyped = (inks: readonly string[], stops: readonly string[], text: number): string => {
  const reads = inks.map((ink) => worstRatio(ink, stops, Infinity));
  return inks[reads.findIndex((ratio) => ratio >= text)] ?? inks[reads.indexOf(Math.max(...reads))] ?? '';
};

/** The gradient over `roles`, one stop each: the web's has two, and React Native paints the first alone. */
export function cardGradient(theme: SolidTheme, roles: ReadonlyArray<SolidShades>, interactive: boolean): CardGradient {
  const { paper, default: page } = theme.palette.background;
  const [ratios, ends] = [resolveContrast(theme.contrast), themeEnds(theme)];
  const typed = roles.map((role) => inkOn(declaredPair(role).main, paper));
  const stated = declaredPair(roles[0] ?? { main: paper, contrastText: '' }).contrastText;
  const { ink, fills: rest } = heldStops(typed, inkOnTyped(inksFrom(stated, ends), typed, ratios.text), [], ratios, ends);
  const stands = (fill: string): number => Math.min(ratios.nonText, worstRatio(fill, [page, paper], ratios.nonText));
  // One ink at rest and hovered: a `dark` it does not read on gives way to a step of the stop itself, and
  // where that step sinks into the page under `nonText` the stop stays: the Card's lift and shadow tell.
  const hoverOf = (main: string, dark: string): string => {
    const role = { main, contrastText: ink, dark: worstRatio(ink, [dark], ratios.text) >= ratios.text ? dark : main };
    const held = heldSolid(role, [], ratios, ends);
    const kept = held.contrastText === ink && (held.hover === dark || stands(held.hover) >= stands(main));
    return kept ? held.hover : main;
  };
  const darks = roles.map((role, i) => inkOn(role.dark ?? rest[i] ?? paper, paper));
  const hover = interactive ? rest.map((stop, i) => hoverOf(stop, darks[i] ?? stop)) : rest;
  const both = (still: string[], hovered: string[]): string[] => [...run(still), ...(interactive ? run(hovered) : [])];
  return { ink, rest, hover, grounds: both(rest, hover), typed: both(typed, darks) };
}
