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
  /** The page as it shows under a see-through wash (a selected row, a tint); empty where the part that lays one has none. */
  washedOn?: readonly string[];
  /** Whether the palette handed down starts from the page's calculated roles, as a painted ground's does. */
  fromPage?: boolean;
  /** The paper of a part that stands on the page again inside a painted ground ({@link pageAgain}). */
  backOn?: readonly string[];
}

/** What a surface around `theme` puts behind its content; nothing where the page is what lies there. */
export const surfaceAround = (theme: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): PaintedGrounds | undefined => {
  if (!pageAround(theme)) return undefined;
  return theme.grounds ? { grounds: theme.grounds, typedOn: theme.typedOn ?? theme.grounds } : theme.paintedOn;
};

/** The theme a part is drawn with: the page's when it paints a paper of its own, else the one around it. */
export const themeUnder = <P extends Surfaced>(around: P & { pageTheme?: P }, paper = true): P => (paper && pageAround(around)) || around;

/** `theme` without the wash laid on the page around: a paper of its own covers it. */
export const unwashed = <T extends SurfaceKeys>(theme: T): T => (theme.washedOn ? { ...theme, washedOn: undefined } : theme);

/**
 * The page's theme for a part that lays the page's paper inside a painted ground (a card in an inverse Box). Its
 * palette is the page's, whose words the ground around may have read better: they are held on that paper, and
 * nothing else moves. Inside a gradient Card, which hands no paper of its own, it is the page as it is.
 */
export const pageAgain = <P extends Surfaced & SurfaceKeys & { palette: { background: { paper: string } } }>(theme: P & { pageTheme?: P }): P | undefined => {
  const page = pageAround(theme);
  return page && theme.fromPage ? { ...page, backOn: [page.palette.background.paper] } : page;
};

/** What a word is held on: the surface around, or the paper of a part back on the page inside one ({@link pageAgain}). */
export const wordGrounds = (theme: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): readonly string[] | undefined =>
  surfaceAround(theme)?.grounds ?? theme.backOn;

/**
 * The theme a part with no fill of its own (a quiet Button, a soft Chip) calculates on: where a surface
 * painted what lies behind it, or a wash lies on the page there, those are the grounds it is held on, as a gradient Card's are.
 */
export const onSurface = <T extends Surfaced & SurfaceKeys & { pageTheme?: Surfaced }>(theme: T): T => {
  if (theme.heldOn) return theme;
  const { washedOn } = theme;
  const painted = surfaceAround(theme) ?? (washedOn?.length ? { grounds: washedOn, typedOn: washedOn } : undefined);
  return painted ? { ...theme, heldOn: painted.grounds, typedOn: painted.typedOn } : theme;
};
