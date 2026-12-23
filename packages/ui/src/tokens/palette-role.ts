import { darken, lighten } from './color';
import { DEFAULT_CONTRAST, resolveContrast, type UiContrastOptions } from './contrast.core';
import { fillUnderInk, heldPair, holdContrast, holdsAt, inkOn, isTranslucent, pageGrounds, readsOnGrounds, roleAtRest, worstRatio } from './hold-contrast';
import { hoverFill, hoverUnderInk, solidHover, tintOf } from './hover-fill';
import { ABSOLUTE_INK, NEUTRAL_RAMP } from './ink.core';
import { contrastText } from './ink-over';
import type { UiPalette, UiPaletteColor, UiPaletteSeed, UiTheme } from './theme';

/**
 * ONE PALETTE ROLE FROM ITS SEED. Split out of `theme.ts` at its 400-line cap
 * and re-exported from there; both hosts of the web theme (`createUiTheme` and
 * `@12-apps/app-shell`'s `createAppTheme`) build their roles through it.
 */

/** MUI's `createPalette` default tonal offset, exactly. */
const TONAL_OFFSET = 0.2;

/**
 * MUI's `augmentColor` for a custom colour: derive whatever shade the seed
 * left out. `light` is one tonal offset up, `dark` one and a half down.
 */
export function augmentColor(seed: UiPaletteSeed): UiPaletteColor {
  const partial = typeof seed === 'string' ? { main: seed } : seed;
  const main = partial.main ?? partial.light ?? partial.dark;
  if (!main) {
    throw new Error('@12-apps/ui: a palette seed needs at least a `main` colour.');
  }
  return {
    main,
    light: partial.light ?? lighten(main, TONAL_OFFSET),
    dark: partial.dark ?? darken(main, TONAL_OFFSET * 1.5),
    contrastText: partial.contrastText ?? contrastText(main),
    ...(partial.hover ? { hover: partial.hover } : {}),
    ...(partial.declared ? { declared: partial.declared } : {}),
  };
}

/** `role` in the pair it is held at, with the one it was declared in where that moved or is see-through. */
const withPair = (role: UiPaletteColor, ink: string, fill: string): UiPaletteColor => {
  const { main, contrastText: incumbent } = role;
  if (fill === main && ink === incumbent && !isTranslucent(fill)) return role;
  return { ...role, main: fill, contrastText: ink, declared: { main, contrastText: incumbent } };
};

/**
 * {@link augmentColor}, with the pair a fill is read in (`main` under
 * `contrastText`) held at `min`, the theme's `contrast.text` (FUT-8028).
 *
 * MUI takes white wherever white clears 3:1 and never moves the fill, so the
 * default light primary read 4.47:1. A pair that already makes `min` is
 * returned byte for byte; else the fill moves before the ink does, for as long as
 * it reads on `page`, the theme's own ground ({@link roleAtRest}). A seed that states its `contrastText` has decided
 * the pair itself and is kept as given. A see-through seed is kept as typed, for it is
 * text, a border and a tint too; under an ink it is painted by {@link opaqueRole}. `light`
 * and `dark` derive from the SEED, not from the held fill, so a text or a border
 * built on them stays; `hover` is the shade a hovered fill paints under the ink.
 */
export function paletteRole(seed: UiPaletteSeed, min: number, page: string, paper: string): UiPaletteColor {
  const role = augmentColor(seed);
  if (typeof seed !== 'string' && seed.contrastText) return withHover(role, min, [page, paper]);
  const { ink, fill } = roleAtRest(role.main, role.contrastText, ABSOLUTE_INK, min, { page, paper });
  const seeThrough = isTranslucent(fill);
  const held = withPair(role, ink, fill);
  // A fill that did not move keeps its `dark`; one that did may have landed on it.
  if (fill === role.main && !seeThrough) return withHover(held, min, [page, paper]);
  const [main, dark] = [fillUnderInk(inkOn(fill, paper), ink, ABSOLUTE_INK, min), inkOn(role.dark, paper)];
  return { ...held, hover: role.hover ?? hoverUnderInk(main, dark, ink, min, [page, paper]) };
}

/**
 * A SEE-THROUGH ROLE AS A FILL UNDER AN INK. An ink reads on what shows through its fill,
 * and the theme knows only its page and paper: on a gradient Card a label at 7.94 read 5.00.
 * So a component that writes on the role paints each shade as the colour it shows on the
 * `paper`: the same pixels there, and nothing behind it matters. Unless the host stated the
 * ink, the pair is chosen here ({@link heldPair}): the label holds the ratio and the fill still
 * stands on the page. The role's own ink stays the one that reads on the see-through `main`.
 */
export function opaqueRole<T extends Pick<UiPaletteColor, 'main' | 'contrastText' | 'declared' | 'hover'> & { light?: string; dark?: string }>(
  theme: { palette: { background: { default: string; paper: string } }; contrast?: { text?: number } },
  role: T,
): T {
  if (!isTranslucent(role.main)) return role;
  const shown = (shade?: string) => shade && inkOn(shade, theme.palette.background.paper);
  const main = inkOn(role.main, theme.palette.background.paper);
  const shades = { ...role, dark: shown(role.dark), light: shown(role.light), hover: shown(role.hover) };
  if (!role.declared) return { ...shades, main };
  const [min, grounds] = [Math.max(theme.contrast?.text ?? 0, DEFAULT_CONTRAST.text), pageGrounds(theme)];
  const { ink, fills } = heldPair([main], role.declared.contrastText, ABSOLUTE_INK, undefined, min, grounds, [role.main]);
  const rest = { ink, fill: fills[0] ?? main };
  return { ...shades, main: rest.fill, contrastText: ink, hover: solidHover({ ...shades, main, dark: shades.dark ?? main }, rest, min, grounds) };
}

type TextTheme = { palette: Pick<UiTheme['palette'], 'background'> & { action: { hover: string } }; contrast?: UiContrastOptions };

/**
 * A role that moved, as text. It moved until its label read on it, which can leave it a hair
 * from the brand's own colour: on a flat gradient Card the text sank into the ground. Held on
 * the page under the hover wash as well, it clears both. A role that did not move is as typed.
 */
export const roleAsText = (theme: TextTheme, role: Omit<UiPaletteColor, 'hover'>): string => {
  if (role.main === tintOf(role)) return role.main;
  const grounds = pageGrounds(theme);
  return holdContrast(role.main, [...grounds, ...grounds.map((ground) => inkOn(theme.palette.action.hover, ground))], resolveContrast(theme.contrast).text, ABSOLUTE_INK);
};

/** The white MUI lays over a dark surface at elevation 1 (`getOverlayAlpha(1)`): a card, and what an outlined Button is read on. */
const DARK_LIFT = 'rgba(255, 255, 255, 0.051)';

/** The page and the paper, and in a dark theme both under {@link DARK_LIFT} too. */
const wordGrounds = (background: UiPalette['background']): string[] => {
  const grounds = pageGrounds({ palette: { background } });
  const dark = worstRatio(ABSOLUTE_INK.white, grounds, 0) > worstRatio(ABSOLUTE_INK.black, grounds, 0);
  return dark ? [...grounds, ...grounds.map((ground) => inkOn(DARK_LIFT, ground))] : grounds;
};

/**
 * A STOCK ROLE ON WHOSE FILL SOME INK READS (FUT-8225). It is kept as declared
 * where black or white reads on it at `min`: the component picks between them.
 * Where neither does (a declared 7), the fill moves as a seeded role's does. One
 * of the two always makes 4.58:1, so at the default 4.5 no stock fill moves.
 *
 * A fill that moves goes on until it reads as a word as well: an outlined Button writes
 * its label in `main`. Stopped at its own ink, it left that label a finer step to stop
 * at, and the dark danger label read lower than from the stock red (6.71 for 6.99).
 */
export const readableStock = (stock: UiPaletteColor, min: number, background: UiPalette['background']): UiPaletteColor => {
  const { main, light, dark } = stock;
  if (Object.values(ABSOLUTE_INK).some((ink) => holdsAt(main, ink, min))) return stock;
  const role = paletteRole({ main, light, dark }, min, background.default, background.paper);
  const word = holdContrast(main, wordGrounds(background), min, ABSOLUTE_INK);
  if (word === role.main || !holdsAt(word, role.contrastText, min)) return role;
  return { ...role, main: word, hover: hoverUnderInk(word, dark, role.contrastText, min, pageGrounds({ palette: { background } })) };
};

/** `neutral` as the grey ramp draws it: three greys, and white, which grey 600 carries in both modes. */
export const neutralRole = (grey: Partial<Record<400 | 600 | 800, string>>, min: number, background: UiPalette['background']): UiPaletteColor =>
  readableStock(
    { main: grey[600] ?? NEUTRAL_RAMP[600], light: grey[400] ?? NEUTRAL_RAMP[400], dark: grey[800] ?? NEUTRAL_RAMP[800], contrastText: ABSOLUTE_INK.white },
    min,
    background,
  );

/** `role` with its `hover` resolved: the one it states, else {@link hoverFill}'s. */
export const withHover = (role: UiPaletteColor, min: number, grounds: readonly string[]): UiPaletteColor => ({ ...role, hover: hoverFill(role, min, grounds) });

/**
 * A stock semantic keeps MUI's own pair, held only by whoever writes on it, for as long as the ink
 * of that pair also holds a hover that stands on the page. White on the dark `danger` does not above
 * AA (its hover at 7 sinks to 2.6 there), so that role is paired like a seeded one, whose ink holds both.
 * One no ink reads on moves first ({@link readableStock}).
 */
export function stockRole(stock: UiPaletteColor, min: number, page: string, paper: string): UiPaletteColor {
  const readable = readableStock(stock, min, { default: page, paper });
  if (readable !== stock) return readable;
  const { contrastText: ink, ...shades } = stock;
  const role = withHover({ ...shades, contrastText: ink }, min, [page, paper]);
  const { main, hover = main } = role;
  const holds = min <= DEFAULT_CONTRAST.text || (holdsAt(hover, ink, min) && readsOnGrounds(hover, main, [page, paper]));
  return holds ? role : paletteRole(shades, min, page, paper);
}
