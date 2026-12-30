import { brandRole } from './brand-role';
import { calculatedRole } from './calculated-role';
import { alpha, darken, inFormOf, isReadable, lighten } from './color';
import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';
import { type DeclaredRole, declaredPair, hoverOf, inkOfSeed, statesInk, tintStep } from './declared-role';
import { absoluteAway, type Absolutes, holdContrast, holdsAt, inkOn, isTranslucent, laidOver, type MovedGrounds, paintedOver, rgbaValues, washAway, worstRatio, keptOn, absoluteOver } from './hold-contrast';
import { ABSOLUTE_INK } from './absolute-ink.core';
import { inkFor, plainSurfaces } from './ink-for';
import { contrastText, DARK_TEXT_PRIMARY, LIGHT_TEXT_PRIMARY } from './ink-over';
import { pageAround, surfaceAround, wordGrounds } from './page-around';
import { flatGrounds, type GroundedTheme } from './page-grounds.core';
import { type Ends, type HeldSolid, heldSolid, type HeldStops, heldStops, solidOver, stopsOver, type TypedInk, type TypedRole } from './pair';
import type { UiPaletteColor, UiPaletteSeed } from './theme';

/**
 * ONE PALETTE ROLE FROM ITS SEED AND THE CONTRAST ITS THEME DECLARES. Pure
 * calculation: `createUiTheme` still builds its roles with its own `augmentColor`.
 */

/** MUI's `createPalette` default tonal offset, exactly. */
const TONAL_OFFSET = 0.2;

const mainOf = ({ main, light, dark }: Partial<UiPaletteColor>): string => {
  const stated = main ?? light ?? dark;
  if (!stated) throw new Error('@12-apps/ui: a palette seed needs at least a `main` colour.');
  return stated;
};

/**
 * MUI's `augmentColor` for a custom colour: derive whatever shade the seed
 * left out. `light` is one tonal offset up, `dark` one and a half down.
 * The ink is white wherever white reads at `large`, the theme's own. A colour the package cannot read
 * (`var(--brand)`) has no shades and no ratio: it is its own `light` and `dark`, under white.
 */
export function augmentColor(seed: UiPaletteSeed, { large }: Pick<UiContrast, 'large'> = resolveContrast()): UiPaletteColor {
  const partial = typeof seed === 'string' ? { main: seed } : seed;
  const main = mainOf(partial);
  const derived = isReadable(main)
    ? { light: inFormOf(main, lighten(main, TONAL_OFFSET)), dark: inFormOf(main, darken(main, TONAL_OFFSET * 1.5)), contrastText: contrastText(main, large) }
    : { light: main, dark: main, contrastText: LIGHT_TEXT_PRIMARY };
  return {
    main,
    light: partial.light ?? derived.light,
    dark: partial.dark ?? derived.dark,
    contrastText: partial.contrastText ?? derived.contrastText,
    ...(partial.hover ? { hover: partial.hover } : {}),
    ...(partial.declared ? { declared: partial.declared } : {}),
  };
}

/** What {@link solidRole} reads of a theme: MUI's on the web, `UiTheme` on native. */
interface SolidTheme extends GroundedTheme {
  palette: GroundedTheme['palette'] & { common?: Ends };
  contrast?: UiContrastOptions;
}

interface SolidShades {
  main: string;
  contrastText: string;
  dark?: string;
  light?: string;
  hover?: string;
  outline?: string | null;
  declared?: DeclaredRole;
}

/** The two ends of the scale as this theme re-tints them, where it does in a colour the package can read. */
const themeEnds = ({ palette: { common } }: SolidTheme): Ends =>
  Object.fromEntries((['white', 'black'] as const).flatMap((end) => (common?.[end] && isReadable(common[end]) ? [[end, common[end]]] : [])));

/**
 * `ink`, a role's own for its fill, on the surface around: it stays where it holds the theme's number there, else the
 * theme's white or black that reads better takes its place. The page has no fill to read, so there it is as given.
 */
export const inkOnFill = (theme: SolidTheme, ink: string): string => {
  const { grounds } = surfaceAround(theme) ?? {};
  const { text } = resolveContrast(theme.contrast);
  if (!grounds || worstRatio(ink, grounds, text) >= text) return ink;
  const { white, black } = { ...ABSOLUTE_INK, ...themeEnds(theme) };
  const reads = (each: string): number => worstRatio(each, grounds, text);
  return [white, black].reduce((best, end) => (reads(end) > reads(best) ? end : best), ink);
};

/**
 * `ink`, the one a word of ours was handed, on the surface around: it stays where it holds the theme's number for
 * text there, else it walks to the nearest shade that does, or to the one that reads best.
 */
export const wordInk = (theme: SolidTheme, ink: string): string => {
  const grounds = wordGrounds(theme);
  const { text } = resolveContrast(theme.contrast);
  if (!grounds || worstRatio(ink, grounds, text) >= text) return ink;
  return holdContrast(inkOn(ink, theme.palette.background.paper), grounds, text, { ...ABSOLUTE_INK, ...themeEnds(theme) });
};

/** A mark's typed colour on the surface around: as typed unless the surface's moved grounds leave it under the theme's number and worse than it was. */
export const markInk = (theme: SolidTheme, ink: string): string => {
  const moved = surfaceAround(theme);
  const { nonText } = resolveContrast(theme.contrast);
  return moved ? keptOn(ink, absoluteOver(moved.grounds, { ...ABSOLUTE_INK, ...themeEnds(theme) }), moved, nonText) : ink;
};

/**
 * A ROLE AS A SOLID FILL: at rest, hovered (or pressed), and the one ink on both (FUT-8028).
 *
 * The theme's roles come out of {@link paletteRole} calculated already, and one that holds the
 * theme's numbers on the grounds of this theme is returned as it is. Any other (a bare MUI theme's,
 * or one drawn on other grounds than the page's) is calculated here from the pair as typed.
 *
 * A see-through role is painted as the colour it shows on the `paper`: the same pixels there, and
 * nothing behind it matters. An ink reads on what shows through its fill, and the theme knows only
 * its own grounds: on a gradient Card a label at 7.94 read 5.00.
 */
function solidOnPage<T extends SolidShades>(theme: SolidTheme, role: T): T & HeldSolid {
  const { text, nonText } = resolveContrast(theme.contrast);
  const grounds = flatGrounds(theme);
  const { main, contrastText: ink, light, dark } = role;
  const hover = hoverOf(role);
  const holds = (fill: string): boolean => !isTranslucent(fill) && holdsAt(fill, ink, text) && worstRatio(fill, grounds, nonText) >= nonText;
  if (hover && holds(main) && holds(hover)) return role as T & HeldSolid;
  const shown = <S extends string | undefined>(shade: S): S => (shade && inkOn(shade, theme.palette.background.paper)) as S;
  const typed = declaredPair(role);
  const steps = {
    dark: shown(dark === undefined ? typed.main : tintStep({ dark, declared: role.declared }, 'dark')),
    light: light === undefined ? undefined : shown(tintStep({ light, declared: role.declared }, 'light')),
  };
  const held = heldSolid({ main: shown(typed.main), dark: steps.dark, contrastText: typed.contrastText, inkStated: statesInk(role), hover: shown(hover) }, grounds, { text, nonText }, themeEnds(theme));
  return calculatedRole(role, { ...steps, ...held }) as T & HeldSolid;
}

/**
 * Whether `role` is painted as typed on any ground: a brand's as its theme resolved it (`./brand-fill`), and a solved
 * status for as long as it paints what it was solved `to`.
 */
const isExact = ({ main, contrastText, declared }: SolidShades): boolean =>
  declared?.exact === 'solved' ? declared.to?.main === main && declared.to.contrastText === contrastText : declared?.exact === true;

/** The grounds a role is painted on where they are not the page's own. */
const groundsUnder = (theme: SolidTheme): readonly string[] | undefined => theme.heldOn ?? surfaceAround(theme)?.grounds;

/** An exact role as it is painted on `grounds`: its fill never moves, so a solved one's `outline` answers for them. Its own is the page's and the card's. */
const exactOn = <T extends SolidShades>(theme: SolidTheme, role: T, grounds = groundsUnder(theme)): T & HeldSolid => {
  const own = brandRole(theme, role);
  const on = grounds ?? (role.declared?.to?.main === role.main ? undefined : flatGrounds(theme));
  if (role.outline === undefined || !on) return own;
  const { nonText } = resolveContrast(theme.contrast);
  const outline = worstRatio(own.main, on, nonText) >= nonText ? null : holdContrast(own.main, on, nonText, { ...ABSOLUTE_INK, ...themeEnds(theme) });
  return { ...own, outline };
};

/**
 * {@link solidOnPage}, held once more on a surface that hands the page's roles down (a Box filled with one): a fill or
 * a hover that sinks into it further than the typed one did takes the nearest pair that does not ({@link solidOver}).
 */
export function solidRole<T extends SolidShades>(theme: SolidTheme, role: T): T & HeldSolid {
  if (isExact(role)) return exactOn(theme, role);
  const onPage = solidOnPage(theme, role);
  const moved = theme.heldOn ? undefined : surfaceAround(theme);
  return moved ? overGrounds(theme, role, onPage, moved) : onPage;
}

/** `role` as its theme typed it: at rest, and as it darkens. */
const typedSteps = (role: SolidShades): TypedRole => {
  const { main, contrastText: ink } = declaredPair(role);
  return { main, dark: role.dark === undefined ? main : tintStep({ dark: role.dark, declared: role.declared }, 'dark'), contrastText: ink, inkStated: statesInk(role) };
};

const overGrounds = <T extends SolidShades>(theme: SolidTheme, role: T, held: T & HeldSolid, moved: MovedGrounds): T & HeldSolid => {
  const over = solidOver(typedSteps(role), held, moved, resolveContrast(theme.contrast), themeEnds(theme));
  return over === held ? held : (calculatedRole(role, over) as T & HeldSolid);
};

/**
 * {@link solidRole} for a ground (a bar) that never takes the role's `hover` itself: its fill is judged as it rests.
 * Judged as a pair, a bar on a Box of its own colour left it for a hover it does not paint, and what the bar holds
 * then stood on neither. The `hover` stays with the Buttons it is laid under.
 */
export function solidGround<T extends SolidShades>(theme: SolidTheme, role: T): T & HeldSolid {
  if (isExact(role)) return exactOn(theme, role);
  const onPage = solidOnPage(theme, role);
  const moved = surfaceAround(theme);
  if (!moved) return onPage;
  const typed = typedSteps(role);
  const rest = { main: onPage.main, contrastText: onPage.contrastText, hover: onPage.main };
  const over = solidOver({ ...typed, dark: typed.main }, rest, moved, resolveContrast(theme.contrast), themeEnds(theme));
  return over === rest ? onPage : solidRole(theme, role);
}

/** The solid fill of `fill`, at rest and hovered, as painted and as typed: what a mark on a selected pill stands on. */
const fillUnder = (theme: SolidTheme, fill: SolidShades): MovedGrounds => {
  const [{ main, hover }, was] = [solidRole(theme, fill), typedSteps(fill)];
  return { grounds: [main, hover], typedOn: [was.main, was.dark] };
};

/** {@link solidRole} for a disc drawn over the solid fill of another role (a count on a selected pill): held on that fill, at rest and hovered. */
export const solidOnFill = <T extends SolidShades>(theme: SolidTheme, role: T, fill: SolidShades): T & HeldSolid =>
  isExact(role) ? exactOn(theme, role, fillUnder(theme, fill).grounds) : overGrounds(theme, role, solidRole(theme, role), fillUnder(theme, fill));

/**
 * A pale disc and its ink on the solid fill of a role: as they are, unless the fill moved and the disc is lost on it.
 * Then the disc is the first step away from that fill which shows as it did on the typed one, under an ink held on it.
 */
export const discOnFill = (theme: SolidTheme, disc: { ground: string; ink: string }, fill: SolidShades): { ground: string; ink: string } => {
  const { text, nonText } = resolveContrast(theme.contrast);
  const ends: Absolutes = { ...ABSOLUTE_INK, ...themeEnds(theme) };
  const moved = fillUnder(theme, fill);
  const ground = keptOn(disc.ground, absoluteOver(moved.grounds, ends), moved, nonText);
  return ground === disc.ground ? disc : { ground, ink: holdContrast(inkOn(disc.ink, ground), [ground], text, ends) };
};

/**
 * {@link heldStops} on this theme's grounds, each stop as it shows on the `paper`, as {@link solidRole} paints a solid:
 * left see-through, a brand at 0.4 had no shade that held an ink over anything, and a checked track came out white on white.
 * On a surface filled with a role no stop sinks under `typed`, the stops as the theme typed them ({@link stopsOver}).
 */
export const stopsOf = (theme: SolidTheme, stops: readonly string[], ink: TypedInk, ends = themeEnds(theme), typed = stops): HeldStops => {
  const shown = (each: readonly string[]): string[] => each.map((stop) => inkOn(stop, theme.palette.background.paper));
  const ratios = resolveContrast(theme.contrast);
  const held = heldStops(shown(stops), ink, flatGrounds(theme), ratios, ends);
  const moved = theme.heldOn ? undefined : surfaceAround(theme);
  return moved ? stopsOver(shown(typed), ink, held, moved, ratios, ends) : held;
};

/** `from`, then its steps to each of `to`, the nearest first. */
const stepsOf = (from: string, to: readonly string[]): string[] => [from, ...Array.from({ length: 25 }, (_, i) => to.map((end) => laidOver(from, end, (i + 1) / 25))).flat()];

/** A hover for `ink`: the first of `shades` it reads on at `text`, else the nearest step of the last one that does. */
const hoverUnder = (ink: string, shades: readonly string[], text: number, ends: Absolutes): string => {
  const last = shades[shades.length - 1] as string;
  const end = absoluteAway(inkOn(ink, last), ends);
  return [...shades, ...stepsOf(last, [end])].find((shade) => worstRatio(ink, [shade], text) >= text) ?? end;
};

const isRole = (value: unknown): value is SolidShades =>
  typeof value === 'object' && value !== null && 'main' in value && 'contrastText' in value;

/** `role` for a theme that states `grounds`: what no palette key holds (the grey ramp's neutrals) is calculated like the roles are. */
const roleOnGrounds = <R extends SolidShades>(theme: SolidTheme, role: R): R =>
  theme.heldOn ? solidRole(theme, role) : role;

type Inks = { primary: string; secondary: string } & Record<string, unknown>;

/** A disabled text on grounds that are not the page: the faintest see-through `end` that reads as well as `typed` did on them as typed. */
const disabledOn = (theme: SolidTheme, typed: string, end: string): string => {
  const reads = (ink: string, on: readonly string[]): number[] => on.map((ground) => worstRatio(ink, [ground], 1));
  const wanted = reads(typed, theme.typedOn ?? flatGrounds(theme));
  const holds = (ink: string): boolean => reads(ink, flatGrounds(theme)).every((ratio, i) => ratio >= (wanted[i] ?? 1));
  const steps = Array.from({ length: 100 }, (_, i) => alpha(end, (i + 1) / 100));
  return holds(typed) ? typed : (steps.find(holds) ?? end);
};

/**
 * The page's text inks and its washes, on `grounds`. A wash (`hover`, `selected`) takes the absolute away from the
 * text ({@link washAway}), so a row, a neutral Chip or a tab under it reads no worse than the bare ground does.
 */
const inksOnGrounds = (theme: SolidTheme, inks: Inks, action: Record<string, unknown>): { text: Inks; action: Record<string, unknown> } => {
  const grounds = flatGrounds(theme);
  const { text, nonText } = resolveContrast(theme.contrast);
  const ends: Absolutes = { ...ABSOLUTE_INK, ...themeEnds(theme) };
  const held = (ink: string, on: readonly string[], min: number): string =>
    worstRatio(ink, on, min) >= min ? ink : inFormOf(ink, holdContrast(inkOn(ink, theme.palette.background.paper), on, min, ends));
  const primary = held(inks.primary, grounds, text);
  const seen = inkOn(primary, grounds[0] ?? primary);
  const washOf = (typed: string): string => {
    if (!isReadable(typed)) return typed;
    const { color, share } = washAway(seen, { color: typed, share: rgbaValues(typed)[3] ?? 1 }, theme, ends);
    return alpha(color, share);
  };
  const washes = Object.fromEntries(
    ['hover', 'selected', 'focus'].flatMap((key) => (typeof action[key] === 'string' ? [[key, washOf(action[key])]] : [])),
  );
  const washed = Object.values(washes).flatMap((wash) => grounds.map((ground) => inkOn(wash, ground)));
  const faint = (typed: unknown): object => (typeof typed === 'string' ? { disabled: disabledOn(theme, typed, absoluteAway(absoluteAway(seen, ends), ends)) } : {});
  return {
    text: { ...inks, primary, secondary: held(inks.secondary, [...grounds, ...washed], text), ...faint(inks.disabled) },
    action: { ...action, ...washes, ...faint(action.disabled), ...(typeof action.active === 'string' ? { active: held(action.active, grounds, nonText) } : {}) },
  };
};

const hasInks = (palette: object): palette is { text: Inks; action: Record<string, unknown> } => 'text' in palette && 'action' in palette;

/** The palette of a theme calculated on grounds that are not its page: every role, a host's own included, and the text inks. */
const rolesOnGrounds = <P extends SolidTheme['palette']>(theme: Omit<SolidTheme, 'palette'> & { palette: P }): P => ({
  ...(Object.fromEntries(Object.entries(theme.palette).map(([key, value]) => [key, isRole(value) ? solidRole(theme, value) : value])) as P),
  ...(hasInks(theme.palette) ? inksOnGrounds(theme, theme.palette.text, theme.palette.action) : {}),
});

const heldThemes = new WeakMap<object, object>();

/**
 * `theme` with its palette calculated on the `grounds` it states, or `theme` itself where it states none.
 * Only what stands straight on them asks for it: what paints a paper of its own reads the page's palette.
 * Under a filled surface it starts from the page's roles, and a host's own theme there has no such grounds.
 */
export const onGrounds = <T extends SolidTheme & { grounds?: readonly string[]; pageTheme?: Pick<T, 'palette'> }>(theme: T): T => {
  const page = pageAround(theme);
  if (!theme.grounds || theme.heldOn || (theme.pageTheme && !page)) return theme;
  const known = heldThemes.get(theme) as T | undefined;
  if (known) return known;
  const heldOn = theme.grounds;
  const held = { ...theme, heldOn, palette: rolesOnGrounds({ ...theme, heldOn, palette: (page ?? theme).palette }) };
  heldThemes.set(theme, held);
  return held;
};

/** The fill a hovered or pressed solid of `role` paints under its ink: {@link solidRole}'s. */
export const themeHoverFill = (theme: SolidTheme, role: SolidShades): string => solidRole(theme, role).hover;

/** The ink over a see-through fill as `painted`: the incumbent, else the other where it reads better, in full black where the softer dark one misses `min`. */
function seeThroughInk(painted: readonly string[], incumbent: string, min: number): string {
  const worst = (ink: string): number => worstRatio(ink, painted, min);
  const other = incumbent === LIGHT_TEXT_PRIMARY ? DARK_TEXT_PRIMARY : LIGHT_TEXT_PRIMARY;
  const ink = worst(incumbent) >= Math.min(min, worst(other)) ? incumbent : other;
  return ink === DARK_TEXT_PRIMARY && worst(ink) < min ? ABSOLUTE_INK.black : ink;
}

/**
 * {@link augmentColor}, with the pair a fill is read in (`main` under `contrastText`) and its
 * `hover` calculated from the theme's `contrast` on its `page` and `paper` ({@link solidRole}).
 *
 * One rule for every seed, the package's own and a host's: a pair that holds both numbers is
 * painted byte for byte, any other moves; `declared` keeps the typed one. `light` and `dark`
 * derive from the SEED, not from the fill that moved, so a text or a border built on them stays. A
 * see-through seed keeps its `main` as typed, for it is text, a border and a tint too; under an ink
 * it is painted by {@link solidRole}. One the package cannot read stays as typed.
 *
 * `typedBy` says whose word the seed is. A `contrastText` the host states is kept, and the fill moves
 * under it; the package's own seeds state one too, and there the ink changes, unless a shift of the fill that nobody sees keeps it.
 */
export function paletteRole(seed: UiPaletteSeed, contrast: UiContrastOptions | undefined, page: string, paper: string, typedBy: 'host' | 'package'): UiPaletteColor {
  const resolved = resolveContrast(contrast);
  const { declared: before, ...own } = augmentColor(seed, resolved);
  const ink = typeof seed === 'string' ? undefined : seed.contrastText;
  const contrastText = inkOfSeed(ink, before, own.contrastText);
  const inkStated = before ? statesInk({ contrastText, declared: before }) : typedBy === 'host' && ink != null;
  const typed = { ...own, contrastText, declared: { ...(before ?? declaredPair(own)), inkStated } };
  if (isExact(typed)) return brandRole({ palette: { background: { default: page, paper } }, contrast: resolved }, typed);
  const declared = declaredPair(typed);
  const held = solidRole({ palette: { background: { default: page, paper } }, contrast: resolved }, typed);
  if (isTranslucent(declared.main)) {
    const ink = seeThroughInk(paintedOver([declared.main], [page, paper]), declared.contrastText, resolved.text);
    return calculatedRole(typed, { main: declared.main, contrastText: ink, hover: hoverUnder(ink, [held.hover, inkOn(typed.dark, paper)], resolved.text, ABSOLUTE_INK) });
  }
  return calculatedRole(typed, { main: held.main, contrastText: held.contrastText, hover: held.hover });
}

interface TextTheme extends SolidTheme {
  palette: SolidTheme['palette'] & { action: { hover: string } };
  grounds?: readonly string[];
  pageTheme?: Pick<TextTheme, 'palette'>;
}
type TextRole = Omit<UiPaletteColor, 'hover'>;

/** `theme` and `role` on the grounds the theme states, read here so that no caller can answer for the page instead. */
const heldText = (theme: TextTheme, role: TextRole): [TextTheme, TextRole] => {
  const held: TextTheme = onGrounds(theme);
  if (held === theme) return [theme, role];
  const own = Object.entries(theme.palette).find(([, value]) => value === role)?.[0];
  return [held, own ? (held.palette as unknown as Record<string, TextRole>)[own] ?? role : roleOnGrounds(held, role)];
};

/** The role as text, on a theme {@link heldText} has read. */
const textOf = (theme: TextTheme, role: TextRole): string => {
  // On a painted ground that hands its palette down the role is drawn as handed: it was judged there.
  if (!theme.heldOn && surfaceAround(theme)) return role.main;
  const grounds = plainSurfaces(theme);
  return inkFor(theme, { ink: role.main, on: [[...grounds, ...grounds.map((ground) => inkOn(theme.palette.action.hover, ground))]] });
};

/**
 * A role as text, held at the theme's number for text by {@link inkFor}, bare and under the hover wash. A colour that
 * stands on the page as a fill is judged as a shape (`nonText`), and may still not read there as a word. One that
 * reads is as the role states it, byte for byte.
 */
export const roleAsText = (theme: TextTheme, role: TextRole): string => textOf(...heldText(theme, role));

/** The brand's own token where the page is the ground (a solved role's is the word it was solved as), and {@link roleAsText} on `grounds` a theme states. */
export const roleInk = (theme: TextTheme, role: TextRole): string => {
  const [held, own] = heldText(theme, role);
  if (held.heldOn) return textOf(held, own);
  const { main, ink = main, outline, declared } = own;
  return outline !== undefined && declared?.to?.main === main ? ink : main;
};

/** A `Text`'s `light` or `dark` step as it is typed, and held at the text minimum on the `grounds` a theme states. */
export const stepAsText = (theme: TextTheme, step: string): string => {
  const { heldOn, contrast } = onGrounds(theme);
  return heldOn ? holdContrast(step, heldOn, resolveContrast(contrast).text, ABSOLUTE_INK) : step;
};
