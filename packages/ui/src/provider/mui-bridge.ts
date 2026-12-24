import type { PaletteColor, Theme, ThemeOptions } from '@mui/material/styles/index.js';

import { themeContrast } from '../tokens/contrast';
import { cssLengthToPx, cssTrackingToEm, pxToCssRem } from '../tokens/css-units';
import {
  checkboxRadioDensityOverrides,
  chipDensityOverrides,
  iconButtonDensityOverrides,
  paginationItemDensityOverrides,
  sliderDensityOverrides,
  switchDensityOverrides,
  tabDensityOverrides,
  tableCellDensityOverrides,
  tabsIndicatorDensityOverrides,
  toggleButtonDensityOverrides,
} from '../tokens/density-overrides';
import { densityFontSize, resolveDensityFactor } from '../tokens/density';
import { resolveFieldHeight } from '../tokens/field-height.core';
import { fieldOverrides, mergeMuiComponents } from '../tokens/field-height';
import { fieldRadius } from '../tokens/field-radius';
import { hoverFillOverrides } from '../tokens/hover-overrides';
import { pageAround, surfaceAround } from '../tokens/page-around';
import { surfaceTheme } from '../tokens/surface-theme';
import { accentFor } from '../tokens/scales';
import {
  FONT_WEIGHTS,
  TYPE_SIZES,
  WEB_FONT_FAMILY,
  WEB_MONOSPACE_FONT_FAMILY,
  type UiHeadingStep,
  type UiPaletteColor,
  type UiTheme,
} from '../tokens/theme';
import {
  HEADING_LEVELS,
  headingMetrics,
  type HeadingLevel,
  type HeadingScaleOverrides,
} from '../tokens/typography';

/**
 * THE TWO DIRECTIONS BETWEEN MUI'S THEME AND OURS. Web only.
 *
 * `uiThemeFromMui` is how a web component — or a shared style resolver such
 * as `box-layout.ts` — reads the host's MUI theme in the neutral shape the
 * native renderer reads natively. `muiThemeOptionsFrom` is the reverse, for
 * a host that has a `UiTheme` and no MUI theme yet: `UiProvider` on the web is
 * a MUI `ThemeProvider` fed by it.
 *
 * Both are field-by-field on purpose. A spread would carry MUI's extra keys
 * across and the native side would silently depend on one.
 */

const slot = (color: PaletteColor): UiPaletteColor => ({
  main: color.main,
  light: color.light,
  dark: color.dark,
  contrastText: color.contrastText,
  ...(color.hover ? { hover: color.hover } : {}),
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

/**
 * The reverse of `headingSteps`: a `UiTheme`'s heading scale as the
 * `typography.headingScale` the web `Heading` reads. Every step is written,
 * not only the ones that differ from `HEADING_SCALE`, so the web draws exactly
 * the numbers the native `Heading` reads off the same `UiTheme`.
 */
function headingScaleFrom(steps: Record<HeadingLevel, UiHeadingStep>): HeadingScaleOverrides {
  return Object.fromEntries(
    HEADING_LEVELS.map((level) => {
      const step = steps[level];
      return [
        level,
        {
          fontSize: pxToCssRem(step.fontSize),
          lineHeight: step.lineHeight,
          // `normal`, never left out: the web merges a step over `HEADING_SCALE`
          // per metric, so a missing key would bring the default's tracking back.
          letterSpacing: step.letterSpacing === undefined ? 'normal' : `${step.letterSpacing}em`,
          normalWeight: step.normalWeight,
        },
      ];
    }),
  ) as HeadingScaleOverrides;
}

/** The host's MUI theme in the shape the native renderer reads. */
export function uiThemeFromMui(theme: Theme): UiTheme {
  const page = pageAround(theme);
  const around = surfaceAround(theme);
  if (page && around && !theme.heldOn) return surfaceTheme(uiThemeFromMui(page), around.grounds, around.typedOn, !!theme.grounds, theme.fromPage);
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
    contrast: themeContrast(theme),
    ...(theme.grounds && (page || !theme.pageTheme) ? { grounds: theme.grounds, typedOn: theme.typedOn } : {}),
    ...(theme.washedOn ? { washedOn: theme.washedOn } : {}),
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
  };
}

/** A `UiTheme` as the options MUI's `createTheme` builds the same palette from. */
export function muiThemeOptionsFrom(ui: UiTheme): ThemeOptions {
  const { palette } = ui;
  return {
    palette: {
      mode: palette.mode,
      primary: { ...palette.primary },
      secondary: { ...palette.secondary },
      success: { ...palette.success },
      warning: { ...palette.warning },
      info: { ...palette.info },
      error: { ...palette.danger },
      text: { ...palette.text },
      background: { ...palette.background },
      divider: palette.divider,
      action: { ...palette.action },
      grey: { ...palette.grey },
    },
    shape: { borderRadius: ui.radius.md },
    fieldRadius: ui.radius.field,
    fieldHeight: ui.fieldHeight,
    // Additive: FUT-2766 added IconButton's/Chip's overrides, FUT-2767 added
    // Checkbox/Radio's and Switch's, and this PR (FUT-2768) adds
    // ToggleButton/Tab/Tabs' indicator/TableCell/PaginationItem/Slider's.
    components: mergeMuiComponents(
      fieldOverrides(ui.radius.field, ui.fieldHeight),
      iconButtonDensityOverrides(),
      chipDensityOverrides(),
      checkboxRadioDensityOverrides(),
      switchDensityOverrides(),
      toggleButtonDensityOverrides(),
      tabDensityOverrides(),
      tabsIndicatorDensityOverrides(),
      tableCellDensityOverrides(),
      paginationItemDensityOverrides(),
      sliderDensityOverrides(),
      hoverFillOverrides(),
    ),
    spacing: ui.spacingUnit,
    density: ui.density,
    contrast: { ...ui.contrast },
    ...(ui.grounds ? { grounds: ui.grounds, typedOn: ui.typedOn } : {}),
    typography: {
      fontFamily: ui.typography.fontFamily ?? WEB_FONT_FAMILY,
      // MUI multiplies every `pxToRem` size by `fontSize / 14` — the lever a
      // density mode moves (`./tokens/relative.ts`). `htmlFontSize` stays
      // untouched: that is a reader's own zoom/accessibility setting, not this.
      fontSize: densityFontSize(ui.density.factor),
      // The heading scale the native `Heading` reads off `ui`; without it the
      // web fell back to `HEADING_SCALE` and a themed heading drew two sizes.
      headingScale: headingScaleFrom(ui.typography.heading),
    },
    zIndex: { ...ui.zIndex },
    breakpoints: { values: { ...ui.breakpoints } },
  };
}
