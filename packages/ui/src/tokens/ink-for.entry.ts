/**
 * `@12-apps/ui/tokens/ink-for`: the contrast calls with no MUI and no renderer
 * behind them, on the web and on React Native alike. `./tokens` exports the same
 * two; this entry is for code that may not load MUI (a host's core).
 * `createUiTheme` is here because both need a theme and such code has none.
 */
export { inkFor, paintFill } from './ink-for';
export type { FillRequest, InkLayer, InkRequest, InkTheme, InkUse, InkWish } from './ink-for';
export { createUiTheme } from './theme';
export type { UiTheme, UiThemeOptions } from './theme';
