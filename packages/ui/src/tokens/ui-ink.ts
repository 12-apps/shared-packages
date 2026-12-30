import type { Theme } from '@mui/material/styles/index.js';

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

/**
 * The colours with no palette role, as ONE object a host can replace set by set.
 * Apart from `./ink.ts`, whose roles every component asks for: only the
 * component that draws one of these sets loads them (FUT-9367).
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
