import type { Theme } from '@mui/material/styles/index.js';

import { alpha } from './color';
import { DARK_TEXT_PRIMARY, LIGHT_TEXT_PRIMARY, type InkChoices } from './ink-over';
import {
  ATTENTION_INK,
  CELEBRATION_GRADIENTS,
  CODE_EDITOR_CHROME,
  DATA_VIZ_NEON,
  EFFECT_GLOW,
  GLASS_SLATE,
  HIGHLIGHT_MARK,
  MAP_SURFACE,
  PANEL_SHADOW_INK,
  SOCIAL_BRAND,
  TIMING_PHASES,
} from './ink.core';
import { neutralStep, neutralTones } from './neutral-tones';

/**
 * EVERY COLOUR A COMPONENT DRAWS, BY ROLE (FUT-2593, under FUT-2585).
 *
 * A component never writes a hex, an `rgba()`, a named colour or a step on the
 * grey ramp; it asks for a ROLE, and the role reads the theme:
 *
 * - the palette's own roles, straight — `text.secondary`, `divider`,
 *   `action.hover`, a semantic `main` and its `contrastText`;
 * - the INK roles below, over the palette's two absolutes — a scrim behind a
 *   modal, a shadow's ink, a glass sheen, the ink on a photo;
 * - the NEUTRAL tones, over the grey ramp, named by what they do rather than by
 *   their step, so a host that re-greys the ramp re-greys every one;
 * - `uiInk(theme)`, the colours with no palette role at all (`./ink.core.ts`),
 *   which a host can replace through `theme.uiInk`;
 * - `surfaces(theme)` and `softSignal(theme, signal)` (`./surfaces.ts`), the
 *   grounds a board and its cards sit on and a signal's soft background,
 *   which a host can replace through `theme.uiSurfaces` / `theme.uiSoftSignal`.
 *
 * Every default is the value the component drew before, so moving a component
 * onto these changed nothing on screen. `scripts/ui-tokens-gate.mjs` refuses a
 * raw colour or a ramp step in a component from here on.
 */

export interface UiInk {
  dataVizNeon: { series: readonly string[]; ground: string; accent: string };
  timingPhases: Record<keyof typeof TIMING_PHASES, string>;
  mapSurface: Record<keyof typeof MAP_SURFACE, string>;
  codeEditor: { light: Record<keyof typeof CODE_EDITOR_CHROME.light, string>; dark: Record<keyof typeof CODE_EDITOR_CHROME.dark, string> };
  socialBrand: typeof SOCIAL_BRAND;
  celebration: { mint: readonly [string, string]; violet: readonly [string, string] };
  attention: { from: string; to: string; glow: string };
  highlightMark: string;
  glassSlate: string;
  panelShadowInk: string;
  effectGlow: { muiBlue: string; brandIndigo: string };
}

export const DEFAULT_UI_INK: UiInk = {
  dataVizNeon: DATA_VIZ_NEON,
  timingPhases: TIMING_PHASES,
  mapSurface: MAP_SURFACE,
  codeEditor: CODE_EDITOR_CHROME,
  socialBrand: SOCIAL_BRAND,
  celebration: CELEBRATION_GRADIENTS,
  attention: ATTENTION_INK,
  highlightMark: HIGHLIGHT_MARK,
  glassSlate: GLASS_SLATE,
  panelShadowInk: PANEL_SHADOW_INK,
  effectGlow: EFFECT_GLOW,
};

declare module '@mui/material/styles' {
  interface Theme {
    /** Colours with no palette role, by name. See `@12-apps/ui/tokens`' `uiInk`. */
    uiInk?: Partial<UiInk>;
  }
  interface ThemeOptions {
    /**
     * Replace any of the named colour sets `@12-apps/ui` draws with. Each set is
     * replaced WHOLE (the merge is one level deep): to change `codeEditor.dark`,
     * pass `codeEditor` with both `light` and `dark`.
     */
    uiInk?: Partial<UiInk>;
  }
}

/** The named colour sets, with the host's `theme.uiInk` layered over the defaults. */
export function uiInk(theme: Theme): UiInk {
  return { ...DEFAULT_UI_INK, ...theme.uiInk };
}

/* ── Ink roles over the palette's two absolutes ───────────────────────────── */

/** The dim laid behind a modal, a lightbox, a spotlight. */
export const scrim = (theme: Theme, opacity: number): string => alpha(theme.palette.common.black, opacity);

/** The colour of a drop shadow or a glow's dark half. */
export const shadowInk = (theme: Theme, opacity = 1): string => alpha(theme.palette.common.black, opacity);

/** A highlight: a glass edge, a shimmer, a pressed-in light. */
export const sheen = (theme: Theme, opacity = 1): string => alpha(theme.palette.common.white, opacity);

/** Ink that sits ON a photo, a gradient or a scrim — never on the page. */
export const onMedia = (theme: Theme): string => theme.palette.common.white;

/**
 * The palette's two absolutes, for the places the hue must be exactly black or
 * white: a CSS mask's opaque stop, the black `dark` tooltip.
 */
export const absoluteInk = (theme: Theme): { black: string; white: string } => ({
  black: theme.palette.common.black,
  white: theme.palette.common.white,
});

/** The ink a tooltip's bubble states for the buttons and words in it; `null` where the page's own inks read. */
export const bubbleInk = (theme: Theme, variant?: string): string | null => {
  if (variant === 'default' || variant === 'dark') return absoluteInk(theme).white;
  // The `light` bubble is white in dark mode too, where every ink is chosen for a dark page.
  return variant === 'light' && theme.palette.mode === 'dark' ? neutralTones(theme).inverseSurface : null;
};

/** The absolute that CONTRASTS with the mode's page: black in light mode, white in dark. */
export const modeInk = (theme: Theme): string =>
  theme.palette.mode === 'dark' ? theme.palette.common.white : theme.palette.common.black;

/**
 * The well of a field that sits on a tinted panel: white in light mode, so the
 * field reads as a field against the paper around it; the paper itself in dark
 * mode, where white would glare.
 */
export const fieldWell = (theme: Theme): string =>
  theme.palette.mode === 'dark' ? theme.palette.background.paper : theme.palette.common.white;

/**
 * The two inks a label is chosen between over a fill that is not one colour:
 * the palette's white, and its black at MUI's dark-text strength (0.87). At the
 * default theme they are `#fff` and `rgba(0, 0, 0, 0.87)`, exactly the pair
 * `inkOver` has always chosen between.
 *
 * Precedence: `inkOver` keeps the fill's own `contrastText` and turns to this
 * pair only when that ink loses (under 3:1, or a material gain). MUI derives
 * `contrastText` from its fixed `#fff` / `rgba(0, 0, 0, 0.87)`, not from
 * `palette.common`, so a host that wants its re-tinted inks on every fill sets
 * `contrastText` from `common` too.
 *
 * A `palette.common.black` the colour parser cannot read (a CSS variable, which
 * `tokens/color` does not support) yields MUI's default pair instead of throwing,
 * so the Button gradient renders as it did before the pair moved onto the theme.
 */
export const inkPair = (theme: Theme): InkChoices => {
  try {
    return { light: theme.palette.common.white, dark: alpha(theme.palette.common.black, 0.87) };
  } catch {
    return { light: LIGHT_TEXT_PRIMARY, dark: DARK_TEXT_PRIMARY };
  }
};

export type { InkChoices } from './ink-over';

/* ── Neutral tones over the grey ramp ─────────────────────────────────────── */

export { neutralTones } from './neutral-tones';

/** The four-stop accent a component's `neutral` colour resolves to. */
export interface NeutralAccent {
  main: string;
  light: string;
  dark: string;
  contrastText: string;
}

/**
 * The neutral the CONTROLS draw with — grey 700, pressed 800, soft 500, white
 * ink — for `Button`, `Toggle`, `RadioGroup`, `Switch`, `Slider`, `Textarea`,
 * `InputOTP`. Not `accentFor(theme, 'neutral')` (600/400/800, a badge's): the
 * controls have always been one step darker.
 */
export function controlNeutral(theme: Theme): NeutralAccent {
  return { main: neutralStep(theme, 700), dark: neutralStep(theme, 800), light: neutralStep(theme, 500), contrastText: theme.palette.common.white };
}

/** The softer neutral a notice or a progress track draws with — 500 on a 300 ground, 700 pressed. */
export function softNeutral(theme: Theme): NeutralAccent {
  const main = neutralStep(theme, 500);
  return { main, light: neutralStep(theme, 300), dark: neutralStep(theme, 700), contrastText: theme.palette.getContrastText(main) };
}
