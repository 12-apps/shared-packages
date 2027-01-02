import { getContrastRatio } from './color';
import { inkOn } from './hold-contrast';
import { inkFor, type InkTheme } from './ink-for';
import { DARK_TEXT_PRIMARY, inkOver, LIGHT_TEXT_PRIMARY, type InkChoices } from './ink-over';

/** The ratio a step's digit is held to in dark mode (WCAG's for body text). */
const DIGIT_MIN_CONTRAST = 4.5;

/** The least a disabled digit is held to in dark mode: dim, and still there. */
const DISABLED_MIN_CONTRAST = 2.5;

/** The slice of a theme both renderers share: MUI's on the web, `UiTheme` on native. */
export interface StepTonesTheme {
  palette: {
    mode: 'light' | 'dark';
    grey: Record<300 | 400 | 600 | 700 | 800, string>;
    text: { primary: string; secondary: string; disabled: string };
  };
}

/**
 * The fills of a numbered step that is neither done nor current (FUT-7124).
 *
 * The grey ramp is the same in both modes while `text.*` follows the mode, so a
 * fixed light step put near-white digits on light grey in dark mode. Light mode
 * keeps its two tones; dark mode takes the dark end of the ramp, lighter under
 * the pointer.
 */
export function stepFills({ palette }: StepTonesTheme): { idle: string; hover: string; disabled: string } {
  const dark = palette.mode === 'dark';
  return {
    /** The idle circle and the idle connector. */
    idle: dark ? palette.grey[700] : palette.grey[300],
    /** The idle circle under the pointer. */
    hover: dark ? palette.grey[600] : palette.grey[400],
    /** The disabled circle: a step darker at night, where a theme's disabled ink is dim. */
    disabled: dark ? palette.grey[800] : palette.grey[300],
  };
}

/** The contrast `ink` paints at on `fill`: a translucent ink is composited first. */
function paintedContrast(ink: string, fill: string): number {
  return getContrastRatio(inkOn(ink, fill), fill);
}

/**
 * A digit's ink over a step's fill. Light mode states `lightInk` as it always
 * has. Dark mode takes whichever of `lightInk` and {@link inkOver}'s answer
 * paints better, and under {@link DIGIT_MIN_CONTRAST} whichever ink paints
 * best: `inkOver`'s margin would hold a theme's off-white at 4.24:1 where white
 * reads 4.61:1. The scores here are of the composited ink, so the 87% dark ink
 * never wins as if it were solid black.
 */
export function stepInkOver(theme: StepTonesTheme, fill: string, lightInk: string, inks?: InkChoices): string {
  if (theme.palette.mode !== 'dark') return lightInk;
  const kept = inkOver([fill], lightInk, inks);
  const { light, dark } = inks ?? { light: LIGHT_TEXT_PRIMARY, dark: DARK_TEXT_PRIMARY };
  try {
    const better = (best: string, ink: string): string =>
      paintedContrast(ink, fill) > paintedContrast(best, fill) ? ink : best;
    const held = better(kept, lightInk);
    if (paintedContrast(held, fill) >= DIGIT_MIN_CONTRAST) return held;
    return [light, dark].reduce(better, held);
  } catch {
    return kept;
  }
}

/**
 * A digit on a step's fill, the strongest of {@link stepInkOver} at the number the theme declares. One that is `off` keeps
 * that ink as it is: a disabled digit is held to no number.
 */
export const stepDigit = (theme: StepTonesTheme & InkTheme, fill: string, ink: string, { inks, off = false }: { inks?: InkChoices; off?: boolean } = {}): string => {
  const strongest = stepInkOver(theme, fill, ink, inks);
  return off ? strongest : inkFor(theme, { ink: strongest, on: [fill] });
};

/**
 * A disabled step's digit ink (FUT-8133). Light mode keeps `text.disabled`, and
 * so does a night theme whose disabled ink still shows on the step's disabled
 * fill. A host's night colours can solve that ink for the page, not for this
 * circle (1.74:1), so there the muted body ink stands in.
 */
export function stepDisabledInk(theme: StepTonesTheme, inks?: InkChoices): string {
  const { mode, text } = theme.palette;
  if (mode !== 'dark') return text.disabled;
  const fill = stepFills(theme).disabled;
  try {
    const shows = [text.disabled, text.secondary].find((ink) => paintedContrast(ink, fill) >= DISABLED_MIN_CONTRAST);
    return shows ?? stepInkOver(theme, fill, text.primary, inks);
  } catch {
    return text.disabled;
  }
}
