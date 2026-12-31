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
export * from './ui-ink';
export * from './absolute-ink.core';
export * from './ink.core';
// The contrast a theme declares (FUT-8028).
export { resolveContrast, themeContrast, type ContrastLevel, type DisabledLabelRange, type UiContrast, type UiContrastOptions } from './contrast';
// The ink of a word or an icon, held at the contrast the theme declares (FUT-8230).
export * from './ink-for';
// The label of a control that is off, in the range the theme declares (FUT-9516).
export { disabledInk, type DisabledRequest, type DisabledRoles, type DisabledTheme } from './disabled-ink';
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
export { accentFor, type Accent } from './accent';
