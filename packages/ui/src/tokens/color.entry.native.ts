/**
 * `@12-apps/ui/tokens/color` on React Native: the same two files as the web's (`./color.entry.ts`). It is a file of its
 * own because the native declarations are emitted from the `*.native.ts` files.
 */
export * from './color';
export { resolveContrast } from './contrast.core';
export type { ContrastLevel, DisabledLabelRange, UiContrast, UiContrastOptions } from './contrast.core';
