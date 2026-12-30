import { NEUTRAL_RAMP } from './absolute-ink.core';
import type { RendererPalette } from './renderer-theme';

/**
 * THE NEUTRAL TONES OVER THE GREY RAMP, FOR BOTH RENDERERS (FUT-7836).
 *
 * `./ink` names MUI's `Theme`, which a device has not; a colour both builds
 * draw with (the share bar's muted fill) reads its neutral here. The web keeps
 * importing `neutralTones` from `./ink`, which re-exports this one.
 */

/** The one part of a theme these tones read: the grey ramp both renderers' themes carry. */
export interface GreyTheme {
  palette: Pick<RendererPalette, 'grey'>;
}

/** One step of the host's ramp, or the package's own where a hand-made theme leaves it out. */
export const neutralStep = (theme: GreyTheme, n: keyof typeof NEUTRAL_RAMP): string =>
  theme.palette.grey[n] ?? NEUTRAL_RAMP[n];

/**
 * The neutral scale by ROLE. The names say what a tone is for, so a component
 * reads `neutralTones(theme).track` rather than "grey 300", and a host that
 * re-greys the ramp moves every one of them together.
 */
export function neutralTones(theme: GreyTheme) {
  return {
    /** A dark chip on a light UI: a tooltip, a context menu, a code block's dark ground. */
    inverseSurface: neutralStep(theme, 900),
    /** A raised dark panel. */
    raised: neutralStep(theme, 800),
    /** A neutral control's fill. */
    strong: neutralStep(theme, 700),
    /** A neutral accent: a badge, a strong scrollbar thumb. */
    emphasis: neutralStep(theme, 600),
    /** A quiet mark: an offline dot, a secondary icon. */
    muted: neutralStep(theme, 500),
    /** An idle connector, a light scrollbar thumb. */
    subtle: neutralStep(theme, 400),
    /** An idle track, a placeholder fill. */
    track: neutralStep(theme, 300),
    /** A faint track, a light scrollbar channel. */
    faint: neutralStep(theme, 200),
    /** A light code block, a light card. */
    surface: neutralStep(theme, 100),
    /** The lightest ground. */
    canvas: neutralStep(theme, 50),
  };
}
