/**
 * A PORTABLE BREAKPOINT READ: is the window narrower than `px`?
 *
 * `useCompact(600)` is `true` under 600px and `false` from 600px up, on both
 * renderers. The web asks `matchMedia` for `(max-width: <px - 0.02>px)`, which is
 * how MUI's `breakpoints.down` writes it, and follows its changes; native reads
 * `useWindowDimensions().width < px`, which follows rotation and resizing.
 *
 * A screen uses it to change WHAT it draws at a width (a step's label shown only
 * for the current step), never to size something: sizes come from the theme.
 *
 * This file imports no DOM type and no react-native: it is in both declaration
 * outputs.
 */
export type UseCompact = (px: number) => boolean;

/** The media query the web asks: `max-width` 0.02px under `px`, as MUI's `breakpoints.down` writes it. */
export function compactQuery(px: number): string {
  return `(max-width: ${px - 0.02}px)`;
}
