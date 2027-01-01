import { resolveContrast, type UiContrastOptions } from './contrast.core';
import { drawnInk, labelContrast } from './progress-track';

/** The number the default theme reads the label of a {@link heldColors} button at. */
export const HELD_LABEL_MIN_CONTRAST = resolveContrast().disabledLabel.aim;

/** The tokens the held look reads — an MUI theme, or this package's `UiTheme`. */
export interface HeldTokens {
  contrast?: UiContrastOptions;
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
 * The look of a button that cannot act RIGHT NOW but stays in the tab order
 * (`aria-disabled`): a submit held while its form waits on an upload, a settings
 * card's Save while its logo uploads. It looks unavailable, the theme's
 * `action.disabledBackground` over the page, and a person still has to read WHAT
 * is held: its label is the first of `text.disabled`, `text.secondary`,
 * `text.primary` that reads there at the number the theme declares for a control
 * that is off (`contrast.disabledLabel.aim`).
 */
export function heldColors(theme: HeldTokens): HeldColors {
  const backgroundColor = drawnInk(theme.palette.action.disabledBackground, theme.palette.background.paper);
  const inks = [theme.palette.text.disabled, theme.palette.text.secondary, theme.palette.text.primary];
  const { aim } = resolveContrast(theme.contrast).disabledLabel;
  const color = inks.find((ink) => labelContrast(ink, backgroundColor) >= aim) ?? theme.palette.text.primary;
  return { backgroundColor, color: drawnInk(color, backgroundColor) };
}
