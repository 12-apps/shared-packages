/** A `maxWidth` in dp, as `sx` reads one: 1 or less, bar 0, is a share of the window; any other is design px, at the density's `factor`. */
export const widthCap = (cap: number, windowWidth: number, factor = 1): number =>
  cap <= 1 && cap !== 0 ? cap * windowWidth : cap * factor;
