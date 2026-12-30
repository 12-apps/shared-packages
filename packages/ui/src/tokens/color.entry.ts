/**
 * `@12-apps/ui/tokens/color`: the contrast formula and the contrast a theme declares when it states none, for code with
 * no theme and no framework (FUT-8227). `./color` and `./contrast.core` import nothing, and neither may this file
 * reach anything that does: `@12-apps/app-shell`'s root promises that it needs no framework.
 */
export * from './color';
export { resolveContrast } from './contrast.core';
export type { ContrastLevel, DisabledLabelRange, UiContrast, UiContrastOptions } from './contrast.core';
