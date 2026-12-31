import { alpha } from './color';
import { inkFor, type InkTheme } from './ink-for';
import { contrastText } from './ink-over';
import { neutralTones, type GreyTheme } from './neutral-tones';

/**
 * THE INVERSE CARD'S COLOURS (`ToastLayer`), for both renderers: its ground, the palette written in its
 * ink, and a signal's mark on it.
 */

/** The turned-over palette's alphas, all of the card's ink. */
const TOAST_INVERSE_ALPHA = {
  secondary: 0.72,
  disabledText: 0.5,
  divider: 0.24,
  hover: 0.08,
  selected: 0.16,
  focus: 0.24,
  disabled: 0.4,
  disabledBackground: 0.12,
  /** A button's border on the card, and a disabled one's label and border. */
  buttonEdge: 0.48,
  disabledEdge: 0.2,
} as const;
/** What both renderers' themes carry of what the turn reads. */
interface TurnableTheme {
  palette: GreyTheme['palette'] & { mode: 'light' | 'dark' };
}

/** The card's ground and its ink, for the screen's mode. */
export function inverseColors(theme: TurnableTheme): { ground: string; ink: string } {
  const tones = neutralTones(theme);
  const ground = theme.palette.mode === 'dark' ? tones.surface : tones.inverseSurface;
  return { ground, ink: contrastText(ground) };
}

export const turnedMode = (theme: TurnableTheme): 'light' | 'dark' => (theme.palette.mode === 'dark' ? 'light' : 'dark');

/** The palette roles written in the card's ink. */
export function inverseInks(ink: string) {
  const at = TOAST_INVERSE_ALPHA;
  return {
    text: { primary: ink, secondary: alpha(ink, at.secondary), disabled: alpha(ink, at.disabledText) },
    divider: alpha(ink, at.divider),
    action: {
      active: ink,
      hover: alpha(ink, at.hover),
      selected: alpha(ink, at.selected),
      focus: alpha(ink, at.focus),
      disabled: alpha(ink, at.disabled),
      disabledBackground: alpha(ink, at.disabledBackground),
    },
  };
}

/**
 * A signal's mark on the card: the light step on a dark card, the dark one on a
 * light card, moved on to the theme's number for a mark where the step falls short (the warning on a
 * light card): the mark is the only sign of the kind of toast. `theme` is the
 * turned one, its paper the card's ground.
 */
export const signalMark = (theme: InkTheme & { palette: { mode: 'light' | 'dark' } }, colour: { light: string; dark: string }): string =>
  inkFor(theme, { ink: theme.palette.mode === 'dark' ? colour.light : colour.dark, on: [theme.palette.background.paper], as: 'nonText' });

/** The inks and borders of a Button on the card, enabled and not. */
export const inverseButton = (ink: string) => {
  const at = TOAST_INVERSE_ALPHA;
  return {
    enabled: { color: ink, borderColor: alpha(ink, at.buttonEdge) },
    disabled: { color: alpha(ink, at.disabled), borderColor: alpha(ink, at.disabledEdge) },
  };
};
