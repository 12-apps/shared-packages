import type { ThemeOptions } from '@mui/material/styles/index.js';

import { pxToCssRem } from '../tokens/css-units';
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
import { densityFontSize } from '../tokens/density';
import { fieldOverrides, mergeMuiComponents } from '../tokens/field-height';
import type { UiTheme } from '../tokens/theme';
import { WEB_FONT_FAMILY, type UiHeadingStep } from '../tokens/type-tables';
import { HEADING_LEVELS, type HeadingLevel, type HeadingScaleOverrides } from '../tokens/typography';
import { EXTRAS, pick } from './ui-theme-from-mui';

// The other direction, named here too so the pair reads from one place.
export { uiThemeFromMui } from './ui-theme-from-mui';

/**
 * OUR THEME, BUILT AS MUI'S. Web only.
 *
 * For a host that has a `UiTheme` and no MUI theme yet: `UiProvider` on the web
 * is a MUI `ThemeProvider` fed by `muiThemeOptionsFrom`. It carries every
 * density and field override, so only what mounts a theme imports this module;
 * what reads one imports `ui-theme-from-mui.ts`.
 *
 * Field by field on purpose, as the reading is.
 */

/**
 * A `UiTheme`'s heading scale as the `typography.headingScale` the web `Heading` reads. Every step is written,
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
      ...pick(palette, EXTRAS),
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
    ),
    spacing: ui.spacingUnit,
    ...(ui.contrast ? { contrast: ui.contrast } : {}),
    ...(ui.captionFade === undefined ? {} : { captionFade: ui.captionFade }),
    ...(ui.uiSurfaces ? { uiSurfaces: ui.uiSurfaces } : {}),
    density: ui.density,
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
