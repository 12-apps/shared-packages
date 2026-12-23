import { declaredPair } from './declared-role';

/**
 * WHAT A FILLED SURFACE (a gradient Card) HANDS DOWN, AND THE PAGE AROUND IT (FUT-8028).
 *
 * Its palette gives each brand role as the host typed it. The page's roles are calculated for the
 * page and its paper: on the brand's own stops the calculated shade only comes nearer to what is
 * behind it, and nothing there but the parts that calculate on `grounds` would make up for it.
 */
interface Pair {
  main: string;
  contrastText: string;
  declared?: { main: string; contrastText: string };
}

const isMoved = (value: unknown): value is Pair =>
  typeof value === 'object' && value !== null && 'main' in value && 'contrastText' in value && 'declared' in value && Boolean(value.declared);

const typed = new WeakMap<object, object>();

/** `palette` with each role as typed; one object for each palette, so {@link pageAround} knows it again. */
export const typedPalette = <P extends object>(palette: P): P => {
  const known = typed.get(palette) as P | undefined;
  if (known) return known;
  const roles = Object.entries(palette).map(([key, value]) => [key, isMoved(value) ? { ...value, ...declaredPair(value) } : value]);
  const handed = { ...palette, ...(Object.fromEntries(roles) as P) };
  typed.set(palette, handed);
  return handed;
};

interface Surfaced {
  palette: object;
  heldOn?: readonly string[];
}

/**
 * The theme of the page around the filled surface `theme` was handed down by, or nothing where there is none.
 * A host's own `ThemeProvider` inside the surface is a page again: MUI spreads it over the one around it, so
 * the surface's keys come along, and only the palette tells that they are no longer this theme's.
 */
export const pageAround = <P extends Surfaced>(theme: Surfaced & { pageTheme?: P }): P | undefined =>
  theme.pageTheme && (theme.heldOn || theme.palette === typedPalette(theme.pageTheme.palette)) ? theme.pageTheme : undefined;

/** `page` with `grounds` behind what is drawn, as data: only `./palette-role`'s `onGrounds` calculates on them. Any other part reads the page's palette, its roles as typed. */
export const surfaceTheme = <T extends Surfaced>(page: T, grounds: readonly string[], typedOn: readonly string[] = grounds) => ({
  ...page,
  palette: typedPalette(page.palette) as T['palette'],
  grounds,
  typedOn,
  pageTheme: page,
});
