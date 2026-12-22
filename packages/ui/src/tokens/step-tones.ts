import { getContrastRatio } from './color';
import { DARK_TEXT_PRIMARY, inkOver, LIGHT_TEXT_PRIMARY, type InkChoices } from './ink-over';

/** The ratio a step's digit is held to in dark mode (WCAG's for body text). */
const DIGIT_MIN_CONTRAST = 4.5;

/** The slice of a theme both renderers share: MUI's on the web, `UiTheme` on native. */
export interface StepTonesTheme {
  palette: {
    mode: 'light' | 'dark';
    grey: Record<300 | 400 | 600 | 700 | 800, string>;
    text: { primary: string };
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

/**
 * A digit's ink over a step's fill. Light mode states `lightInk` as it always
 * has. Dark mode keeps it only while it reads on the fill ({@link inkOver}), and
 * under {@link DIGIT_MIN_CONTRAST} takes whichever ink reads best: `inkOver`'s
 * margin would hold a theme's off-white at 4.24:1 where white reads 4.61:1.
 */
export function stepInkOver(theme: StepTonesTheme, fill: string, lightInk: string, inks?: InkChoices): string {
  if (theme.palette.mode !== 'dark') return lightInk;
  const kept = inkOver([fill], lightInk, inks);
  const { light, dark } = inks ?? { light: LIGHT_TEXT_PRIMARY, dark: DARK_TEXT_PRIMARY };
  try {
    if (getContrastRatio(kept, fill) >= DIGIT_MIN_CONTRAST) return kept;
    return [light, dark].reduce(
      (best, ink) => (getContrastRatio(ink, fill) > getContrastRatio(best, fill) ? ink : best),
      kept,
    );
  } catch {
    return kept;
  }
}
