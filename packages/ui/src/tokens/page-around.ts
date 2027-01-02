import { alpha, shareOf } from './color';
import { paintedOver } from './hold-contrast';
import { remember } from './remember';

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
  /** What the `Box` around painted, over what lies around it: only an ink named for a fill is calculated on it. */
  fill?: readonly string[];
  /** The number a plain word on {@link fill} is held at: a brand's own, or a text's. */
  as?: 'brand' | 'text';
  /** What a fill whose words stay as typed is painted in (a gradient's stops): only a control's label is calculated on it. */
  under?: readonly string[];
  /** The part that painted {@link fill} knows every colour of it: each word there is calculated on it, not only one named for a fill. */
  known?: boolean;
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

/** The theme each palette was handed down in: what a host has changed on a theme that still carries it is told apart by it. */
const handedAs = new WeakMap<object, object>();

/** `theme`, whose palette is {@link handedDown}, known as it was handed: {@link backOnPage} keeps what a host writes over it. */
export const handedTheme = <T extends Surfaced>(theme: T): T => {
  handedAs.set(theme.palette, theme);
  return theme;
};

/** The keys a filled surface writes: a gradient Card's own (`grounds`, which its parts calculate on), or any other painted ground's. */
export interface SurfaceKeys {
  grounds?: readonly string[];
  typedOn?: readonly string[];
  paintedOn?: PaintedGrounds;
  /** The paper of a part that stands on the page again inside a painted ground. */
  backOn?: readonly string[];
  /** The see-through washes between the ground and the words, the lowest first: only a control's label is calculated on them. */
  washes?: readonly string[];
}

/**
 * What the filled `Box` around painted under the words. It goes with the theme the `Box` hands on, a palette the host
 * writes over it included, until a paper takes it back ({@link backOnPage}); a gradient Card puts its own ground there.
 */
export const fillAround = (theme: SurfaceKeys): readonly string[] | undefined => (theme.grounds ? undefined : theme.paintedOn?.fill);

/** What a control's label stands on inside a filled surface, before any wash: the fill of the `Box` around, or the stops of a gradient Card. */
export const controlFill = (theme: SurfaceKeys): readonly string[] | undefined => (theme.grounds ? undefined : (theme.paintedOn?.fill ?? theme.paintedOn?.under));

interface HoverTheme extends SurfaceKeys {
  palette: { action: { hover: string }; background: { paper: string } };
}

/**
 * What a part paints under a pointer: `share` of the theme's hover wash. On the page the wash alone, over whatever the page
 * is painted in. Inside something filled (a `Box`, a gradient Card, a fill its part does not describe) a part that is
 * `paper` at rest lays it over that paper: alone it would let the fill through, and the words written for the paper would not read.
 */
export const hoverOver = (theme: HoverTheme, share: number, paper: boolean): string => {
  const wash = alpha(theme.palette.action.hover, share);
  return paper && (theme.grounds ?? theme.paintedOn) ? paintedOver([wash], [theme.palette.background.paper]).join() : wash;
};

const washed = remember<object>(32);
const unwashedOf = new WeakMap<object, object>();

/** `theme` with none of the washes laid on it: the very one they were laid on, unless a host has written over it since. */
export const unwashed = <T extends SurfaceKeys>(theme: T): T => {
  if (!theme.washes) return theme;
  const known = unwashedOf.get(theme) as T | undefined;
  if (known) return known;
  const bare = { ...theme, washes: undefined };
  unwashedOf.set(theme, bare);
  return bare;
};

/** `theme` for what stands on a see-through `wash` laid on the ground around: every ink as it is there, and the wash for a control's label. */
export const onWash = <T extends SurfaceKeys>(theme: T, wash: string): T =>
  washed(wash, () => {
    const inside = { ...theme, washes: [...(theme.washes ?? []), wash] };
    unwashedOf.set(inside, unwashed(theme));
    return inside;
  }, theme) as T;

/**
 * Whether `theme` was handed down by `Box`'s `wordsAsTyped`: a word there has the ink the theme typed, or the one `wordHere` calculates on the fill, and what
 * is judged on the page whatever lies around reads {@link backOnPage}. A palette the host writes over it is typed too.
 */
export const isAsTyped = (theme: Surfaced & SurfaceKeys): boolean => !theme.grounds && theme.paintedOn?.grounds.length === 0;

const pagesAgain = new WeakMap<object, object>();

/**
 * `theme` as it is back on the page: {@link pageAround} itself, or, where a host spread the handed theme, that page with
 * every key the host changed (its own `contrast`, say); one with a palette of its own only leaves the fill it carries.
 * `theme`, without a wash laid on it, where nothing filled lies around.
 */
export const backOnPage = <T extends Surfaced & SurfaceKeys & { pageTheme?: Surfaced }>(around: T): T => {
  const theme = unwashed(around);
  const page = pageAround(theme) as T | undefined;
  const handed = handedAs.get(theme.palette) as T | undefined;
  if (page ? !handed || handed === theme : !isAsTyped(theme)) return page ?? theme;
  const known = pagesAgain.get(theme) as T | undefined;
  if (known) return known;
  const changed = (): object => Object.fromEntries(Object.entries(theme).filter(([key, value]) => value !== handed?.[key as keyof T]));
  const again = page ? { ...page, ...changed() } : { ...theme, paintedOn: undefined };
  pagesAgain.set(theme, again);
  return again;
};

type Glazed = Surfaced & SurfaceKeys & { pageTheme?: Surfaced; palette: { background: { paper: string } } };

const UNDESCRIBED: PaintedGrounds = { grounds: [], typedOn: [] };
const ownFills = remember<object>(32);

/**
 * `theme` for what stands on a fill its part does not describe (a solid Button, a chosen Toggle): every word there is drawn
 * as typed. `under` is what that fill is painted in, where the part says so, for a control's label.
 */
export const onOwnFill = <T extends Surfaced & SurfaceKeys & { pageTheme?: Surfaced }>(theme: T, under?: readonly string[]): T =>
  ownFills(under?.join('|') ?? '', () => ({ ...backOnPage(theme), paintedOn: under ? { ...UNDESCRIBED, under } : UNDESCRIBED }), theme) as T;

/** What a part paints under its words, where that is not a neutral paper of the page's. */
export interface PartPaint {
  /** Nothing: the words stand on what lies around. */
  off?: boolean;
  /**
   * Something the part does not describe (a see-through paper, a grey, a wash under a pointer), or a place away from what lies
   * around it (a layer held to the screen): over a fill no one can say what the words stand on, so they are drawn as typed;
   * on the page they are calculated on the page, as around the part.
   */
  veil?: boolean;
  /** The see-through paper of a {@link veil}, where the part says how opaque it is (at rest, and lifted): over a fill its words are calculated on the mix, over a gradient Card its controls' labels. */
  paper?: readonly number[];
  /** What it paints see-through under its words, the lowest layer first, each as every colour it may have: calculated on as {@link paper} is. None at all: the part paints nothing. */
  layers?: readonly (readonly string[])[];
  /** A fill of its own, which it does not describe: the words are drawn as typed anywhere. */
  fill?: boolean;
  /** What that {@link fill} is painted in (a gradient's stops), for the label of a control on it. */
  stops?: readonly string[];
  /** Every opaque colour it paints under its words, where it knows them all, whatever lies around: each word, and a control's label, is calculated on them. */
  own?: readonly string[];
  /** The see-through colour a part that is {@link off} lays there, for the label of a control on it: every other word keeps its ink. */
  wash?: string;
}

const underGlass = remember<object>(32);

type Layers = NonNullable<PartPaint['layers']>;

/** `layers` laid over the `ground` around, on top of the washes `theme` already carries there. */
const mixedOver = (theme: Glazed, ground: readonly string[], layers: Layers): readonly string[] => {
  const mix = [...(theme.washes ?? []).map((wash) => [wash]), ...layers].reduce<readonly string[]>((under, layer) => paintedOver(layer, under), ground);
  return [...new Set(mix)];
};

/** `theme` for what stands on see-through `layers` over the `fill` around: the inks as typed, and that mix to calculate on. */
const onGlass = <T extends Glazed>(theme: T, fill: readonly string[], layers: Layers): T =>
  underGlass(layers.map((layer) => layer.join()).join('|'), () => ({ ...backOnPage(theme), paintedOn: { ...UNDESCRIBED, fill: mixedOver(theme, fill, layers), as: theme.paintedOn?.as } }), theme) as T;

/** `theme` for what stands on the `own` colours of a part: every ink is calculated on those colours. */
const onOwnGround = <T extends Glazed>(theme: T, own: readonly string[]): T =>
  ownFills(`own ${own.join('|')}`, () => ({ ...backOnPage(theme), paintedOn: { ...UNDESCRIBED, fill: own, known: true } }), theme) as T;

/** What a part lets a fill through: the layers it states, or its see-through paper. */
const seeThrough = (theme: Glazed, { paper, layers }: PartPaint): PartPaint['layers'] =>
  layers ?? (paper && [paper.map((share) => shareOf(theme.palette.background.paper, share))]);

/**
 * `theme` for a part that lets the fill, or the gradient Card, around it show: calculated on the mix, where it says what it
 * lays there. Where it does not, no one can tell what lies there: its words stay as typed, and a control's label is the page's.
 */
const throughToFill = <T extends Glazed>(theme: T, paint: PartPaint): T | undefined => {
  const [fill, ground] = [fillAround(theme), controlFill(theme)];
  if (!ground) return undefined;
  const layers = seeThrough(theme, paint);
  if (layers) return fill ? onGlass(theme, fill, layers) : onOwnFill(theme, mixedOver(theme, ground, layers));
  return paint.veil ? onOwnFill(theme, paint.stops) : undefined;
};

/** `theme` for the words of a part that paints `paint`: the one place that says what a part's own ground does to an ink. */
export const paintedBy = <T extends Glazed>(theme: T, paint: PartPaint): T => {
  const { off, veil, fill, stops, wash, own } = paint;
  if (own) return onOwnGround(theme, own);
  if (fill) return onOwnFill(theme, stops);
  const overFill = throughToFill(theme, paint);
  if (overFill) return overFill;
  if (off && wash) return onWash(theme, wash);
  return off || veil ? theme : backOnPage(theme);
};

/** Whether `theme` stands on a fill no one describes ({@link onOwnFill}): an ink named for a fill is not calculated there. */
export const isOnOwnFill = (theme: Surfaced & SurfaceKeys): boolean => isAsTyped(theme) && !fillAround(theme);

/**
 * A `theme` that takes the place of `outer` keeps the fill `outer` carries: the words under it still stand on that fill.
 * MUI's spread does this for a nested `ThemeProvider`; a provider that replaces the theme calls this.
 */
export const carryFill = <T extends Surfaced & SurfaceKeys>(theme: T, outer: (Surfaced & SurfaceKeys) | null): T =>
  theme.paintedOn || !outer || !isAsTyped(outer) ? theme : { ...theme, paintedOn: outer.paintedOn };

/** What a surface around `theme` puts behind its content; nothing where the page is what lies there. */
export const surfaceAround = (theme: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): PaintedGrounds | undefined => {
  if (!pageAround(theme)) return undefined;
  if (theme.grounds) return { grounds: theme.grounds, typedOn: theme.typedOn ?? theme.grounds };
  return theme.paintedOn?.grounds.length ? theme.paintedOn : undefined;
};

/** What a word is held on: the surface around, the paper of a part back on the page inside one, or the colours a part knows it paints; nothing at all where it stays as typed. */
export const wordGrounds = (theme: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): readonly string[] | undefined =>
  isAsTyped(theme) ? ((theme.paintedOn?.known && theme.paintedOn.fill) || []) : ((pageAround(theme) && (theme.grounds ?? theme.paintedOn?.grounds)) ?? theme.backOn);
