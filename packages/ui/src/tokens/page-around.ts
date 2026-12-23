/**
 * WHERE A FILLED SURFACE (a gradient Card) ENDS AND THE PAGE AROUND IT BEGINS (FUT-8028).
 * Which palette was handed down for which page's: `./surface-theme` writes it, {@link pageAround} reads it.
 */
const handedFor = new WeakMap<object, object>();

/** `handed`, known from here on as what a surface hands down for `page`. */
export const handedDown = <P extends object>(handed: P, page: object): P => {
  handedFor.set(handed, page);
  return handed;
};

export interface Surfaced {
  palette: object;
  heldOn?: readonly string[];
}

/**
 * The theme of the page around the filled surface `theme` was handed down by, or nothing where there is none.
 * A host's own `ThemeProvider` inside the surface is a page again: MUI spreads it over the one around it, so
 * the surface's keys come along, and only the palette tells that they are no longer this theme's.
 */
export const pageAround = <P extends Surfaced>(theme: Surfaced & { pageTheme?: P }): P | undefined =>
  theme.pageTheme && (theme.heldOn || handedFor.get(theme.palette) === theme.pageTheme.palette) ? theme.pageTheme : undefined;
