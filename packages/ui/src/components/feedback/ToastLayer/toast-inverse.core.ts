import { TOAST_INVERSE_ALPHA } from './ToastLayer.metrics';
import { alpha } from '../../../tokens/color';
import { contrastText } from '../../../tokens/ink-over';
import { neutralTones, type GreyTheme } from '../../../tokens/neutral-tones';
import { edgeOnSurfaces, INK_ENDS } from '../../form/Button/Button.hover';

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
 * light card, moved on to 3:1 where the step falls short (the warning on a
 * light card): the mark is the only sign of the kind of toast. `palette` is the
 * turned one, its paper the card's ground.
 */
export function signalMark(
  colour: { light: string; dark: string },
  palette: { mode: 'light' | 'dark'; background: { paper: string } },
): string {
  return edgeOnSurfaces(palette.mode === 'dark' ? colour.light : colour.dark, [palette.background.paper], INK_ENDS);
}
