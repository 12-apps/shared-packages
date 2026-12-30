import {
  BANNER_LINE,
  BODY_INK,
  BORDER_CHROMA,
  CHROMATIC,
  DARK_INK,
  DISC_OPACITY,
  FAVOURITE,
  GREY_ACCENTS,
  GREY_LIGHTNESS,
  LIGHT_INK,
  LIGHTNESS_STEP,
  MARK_MARGIN,
  MUTED_CHROMA,
  NEUTRALS,
  PROMO_OPACITY,
  SHADE_STEP,
  STATUS_CHROMA,
  STATUS_HUE_GAP,
  STATUS_HUES,
  STATUS_STOPS,
  TEXT_MARGIN,
  WASH,
} from './brand-palette.constants';
import type { Ground, Typed } from './brand-palette.ground';
import { BLACK, cap, contrast, type Direction, endOf, hueGap, lch, minContrast, type Oklch, over, rgbToOklch, solve, solveAll, tone, turnAway, WHITE, wordTone } from './brand-palette.math';
import type {
  BrandPalette,
  BrandPaletteRole,
  PaletteGreyAccent,
  PaletteGreyStop,
  PaletteShades,
  PaletteStatus,
  StatusPaletteRole,
} from './brand-palette.types';
import type { UiContrast } from './contrast.core';

/** ONE BUILDER FOR EACH FAMILY OF COLOURS of `./brand-palette`, each on the grounds `./brand-palette.ground` chose. */

/** The ink of a fill: the near white of its hue where that reads `min`, else its near black, else the better of pure white and black. */
function tintedInk(fill: string, { C, H }: Oklch, min: number): string {
  const tints = [LIGHT_INK, DARK_INK].map(([lightness, most]) => lch(lightness, Math.min(most, C), H));
  return tints.find((ink) => contrast(ink, fill) >= min) ?? (contrast(WHITE, fill) > contrast(BLACK, fill) ? WHITE : BLACK);
}

/** The fill `SHADE_STEP` from `main` in `toward`, walked back to it until it carries `ink` at `min`; `main` where none on the way does. */
function shadeOf(main: string, { L, C, H }: Oklch, ink: string, min: number, toward: Direction): string {
  const start = Math.min(1, Math.max(0, L + toward * SHADE_STEP));
  const steps = Math.floor(Math.abs(start - L) / LIGHTNESS_STEP);
  for (let i = 0; i <= steps; i++) {
    const hex = lch(start - toward * i * LIGHTNESS_STEP, C, H);
    if (contrast(ink, hex) >= min) return hex;
  }
  return main;
}

/** The ink of `main` and its two shades at `asked`, or at what `main` itself reads where that is less. */
function filled(main: string, colour: Oklch, asked: number): PaletteShades & { contrastText: string } {
  const contrastText = tintedInk(main, colour, asked);
  const min = Math.min(asked, contrast(contrastText, main));
  return { contrastText, dark: shadeOf(main, colour, contrastText, min, -1), light: shadeOf(main, colour, contrastText, min, 1) };
}

/** The colour a banner of `hex` paints over the card. */
export const bannerOf = (hex: string, { paper }: Ground): string => over(hex, paper, WASH);

/** Every use of one brand colour. `wordsOn` is what it is read on as a word beside the page and the card. */
export function brandRole(colour: Typed, g: Ground, { text, nonText, brand }: UiContrast, wordsOn: readonly string[] = []): BrandPaletteRole {
  const { hex } = colour;
  const wash = over(hex, g.page, WASH);
  const onAction = [g.selected, g.hover];
  const mark = tone(hex, g.dir, nonText, g.surfaces);
  return {
    main: hex,
    text: wordTone(hex, g.dir, text, [...g.surfaces, ...wordsOn]),
    mark,
    selectedText: tone(hex, g.dir, text, onAction),
    selectedMark: tone(hex, g.dir, nonText, onAction),
    wash,
    washInk: tone(hex, g.dir, text, [wash]),
    bannerWash: bannerOf(hex, g),
    bannerBorder: over(hex, g.paper, BANNER_LINE),
    outline: minContrast(hex, g.flat) < nonText ? mark : null,
    ...filled(hex, colour, brand),
  };
}

/**
 * A status' fill, a word on the page, the card and its own `ground`. Where its band could not turn it far enough from a
 * brand's hue it also stands off that brand's fill in lightness, if a tone does both: a word that reads comes first.
 */
function statusMain(hue: number, short: boolean, ground: string, brands: readonly Typed[], g: Ground, { text, nonText }: UiContrast): string {
  const from = STATUS_STOPS[g.mode].main;
  const readable = { min: text, grounds: [...g.surfaces, ground], word: true };
  const near = short ? brands.filter(({ H }) => hueGap(hue, H) < STATUS_HUE_GAP).map(({ hex }) => hex) : [];
  const apart = near.length > 0 ? solveAll(from, STATUS_CHROMA, hue, g.dir, [readable, { min: nonText, grounds: near }]) : null;
  return apart ?? solveAll(from, STATUS_CHROMA, hue, g.dir, [readable]) ?? endOf(g.dir);
}

function statusRole(status: PaletteStatus, brands: readonly Typed[], g: Ground, min: UiContrast): StatusPaletteRole {
  const { anchor, band } = STATUS_HUES[status];
  const stops = STATUS_STOPS[g.mode];
  const { hue, short } = turnAway(anchor, band, brands.map(({ H }) => H), STATUS_HUE_GAP);
  const ground = lch(stops.ground, STATUS_CHROMA * stops.groundChroma, hue);
  const main = statusMain(hue, short, ground, brands, g, min);
  return {
    main,
    ground,
    border: solve(stops.border, STATUS_CHROMA, hue, g.dir, min.nonText, g.surfaces),
    hue: Math.round(hue),
    ...filled(main, rgbToOklch(main), min.text),
  };
}

/** The brand colours a meaning could be taken for. */
export const chromatic = (brands: readonly Typed[]): Typed[] => brands.filter(({ C }) => C >= CHROMATIC);

export const statusRoles = (brands: readonly Typed[], g: Ground, min: UiContrast): Record<PaletteStatus, StatusPaletteRole> => ({
  success: statusRole('success', brands, g, min),
  warning: statusRole('warning', brands, g, min),
  error: statusRole('error', brands, g, min),
  info: statusRole('info', brands, g, min),
});

/** `fill` at `opacity` over the darkest and the lightest photograph. */
export const overPhotos = (fill: string, opacity: number): [string, string] => [over(fill, BLACK, opacity), over(fill, WHITE, opacity)];

export function favouriteRoles(brands: readonly Typed[], g: Ground, { nonText }: UiContrast): Pick<BrandPalette, 'favourite' | 'favouriteWash'> {
  const { hue } = turnAway(FAVOURITE.anchor, FAVOURITE.band, brands.map(({ H }) => H), STATUS_HUE_GAP);
  const first = solve(FAVOURITE.from[g.mode], FAVOURITE.chroma, hue, g.dir, nonText, [g.paper]);
  const favouriteWash = over(first, g.paper, FAVOURITE.wash);
  return { favourite: tone(first, g.dir, nonText, [...g.surfaces, favouriteWash, ...overPhotos(g.paper, DISC_OPACITY)]), favouriteWash };
}

/** MUI's grey ladder in the primary's hue: a stop that would miss its ink (see {@link BrandPalette.grey}) walks until it carries it. */
export function greyLadder(primary: Typed, common: BrandPalette['common'], { text }: UiContrast): BrandPalette['grey'] {
  const chroma = cap(NEUTRALS.light.text[1], primary);
  const stop = (key: PaletteGreyStop): string => {
    const from = GREY_LIGHTNESS[key];
    if (key === 500) return lch(from, chroma, primary.H);
    return key < 500 ? solve(from, chroma, primary.H, 1, text, [common.black]) : solve(from, chroma, primary.H, -1, text, [common.white]);
  };
  const keys = Object.keys(GREY_LIGHTNESS).map(Number) as PaletteGreyStop[];
  const stops = Object.fromEntries(keys.map((key) => [key, stop(key)])) as Record<PaletteGreyStop, string>;
  const accents = Object.entries(GREY_ACCENTS).map(([accent, key]) => [accent, stops[key]]);
  return { ...stops, ...(Object.fromEntries(accents) as Record<PaletteGreyAccent, string>) };
}

/** The outline of a card-coloured pill on a band of the primary: the card itself where it reads there, else the band's own hue walked away from it. */
export const pillBorder = ({ hex, L, C, H }: Typed, g: Ground, { nonText }: UiContrast): string =>
  contrast(g.paper, hex) >= nonText ? g.paper : solve(L, C, H, g.dir, nonText, [hex]);

/** The warning's soft pair, its ink held over the darkest and the lightest photograph. */
export const promoLabel = ({ ground: fill, main, border }: StatusPaletteRole, g: Ground, { text }: UiContrast): BrandPalette['promo'] => ({
  fill,
  ink: tone(main, g.dir, text, [fill, ...overPhotos(fill, PROMO_OPACITY)]),
  border,
});

/** The body, the muted and the disabled ink, the hairline and a control's border. `banner` is the secondary's, which carries words. */
export function neutralInks(primary: Typed, secondary: Typed, banner: string, g: Ground, { text, nonText }: UiContrast): Pick<BrandPalette, 'text' | 'divider' | 'border'> {
  const { stops, dir, surfaces } = g;
  const [ink, line] = [stops.text[1], stops.divider[1]];
  const read = [...surfaces, g.hover, banner];
  return {
    divider: lch(stops.divider[0], cap(line, secondary), secondary.H),
    text: {
      primary: solve(stops.text[0], cap(ink, primary), primary.H, dir, Math.max(BODY_INK, text), read),
      secondary: solve(stops.mutedFrom, cap(ink * MUTED_CHROMA, primary), primary.H, dir, text + TEXT_MARGIN, [...read, g.selected, g.focus]),
      disabled: solve(stops.disabledFrom, cap(ink, primary), primary.H, dir, nonText + MARK_MARGIN, surfaces),
    },
    border: solve(stops.borderFrom, cap(line * BORDER_CHROMA, secondary), secondary.H, dir, nonText + MARK_MARGIN, surfaces),
  };
}

export const actionRoles = (secondary: Typed, text: BrandPalette['text'], { stops, hover, selected, focus }: Ground): BrandPalette['action'] => ({
  active: text.secondary,
  hover,
  selected,
  focus,
  disabled: text.disabled,
  disabledBackground: lch(stops.disabledGround, cap(stops.divider[1], secondary), secondary.H),
});
