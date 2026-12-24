import { mix } from './color';
import { resolveContrast } from './contrast.core';
import { type DeclaredRole, tintOf, tintStep } from './declared-role';
import { type MovedGrounds, nearestToward, STEP, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { surfaceAround, type SurfaceKeys } from './page-around';
import { type SolidTheme, themeEnds } from './palette-role';

type Around = SolidTheme & SurfaceKeys & { pageTheme?: SolidTheme };
type Shade = 'main' | 'light' | 'dark';

interface Role {
  main: string;
  light?: string;
  dark?: string;
  declared?: DeclaredRole;
}

interface RunOptions {
  /** The ratio every step is held at: the theme's `nonText`, or its `text` where the run paints words. */
  as?: 'text' | 'nonText';
}

/** Every colour a gradient between `stops` passes through, a step of the calculation apart. */
const throughOf = (stops: readonly string[]): string[] =>
  stops.flatMap((stop, i) => {
    const next = stops[i + 1];
    return next === undefined ? [stop] : Array.from({ length: Math.round(1 / STEP) }, (_, step) => mix(stop, next, step * STEP));
  });

const weakest = (stops: readonly string[], ground: string, min: number): number => Math.min(...throughOf(stops).map((color) => worstRatio(color, [ground], min)));

/** Whether a step of `run` reads under `min` on a ground, and under its own ends there or the weakest step of the run as typed. */
const sinks = (run: readonly string[], typed: readonly string[], { grounds, typedOn }: MovedGrounds, min: number): boolean =>
  grounds.some((ground, i) => {
    const now = weakest(run, ground, min);
    // Under both of its ends: the run passes through the ground's own colour.
    const crosses = run.every((stop) => now < worstRatio(stop, [ground], min));
    return now < min && (crosses || now < weakest(typed, typedOn[i] ?? ground, min));
  });

/** `run` with every stop taken toward `end` until it reads `min` on `grounds` from that side of them, so no step between two stops lies among them. */
const heldToward = (run: readonly string[], end: string, grounds: readonly string[], min: number): string[] => {
  const beyond = (color: string): boolean => grounds.every((ground) => worstRatio(end, [color], 1) < worstRatio(end, [ground], 1));
  const reads = (color: string): boolean => worstRatio(color, grounds, min) >= min && beyond(color);
  return run.map((stop) => (reads(stop) ? stop : nearestToward(stop, end, reads)));
};

const heldRuns = new WeakMap<object, Map<string, string[]>>();

/** The run on the grounds it sinks into: toward the theme's white or black, whichever holds it, and of two that do the one that moves it less. */
const heldRun = (run: readonly string[], grounds: readonly string[], min: number, { white, black }: { white: string; black: string }): string[] => {
  const [light, dark] = [heldToward(run, white, grounds, min), heldToward(run, black, grounds, min)];
  const reads = (held: readonly string[]): number => Math.min(min, ...grounds.map((ground) => weakest(held, ground, min)));
  const moved = (held: readonly string[]): number => Math.max(...held.map((stop, i) => worstRatio(stop, [run[i] ?? stop], 1)));
  if (reads(light) !== reads(dark)) return reads(light) > reads(dark) ? light : dark;
  return moved(light) <= moved(dark) ? light : dark;
};

/**
 * THE STOPS OF A GRADIENT DRAWN IN ONE ROLE, straight on what is around it (FUT-8028).
 *
 * On the page they are the role's own. A filled surface (a gradient Card) is painted in a role too, so a run from `main`
 * to `light` can pass through the surface's very colour, and its middle disappears though both of its ends read. Where a
 * step of the run reads there less than it did as typed, or than both of its ends, the whole run is held on one side of the surface's grounds.
 */
export const roleRun = (theme: Around, role: Role, shades: readonly Shade[], { as = 'nonText' }: RunOptions = {}): string[] => {
  const run = shades.map((shade) => role[shade] ?? role.main);
  const surface = surfaceAround(theme);
  if (!surface) return run;
  const known = heldRuns.get(theme) ?? new Map<string, string[]>();
  heldRuns.set(theme, known);
  const typed = shades.map((shade) => {
    const own = shade === 'main' ? undefined : role[shade];
    if (own === undefined || shade === 'main') return tintOf(role);
    return shade === 'light' ? tintStep({ light: own, declared: role.declared }, 'light') : tintStep({ dark: own, declared: role.declared }, 'dark');
  });
  const key = [as, ...run, ...typed].join('|');
  const before = known.get(key);
  if (before) return before;
  const min = resolveContrast(theme.contrast)[as];
  const held = sinks(run, typed, surface, min) ? heldRun(run, surface.grounds, min, { ...ABSOLUTE_INK, ...themeEnds(theme) }) : run;
  known.set(key, held);
  return held;
};
