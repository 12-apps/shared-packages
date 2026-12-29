import type { PaletteColor, Theme } from '@mui/material/styles/index.js';

import { accentFor } from '../tokens/accent';
import type {} from '../tokens/contrast';
import { cssLengthToPx, cssTrackingToEm } from '../tokens/css-units';
import { resolveDensityFactor } from '../tokens/density.core';
import { resolveFieldHeight } from '../tokens/field-height.core';
import { fieldRadius } from '../tokens/field-radius';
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

const slot = (color: PaletteColor): UiPaletteColor => ({
  main: color.main,
  light: color.light,
  dark: color.dark,
  contrastText: color.contrastText,
  ...(color.hover ? { hover: color.hover } : {}),
  ...(color.ink ? { ink: color.ink } : {}),
  ...(color.declared ? { declared: color.declared } : {}),
});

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
      text: {
        primary: palette.text.primary,
        secondary: palette.text.secondary,
        disabled: palette.text.disabled,
      },
      background: { default: palette.background.default, paper: palette.background.paper },
      divider: palette.divider,
      action: {
        active: palette.action.active,
        hover: palette.action.hover,
        selected: palette.action.selected,
        disabled: palette.action.disabled,
        disabledBackground: palette.action.disabledBackground,
        focus: palette.action.focus,
      },
      grey: {
        50: palette.grey[50],
        100: palette.grey[100],
        200: palette.grey[200],
        300: palette.grey[300],
        400: palette.grey[400],
        500: palette.grey[500],
        600: palette.grey[600],
        700: palette.grey[700],
        800: palette.grey[800],
        900: palette.grey[900],
      },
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
    zIndex: {
      appBar: theme.zIndex.appBar,
      drawer: theme.zIndex.drawer,
      modal: theme.zIndex.modal,
      snackbar: theme.zIndex.snackbar,
      tooltip: theme.zIndex.tooltip,
    },
    breakpoints: { ...theme.breakpoints.values },
    ...(theme.contrast ? { contrast: theme.contrast } : {}),
    ...(theme.captionFade === undefined ? {} : { captionFade: theme.captionFade }),
    ...(theme.uiSurfaces ? { uiSurfaces: theme.uiSurfaces } : {}),
  };
}
