/**
 * The numbers both renderers draw InfiniteScroll with, in design px: the web
 * hands them to `rem`/`remPx`, native multiplies them by the theme's density
 * factor.
 */
export const INFINITE_SCROLL = {
  /** How far before the end the next page is asked for, unless `threshold` says. */
  threshold: 150,
  /** The default loader's spinner. */
  loaderSize: 24,
  /** The sentinel's thickness across the scroll. */
  sentinel: 1,
} as const;

/** The tail's padding and the gap beside the spinner, in spacing units (`p: 2`, `ml: 1`, `m: 2` on the web). */
export const INFINITE_SCROLL_SPACING = { pad: 2, gap: 1 } as const;
