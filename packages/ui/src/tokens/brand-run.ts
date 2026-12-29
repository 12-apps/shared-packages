import type { FillRole, FillTheme } from './brand-fill';
import { behind } from './brand-ramp';
import { blend, isReadable } from './color';
import { resolveContrast } from './contrast.core';
import { paintedOver, stepUntilHeld, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { inkOver } from './ink-over';
import type { SurfaceKeys } from './page-around';
import { remember } from './remember';

/** One stop of a brand's run: a role as either renderer's palette carries it. */
interface RunRole extends FillRole {
  dark: string;
}

/** A surface that runs through brands: its ink, and the stops it paints at rest and lifted under a pointer. */
export interface BrandRun {
  ink: string;
  rest: readonly string[];
  lifted: readonly string[];
  /** Every colour it shows on the way, at rest and lifted; nothing where one of them cannot be read. */
  shows: readonly string[] | undefined;
}

const runs = remember<BrandRun>(20);

/** Where a run is read between two stops: two hues that both hold a dark ink may meet in a darker one. */
const BETWEEN = [0.25, 0.5, 0.75];

/** How far over the number the ends are held, one try after the other, where the run dips between them. */
const OVER = [1.1, 1.25, 1.5, 2, 3];

const alongRun = (stops: readonly string[]): string[] => [
  ...new Set(stops.flatMap((stop, i) => [stop, ...(i === 0 ? [] : BETWEEN.map((share) => blend(stops[i - 1] as string, stop, share)))])),
];

/** The `first` brand's ink, or where the theme chose it for that colour alone, one read on both. */
const inkAcross = ({ main, contrastText, declared }: FillRole, others: readonly FillRole[]): string =>
  others.length > 0 && declared?.exact && !declared.inkStated ? inkOver([main, ...others.map((role) => role.main)], contrastText) : contrastText;

/**
 * A surface that runs from the `first` brand through `others` (FUT-8193): one ink, and stops it reads on at the number the
 * theme declares for a text. The ink is the brand's own, and one the host states is never another. A stop that does not hold
 * it is painted in the nearest shade that does; the theme's tokens stay as they are.
 */
export const brandRun = (theme: FillTheme & SurfaceKeys, first: RunRole, ...others: readonly RunRole[]): BrandRun => {
  const roles = [first, ...others];
  const key = JSON.stringify(roles.map(({ main, dark, hover, contrastText, declared }) => [main, dark, hover, contrastText, declared?.exact, declared?.inkStated]));
  return runs(key, () => {
    const { text } = resolveContrast(theme.contrast);
    const around = behind(theme);
    const reads = (ink: string, stops: readonly string[]): number => worstRatio(ink, paintedOver(stops, around), text);
    const across = inkAcross(first, others);
    const ink = reads(across, roles.map(({ main }) => main)) >= text ? across : first.contrastText;
    // A stop's hover was chosen under its own ink: under another one it stays at rest.
    const lit = roles.map(({ main, dark, hover = dark, contrastText, declared }) => (declared?.exact && contrastText !== ink ? main : hover));
    const heldAt = (stops: readonly string[], min: number): string[] =>
      stops.map((stop) => (isReadable(stop) ? stepUntilHeld(stop, (shade) => reads(ink, [shade]), min, ABSOLUTE_INK) : stop));
    const held = (stops: readonly string[]): string[] => {
      const own = heldAt(stops, text);
      if (!own.every(isReadable) || reads(ink, alongRun(own)) >= text) return own;
      // Between two stops that hold it the ink misses by little: the ends are moved until the whole run holds it.
      const higher = OVER.map((over) => heldAt(stops, text * over));
      return higher.find((run) => reads(ink, alongRun(run)) >= text) ?? higher[higher.length - 1] ?? own;
    };
    const [rest, lifted] = [held(roles.map(({ main }) => main)), held(lit)];
    return { ink, rest, lifted, shows: [...rest, ...lifted].every(isReadable) ? [...new Set([...alongRun(rest), ...alongRun(lifted)])] : undefined };
  }, theme);
};
