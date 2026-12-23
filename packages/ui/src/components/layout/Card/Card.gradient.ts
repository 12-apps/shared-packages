import { blend } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { declaredPair } from '../../../tokens/declared-role';
import { inkOn } from '../../../tokens/hold-contrast';
import { heldStops } from '../../../tokens/pair';
import { type SolidShades, type SolidTheme, themeEnds } from '../../../tokens/palette-role';

/**
 * WHAT A GRADIENT CARD PAINTS, AND WHAT THAT PUTS BEHIND ITS CONTENT (FUT-8028).
 *
 * The Card is not the page, so nothing on it can be calculated from the page: a neutral solid that
 * stands on white sank into the indigo. The Card's own stops are the `grounds` of the theme its
 * children read, on both renderers, and the one calculation (`tokens/pair.ts`) does the rest.
 *
 * The stops are the roles as typed, and move only where the Card's own ink misses the theme's `text`
 * on one of them. A see-through stop is the colour it shows on the paper under the Card.
 */
export interface CardGradient {
  ink: string;
  rest: string[];
  hover: string[];
  /** Every colour the content can have behind it, the middle of each run included. */
  grounds: string[];
}

const run = (stops: readonly string[]): string[] => [
  ...stops,
  ...stops.slice(1).map((stop, i) => blend(stops[i] ?? stop, stop, 0.5)),
];

/** The gradient over `roles`, one stop each: the web's has two, and React Native paints the first alone. */
export function cardGradient(theme: SolidTheme, roles: ReadonlyArray<SolidShades>, interactive: boolean): CardGradient {
  const { paper } = theme.palette.background;
  const typed = roles.map((role) => declaredPair(role).main);
  const hovered = interactive ? roles.map((role, i) => role.dark ?? typed[i] ?? role.main) : [];
  const { ink, fills } = heldStops(
    [...typed, ...hovered].map((stop) => inkOn(stop, paper)),
    declaredPair(roles[0] ?? { main: paper, contrastText: '' }).contrastText,
    [],
    resolveContrast(theme.contrast),
    themeEnds(theme),
  );
  const rest = fills.slice(0, roles.length);
  const hover = interactive ? fills.slice(roles.length) : rest;
  return { ink, rest, hover, grounds: [...new Set([...run(rest), ...run(hover)])] };
}
