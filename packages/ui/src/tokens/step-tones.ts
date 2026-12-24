import { blend, decomposeColor, getContrastRatio } from './color';
import { resolveContrast, type UiContrastOptions } from './contrast.core';
import { type Around, keptLine, onCardStops } from './held-line';
import { DARK_TEXT_PRIMARY, inkOver, LIGHT_TEXT_PRIMARY, type InkChoices } from './ink-over';

/** The slice of a theme both renderers share: MUI's on the web, `UiTheme` on native. */
export interface StepTonesTheme extends Around {
  palette: Around['palette'] & {
    mode: 'light' | 'dark';
    grey: Record<300 | 400 | 600 | 700 | 800, string>;
    text: { primary: string; secondary: string; disabled: string };
  };
  contrast?: UiContrastOptions;
}

/**
 * The fills of a numbered step that is neither done nor current (FUT-7124).
 *
 * The grey ramp is the same in both modes while `text.*` follows the mode, so a
 * fixed light step put near-white digits on light grey in dark mode. Light mode
 * keeps its two tones; dark mode takes the dark end of the ramp, lighter under
 * the pointer. On the stops of a gradient Card each is kept as visible as the page's, up to `nonText` (FUT-8028).
 */
export function stepFills(theme: StepTonesTheme): { idle: string; hover: string; disabled: string } {
  const { palette } = theme;
  const dark = palette.mode === 'dark';
  return {
    /** The idle circle and the idle connector. */
    idle: keptLine(theme, dark ? palette.grey[700] : palette.grey[300]),
    /** The idle circle under the pointer. */
    hover: keptLine(theme, dark ? palette.grey[600] : palette.grey[400]),
    /** The disabled circle: a step darker at night, where a theme's disabled ink is dim. */
    disabled: keptLine(theme, dark ? palette.grey[800] : palette.grey[300]),
  };
}

/** The contrast `ink` paints at on `fill`: a translucent ink is composited first. */
function paintedContrast(ink: string, fill: string): number {
  return getContrastRatio(blend(fill, ink, decomposeColor(ink).values[3] ?? 1), fill);
}

/**
 * A digit's ink over a step's fill. Light mode states `lightInk` as it always
 * has, unless a gradient Card moved the fill from under it. Dark mode takes whichever of `lightInk` and {@link inkOver}'s answer
 * paints better, and under the theme's `contrast.text` whichever ink paints
 * best: `inkOver`'s margin would hold a theme's off-white at 4.24:1 where white
 * reads 4.61:1. The scores here are of the composited ink, so the 87% dark ink
 * never wins as if it were solid black.
 */
export function stepInkOver(theme: StepTonesTheme, fill: string, lightInk: string, inks?: InkChoices): string {
  const { text } = resolveContrast(theme.contrast);
  if (theme.palette.mode !== 'dark' && !(onCardStops(theme) && paintedContrast(lightInk, fill) < text)) return lightInk;
  const kept = inkOver([fill], lightInk, text, inks);
  const { light, dark } = inks ?? { light: LIGHT_TEXT_PRIMARY, dark: DARK_TEXT_PRIMARY };
  try {
    const better = (best: string, ink: string): string =>
      paintedContrast(ink, fill) > paintedContrast(best, fill) ? ink : best;
    const held = better(kept, lightInk);
    if (paintedContrast(held, fill) >= text) return held;
    return [light, dark].reduce(better, held);
  } catch {
    return kept;
  }
}

/**
 * A disabled step's digit ink (FUT-8133). Light mode keeps `text.disabled`, and
 * so does a night theme whose disabled ink still shows on the step's disabled
 * fill. A host's night colours can solve that ink for the page, not for this
 * circle (1.74:1), so under `contrast.nonText` the muted body ink stands in.
 */
export function stepDisabledInk(theme: StepTonesTheme, inks?: InkChoices): string {
  const { mode, text } = theme.palette;
  const fill = stepFills(theme).disabled;
  const { nonText } = resolveContrast(theme.contrast);
  if (mode !== 'dark' && !(onCardStops(theme) && paintedContrast(text.disabled, fill) < Math.min(nonText, paintedContrast(text.disabled, theme.palette.grey[300])))) {
    return text.disabled;
  }
  try {
    const shows = [text.disabled, text.secondary].find((ink) => paintedContrast(ink, fill) >= nonText);
    return shows ?? stepInkOver(theme, fill, text.primary, inks);
  } catch {
    return text.disabled;
  }
}
