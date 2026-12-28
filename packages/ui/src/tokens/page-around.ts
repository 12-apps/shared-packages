/**
 * WHERE A FILLED SURFACE (a gradient Card) ENDS AND THE PAGE AROUND IT BEGINS (FUT-8028).
 * Which palette was handed down for which page's: {@link handedDown} writes it, {@link pageAround} reads it.
 */
const handedFor = new WeakMap<object, object>();

/** `handed`, known from here on as what a surface hands down for `page`. */
export const handedDown = <P extends object>(handed: P, page: object): P => {
  handedFor.set(handed, page);
  return handed;
};

/** Grounds a surface painted, and the same ones as typed, one for one. */
interface PaintedGrounds {
  grounds: readonly string[];
  typedOn: readonly string[];
}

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

/** The keys a filled surface writes: a gradient Card's own (`grounds`, which its parts calculate on), or any other painted ground's. */
export interface SurfaceKeys {
  grounds?: readonly string[];
  typedOn?: readonly string[];
  paintedOn?: PaintedGrounds;
  /** The paper of a part that stands on the page again inside a painted ground. */
  backOn?: readonly string[];
}

/** What a surface around `theme` puts behind its content; nothing where the page is what lies there. */
export const surfaceAround = (theme: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): PaintedGrounds | undefined => {
  if (!pageAround(theme)) return undefined;
  if (theme.grounds) return { grounds: theme.grounds, typedOn: theme.typedOn ?? theme.grounds };
  return theme.paintedOn?.grounds.length ? theme.paintedOn : undefined;
};

/**
 * Whether `theme` was handed down by {@link wordsAsTyped}: a word there is drawn as the theme typed it, and what
 * is judged on the page whatever lies around reads {@link pageAround}.
 */
export const isAsTyped = (theme: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): boolean =>
  !theme.grounds && theme.paintedOn?.grounds.length === 0 && pageAround(theme) !== undefined;

const typedThemes = new WeakMap<object, object>();

/**
 * `theme` for what stands on a Box that is no page (`bg="inverse"`, a role's fill, a `white` tile by night): an ink
 * moved to read on the page can move the wrong way there, so a word or an icon keeps the one the theme typed.
 * It states no ground to calculate on, for a paper inside that is drawn by anything but a Box (a Card, a menu, a
 * host's own dialog) reads the same theme, and an ink moved for the band would be lost on it.
 */
export const wordsAsTyped = <T extends Surfaced & { pageTheme?: T }>(theme: T): T => {
  const page = pageAround<T>(theme) ?? theme;
  const known = typedThemes.get(page) as T | undefined;
  if (known) return known;
  const typed = { ...page, palette: handedDown({ ...page.palette }, page.palette), pageTheme: page, paintedOn: { grounds: [], typedOn: [] } };
  typedThemes.set(page, typed);
  return typed;
};

/** What a word is held on: the surface around, or the paper of a part back on the page inside one; nothing at all where it stays as typed. */
export const wordGrounds = (theme: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): readonly string[] | undefined =>
  isAsTyped(theme) ? [] : surfaceAround(theme)?.grounds ?? theme.backOn;
