/**
 * `@12-apps/ui/tokens/brand-palette` on React Native: the same solver, whole. It has no renderer behind it, so there is
 * nothing to adapt; this file is what puts it in the native build's types, which are made from `*.native.ts` only.
 *
 * It names the three modules, never `./brand-palette`: a resolver that tries `.native` first would hand it back to itself, empty.
 */
export * from './brand-palette.core';
export * from './brand-palette.definition';
export * from './brand-palette.whole';
