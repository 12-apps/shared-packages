import { brandPaint, type FillRole, type FillTheme, isBrand } from './brand-fill';
import { blend, isReadable } from './color';
import { resolveContrast } from './contrast.core';
import { absoluteOver, type Absolutes, paintedOver, stepUntilHeld, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { DARK_TEXT_PRIMARY, inkOver, LIGHT_TEXT_PRIMARY } from './ink-over';
import { fillAround, type SurfaceKeys } from './page-around';
import { remember } from './remember';

/** `ink` where it reads at the theme's number on every one of `grounds`, what a label really stands on, else the absolute that reads better there. */
export const inkHeldOn = (theme: Pick<FillTheme, 'contrast'>, ink: string, grounds: readonly string[], absolutes: Absolutes): string => {
  const { brand } = resolveContrast(theme.contrast);
  return worstRatio(ink, grounds, brand) >= brand ? ink : absoluteOver(grounds, absolutes);
};

/** What shows through a see-through surface: the fill of the `Box` around it, else the page and the paper. */
export const behind = (theme: FillTheme & SurfaceKeys): readonly string[] =>
  (fillAround(theme) ?? [theme.palette.background.default, theme.palette.background.paper]).filter(isReadable);

/** `ink` on a see-through `wash`, or on none, read on what shows through it ({@link behind}). */
export const inkThrough = (theme: FillTheme & SurfaceKeys, ink: string, absolutes: Absolutes, wash = 'rgba(0, 0, 0, 0)'): string =>
  inkHeldOn(theme, ink, paintedOver([wash], behind(theme)), absolutes);

/**
 * A brand's role for a surface that runs between its shades (FUT-8028): the solid's own fill, ink
 * and hover, and a `light` that ink reads on. The brand's ink is chosen for its `main` alone, so a
 * gradient that starts at `light` has to move that stop, never the ink or the `main`. `runInk` is the
 * ink on the whole run. A signal, and a `light` with no ratio to read (`var(--x)`), keep their colours.
 */
export const brandRamp = <T extends FillRole>(theme: FillTheme, color: string, role: T): T & { runInk: string } => {
  if (!isBrand(color)) return { ...role, runInk: role.contrastText };
  const { fill, ink, hover } = brandPaint(theme, role);
  const solid = { ...role, main: fill, contrastText: ink, hover, runInk: ink };
  const { light } = role;
  if (light === undefined || !isReadable(light) || !isReadable(fill)) return solid;
  const over = [theme.palette.background.default, theme.palette.background.paper].filter(isReadable);
  const reads = (stop: string): number => worstRatio(ink, paintedOver([stop], over), 1);
  // A stated ink may miss the number on its own colour: the stop then reads as well as that colour does.
  const min = Math.min(resolveContrast(theme.contrast).brand, reads(fill));
  return { ...solid, light: stepUntilHeld(light, reads, min, { white: LIGHT_TEXT_PRIMARY, black: DARK_TEXT_PRIMARY }) };
};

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
