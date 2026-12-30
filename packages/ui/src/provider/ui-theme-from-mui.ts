import type { PaletteColor, Theme } from '@mui/material/styles/index.js';

import { accentFor } from '../tokens/accent';
import type {} from '../tokens/contrast';
import { cssLengthToPx, cssTrackingToEm } from '../tokens/css-units';
import { resolveDensityFactor } from '../tokens/density.core';
import { resolveFieldHeight } from '../tokens/field-height.core';
import { fieldRadius } from '../tokens/field-radius';
import type { DisabledRoles } from '../tokens/disabled-ink';
import type { PaletteExtras } from '../tokens/brand-palette.types';
import type { UiPaletteColor, UiTheme } from '../tokens/theme';
import { FONT_WEIGHTS, TYPE_SIZES, WEB_FONT_FAMILY, WEB_MONOSPACE_FONT_FAMILY, type UiHeadingStep } from '../tokens/type-tables';
import { HEADING_LEVELS, headingMetrics, type HeadingLevel } from '../tokens/typography';

/**
 * MUI'S THEME, READ AS OURS. Web only.
 *
 * How a web component, or a shared style resolver such as `box-layout.ts`,
 * reads the host's MUI theme in the neutral shape the native renderer reads
 * natively. The reverse, which BUILDS a MUI theme, is `mui-bridge.ts`. It is
 * a module of its own because a bundler downloads whole modules: a screen that
 * reads a theme must not pay for the density overrides that build one
 * (FUT-8337, held by `__tests__/theme-hooks.module-graph.test.ts`). It still
 * loads `fieldRadiusOverrides`, which shares `tokens/field-radius.ts` with the
 * `fieldRadius` read here.
 *
 * Field by field on purpose. A spread would carry MUI's extra keys across and
 * the native side would silently depend on one.
 */

/** The `keys` that `from` states. */
export const pick = <T extends object, K extends keyof T>(from: T, keys: readonly K[]): Pick<T, K> =>
  Object.fromEntries(keys.flatMap((key) => (from[key] === undefined ? [] : [[key, from[key]]]))) as Pick<T, K>;

/** What a solved palette states beside its roles: {@link PaletteExtras}. */
export const EXTRAS = [
  'border',
  'band',
  'shelf',
  'elevation',
  'common',
  'focus',
  'scrim',
  'shadow',
  'shadowTint',
  'scrimTint',
  'favourite',
  'favouriteWash',
  'selectedPillBorder',
  'promo',
] as const satisfies readonly (keyof PaletteExtras)[];

/** A solved role has every field it was solved with; of any other, the ones this package reads. */
const slot = (color: PaletteColor): UiPaletteColor =>
  color.outline === undefined ? pick(color, ['main', 'light', 'dark', 'contrastText', 'hover', 'ink', 'declared']) : { ...color };

function headingSteps(theme: Theme): Record<HeadingLevel, UiHeadingStep> {
  return Object.fromEntries(
    HEADING_LEVELS.map((level) => {
      const metrics = headingMetrics(theme, level);
      return [
        level,
        {
          fontSize: cssLengthToPx(metrics.fontSize, 16),
          lineHeight: metrics.lineHeight,
          letterSpacing: cssTrackingToEm(metrics.letterSpacing),
          normalWeight: metrics.normalWeight,
        },
      ];
    }),
  ) as Record<HeadingLevel, UiHeadingStep>;
}

/** The two inks of a label that is off, where the host's theme carries them; a bare MUI theme has none. */
const disabledRoles = ({ disabledOnFill, disabledOnPage }: DisabledRoles): DisabledRoles => ({
  ...(disabledOnFill === undefined ? {} : { disabledOnFill }),
  ...(disabledOnPage === undefined ? {} : { disabledOnPage }),
});

/** The host's MUI theme in the shape the native renderer reads. */
export function uiThemeFromMui(theme: Theme): UiTheme {
  const { palette } = theme;
  const unit = cssLengthToPx(theme.spacing(1), 8);
  const md = cssLengthToPx(theme.shape.borderRadius, 4);

  return {
    mode: palette.mode,
    palette: {
      mode: palette.mode,
      primary: slot(palette.primary),
      secondary: slot(palette.secondary),
      success: slot(palette.success),
      warning: slot(palette.warning),
      info: slot(palette.info),
      danger: slot(palette.error),
      neutral: accentFor(theme, 'neutral'),
      text: pick(palette.text, ['primary', 'secondary', 'disabled']),
      background: pick(palette.background, ['default', 'paper']),
      divider: palette.divider,
      action: { ...pick(palette.action, ['active', 'hover', 'selected', 'disabled', 'disabledBackground', 'focus']), ...disabledRoles(palette.action) },
      grey: pick(palette.grey, [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
      // The extras are read off a palette that states a `band`. A solved one always does, and a host that builds its own
      // MUI theme may state one too, and then gets its own extras back. On any other, `common` and the grey accents are
      // MUI's own, so they are left out.
      ...(palette.band === undefined ? {} : { ...pick(palette, EXTRAS), grey: { ...palette.grey } }),
    },
    spacing: (units: number) => units * unit,
    spacingUnit: unit,
    radius: { sm: md / 2, md, lg: md * 2, xl: md * 4, full: 9999, field: fieldRadius(theme) },
    fieldHeight: resolveFieldHeight(theme.fieldHeight),
    // A bare MUI theme (never built through `createUiTheme`/`muiThemeOptionsFrom`)
    // carries no `theme.density` — read back as `'normal'`, factor `1`.
    density: theme.density ?? resolveDensityFactor(),
    typography: {
      fontFamily: theme.typography.fontFamily ?? WEB_FONT_FAMILY,
      monospaceFontFamily: WEB_MONOSPACE_FONT_FAMILY,
      sizes: TYPE_SIZES,
      weights: FONT_WEIGHTS,
      heading: headingSteps(theme),
    },
    zIndex: pick(theme.zIndex, ['appBar', 'drawer', 'modal', 'snackbar', 'tooltip']),
    breakpoints: { ...theme.breakpoints.values },
    ...(theme.contrast ? { contrast: theme.contrast } : {}),
    ...(theme.captionFade === undefined ? {} : { captionFade: theme.captionFade }),
    ...(theme.uiSurfaces ? { uiSurfaces: theme.uiSurfaces } : {}),
  };
}
