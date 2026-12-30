import { brandPaint, type FillRole, type FillTheme, isBrand } from './brand-fill';
import { isReadable } from './color';
import { resolveContrast } from './contrast.core';
import { absoluteOver, type Absolutes, paintedOver, stepUntilHeld, worstRatio } from './hold-contrast';
import { DARK_TEXT_PRIMARY, inkOver, LIGHT_TEXT_PRIMARY } from './ink-over';
import { fillAround, type SurfaceKeys } from './page-around';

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

/** The one ink of a gradient from one brand to another: the `first`'s, or where the theme chose it for that colour alone, one read on both. */
export const inkAcross = ({ main, contrastText, declared }: FillRole, second: FillRole): string =>
  declared?.exact && !declared.inkStated ? inkOver([main, second.main], contrastText) : contrastText;
