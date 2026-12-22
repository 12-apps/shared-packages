import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';

/**
 * A button that cannot act RIGHT NOW but stays in the tab order (`aria-disabled`):
 * a submit held while its form waits on an upload, a settings card's Save
 * while its logo uploads. It must look unavailable — the theme's disabled
 * background — and still be read: its label keeps at least 3:1 against that
 * background (a disabled control's label is exempt from WCAG, but a person
 * still has to read WHAT is held).
 */
export const HELD_LABEL_MIN_CONTRAST = 3;

/** `color` at its own alpha over `surface`, flattened to what the eye sees. */
function flatten(color: string, surface: string): string {
  const { type, values } = decomposeColor(color);
  const opacity = type === 'rgba' || type === 'hsla' ? (values[3] ?? 1) : 1;
  return blend(surface, color, opacity);
}

/** The tokens the held look reads — an MUI theme, or this package's `UiTheme`. */
export interface HeldTokens {
  palette: {
    action: { disabledBackground: string };
    background: { paper: string };
    text: { primary: string; secondary: string; disabled: string };
  };
}

export interface HeldColors {
  backgroundColor: string;
  color: string;
}

/**
 * The held look, from the theme's disabled tokens: `action.disabledBackground`
 * over the page, and the first of `text.disabled`, `text.secondary`,
 * `text.primary` that reads at {@link HELD_LABEL_MIN_CONTRAST} on it.
 */
export function heldColors(theme: HeldTokens): HeldColors {
  const backgroundColor = flatten(theme.palette.action.disabledBackground, theme.palette.background.paper);
  const inks = [theme.palette.text.disabled, theme.palette.text.secondary, theme.palette.text.primary];
  const color =
    inks.find((ink) => getContrastRatio(flatten(ink, backgroundColor), backgroundColor) >= HELD_LABEL_MIN_CONTRAST) ??
    theme.palette.text.primary;
  return { backgroundColor, color: flatten(color, backgroundColor) };
}
