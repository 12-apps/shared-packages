import type { Theme } from '@mui/material/styles/index.js';

import { onGrounds, roleOnGrounds } from './palette-role';
import type { DeclaredRole } from './declared-role';
import type { ColorValue, MuiColor } from './vocabulary';

/**
 * `@12-apps/ui/tokens` keeps its whole surface here. The vocabulary itself —
 * the size and colour unions and their runtime lists — lives in
 * `./vocabulary`, which imports nothing, so the native renderer can read it
 * without this file's MUI `Theme` import following it into `dist/types-native`.
 */
export * from './vocabulary';
export { headingMetrics } from './typography';
// The renderer-neutral theme and the colour arithmetic behind it, so a web
// host can build a `UiTheme` from the same module path a native one does.
export * from './theme';
export * from './breakpoints';
export * from './color';
// The relative-size vocabulary every component writes its sizes in (FUT-2585).
export { rem, rems, remPx, resetRootFontCache, sxRem } from './relative';
// Every colour by role (FUT-2593): ink roles, neutral tones, the named sets.
export * from './ink';
export * from './ink.core';
// The surface and soft-signal roles (FUT-3098): `surfaces`, `softSignal`.
export * from './surfaces';
export { DEFAULT_FIELD_RADIUS, fieldRadius, fieldRadiusOverrides, fieldRadiusPx, fieldRootStyles } from './field-radius';
export {
  asFieldSize,
  DEFAULT_FIELD_HEIGHT,
  FIELD_BORDER_WIDTH,
  FIELD_HEIGHT_SCALE,
  fieldBorder,
  fieldControlStyles,
  fieldHeight,
  fieldHeightOverrides,
  fieldHeightPx,
  fieldHeightRem,
  fieldOverrides,
  fieldTextFieldStyles,
  mergeMuiComponents,
} from './field-height';
// The theme's density knob (FUT-2764): the factor table, the resolver, the
// per-repository override and the standalone entry for a host that builds
// `createTheme()` directly. `DensityLevel`/`ResolvedDensity` are already
// exported above, through `./theme`.
export {
  DEFAULT_DENSITY,
  DENSITY_FACTOR,
  densityFieldHeight,
  densityFontSize,
  densitySpacingUnit,
  densityThemeOptions,
  resolveDensityFactor,
  useDensity,
} from './density';
// The contrast a theme declares and the one walk that holds a pair at it
// (FUT-8028); `UiContrast` is already exported above, through `./theme`.
export { resolveContrast, themeContrast } from './contrast';
export { holdContrast, pageGrounds, type Absolutes } from './hold-contrast';
// The fill of a hovered solid (FUT-8028), and MUI's own solids put on it.
export { solidRole, themeHoverFill, type SolidTheme } from './palette-role';
export { seriesInk } from './series-ink';
export { hoverFillOverrides } from './hover-overrides';
// The IconButton/Chip geometry overrides density threads through both
// consumption paths (FUT-2766), and Checkbox/Radio/Switch's (FUT-2767) and
// ToggleButton/Tab/TableCell/PaginationItem/Slider's (FUT-2768) — exported
// standalone too, for a host that wants just these components' overrides
// without the rest of density.
export {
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
} from './density-overrides';

export interface Accent {
  main: string;
  light: string;
  dark: string;
  contrastText: string;
  /** The fill of a hovered solid; read it with `themeHoverFill`. */
  hover?: string;
  /** The pair as the host typed it; read it with `tintOf`. */
  declared?: DeclaredRole;
}

export function accentFor(theme: Theme, color: ColorValue): Accent {
  if (color === 'neutral') {
    const grey = theme.palette.grey;
    // No palette key holds it, so a gradient Card hands it to nobody: it is calculated on the stops here.
    return roleOnGrounds(onGrounds(theme), {
      // Explicit fallbacks: the ramp is indexed, and under
      // `noUncheckedIndexedAccess` every stop is `string | undefined`.
      main: grey[600] ?? '#757575',
      light: grey[400] ?? '#bdbdbd',
      dark: grey[800] ?? '#424242',
      // Grey 600 carries white text in both themes.
      contrastText: '#fff',
    });
  }
  // Past the `neutral` return, `paletteKey` can only produce a `MuiColor` — but
  // its signature still admits `'grey'`, and TS cannot narrow a return type by
  // the argument. Naming the key here keeps the accent branch honestly typed
  // instead of casting the hole shut.
  const key: MuiColor = color === 'danger' ? 'error' : color;
  return theme.palette[key];
}
