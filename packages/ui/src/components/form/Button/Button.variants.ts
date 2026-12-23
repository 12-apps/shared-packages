import { alpha, darken, getOverlayAlpha, lighten } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { blend } from '../../../tokens/color';
import {
  edgeOnSurfaces,
  gradientHoverBrightness,
  holdContrast,
  inkOverWash,
} from './Button.hover';
import { themeContrast } from '../../../tokens/contrast';
import { fieldBorder } from '../../../tokens/field-height';
import { absoluteAway, inkOn, pageGrounds } from '../../../tokens/hold-contrast';
import { declaredPair, tintOf } from '../../../tokens/declared-role';
import { absoluteInk, neutralTones } from '../../../tokens/ink';
import { heldStops, type HeldStops } from '../../../tokens/pair';
import { solidRole } from '../../../tokens/palette-role';
import { rem } from '../../../tokens/relative';
import { surfaces } from '../../../tokens/surfaces';

export interface ColorPalette {
  main: string;
  dark: string;
  light: string;
  contrastText: string;
  hover?: string;
  declared?: { main: string; contrastText: string };
}

// Gradients run between two related hues; the named colours pick a specific pair,
// anything else runs from its own main to its own dark.
const GRADIENT_PAIRS: Record<string, (theme: Theme) => [string, string]> = {
  primary: (theme) => [tintOf(theme.palette.primary), tintOf(theme.palette.secondary)],
  secondary: (theme) => [tintOf(theme.palette.secondary), tintOf(theme.palette.primary)],
  success: (theme) => [theme.palette.success.light, theme.palette.success.dark],
  warning: (theme) => [theme.palette.warning.light, theme.palette.warning.dark],
  danger: (theme) => [theme.palette.error.light, theme.palette.error.dark],
};

/** Each stop as typed and as it shows on the paper, as {@link solidRole} paints a solid. */
const gradientStops = (theme: Theme, color: string, palette: ColorPalette): string[] =>
  (GRADIENT_PAIRS[color]?.(theme) ?? [tintOf(palette), palette.dark]).map((stop) => inkOn(stop, paper(theme)));

/**
 * The label colour for `gradient`, which used to be `#fff` outright (FUT-1924).
 *
 * Every other filled variant reads `palette.contrastText`, derived from `main`
 * — so a white-labelled host handing the library a pale brand got dark ink on
 * its solid buttons and white ink on its gradient one. That store had exactly
 * one button in the library whose label it could not read, in LIGHT mode,
 * before dark mode existed anywhere.
 *
 * `contrastText` is still not the right thing to read, and that is why this
 * goes through {@link heldStops}: a gradient is TWO fills, the named pairs run
 * light-to-dark, and an ink chosen against `main` says nothing about the end
 * the gradient actually reaches. Both stops go in, and the ink has to survive
 * the worse of them.
 *
 * Each stop moves until it holds the theme's numbers under it (FUT-4894): the better ink of two stops
 * could still miss `text` on one of them (white on the default primary-to-secondary pair read 4.47 and 4.23:1).
 */
const gradientPair = (theme: Theme, color: string, palette: ColorPalette): HeldStops =>
  heldStops(gradientStops(theme, color, palette), declaredPair(palette).contrastText || absoluteInk(theme).white, pageGrounds(theme), themeContrast(theme), absoluteInk(theme));

const gradientFor = (theme: Theme, color: string, palette: ColorPalette): string => {
  const [from, to] = gradientPair(theme, color, palette).fills;
  return `linear-gradient(135deg, ${from} 0%, ${to} 100%)`;
};

/**
 * The label colour for the two variants that paint no background of their own.
 *
 * `ghost` and `text` used `palette.main` directly, which is the same mistake
 * the Alert made with its body text: a palette's `main` is chosen to sit UNDER
 * white — it is the fill of a solid button — and it is not chosen to be read AS
 * text. `#6366F1`, the default primary, is 3.6:1 on white and worse on any
 * tinted surface, so a "Cancelar" or an "Agora não" placed on a coloured panel
 * turned into a smudge. That is precisely where these two variants belong: they
 * exist to be the quiet option NEXT to a solid one, so they are the buttons
 * most likely to be sitting on something other than plain paper.
 *
 * One step darker (lighter, on a dark theme) keeps the hue the caller asked for
 * and buys the contrast back. `main` still drives the hover wash and every
 * bordered variant, so nothing that was already legible moves. The step is taken
 * from the DECLARED seed: a fill held for its own label must not darken this ink
 * twice, which reads lower on a dark ground the page does not know (a tooltip).
 * On grounds the theme states (a gradient Card's stops) it is held at `text` like any label.
 */
const quietInk = (theme: Theme, palette: ColorPalette): string => {
  const ink = theme.palette.mode === 'dark' ? lighten(tintOf(palette), 0.35) : darken(tintOf(palette), 0.3);
  return theme.grounds ? holdContrast(inkOn(ink, theme.palette.background.paper), pageGrounds(theme), themeContrast(theme).text, absoluteInk(theme)) : ink;
};

/** The wash a hovered outline, ghost or text button lays over its surface. */
const WASH = 0.1;
const paper = (theme: Theme): string => theme.palette.background.paper;

/**
 * The colour of a quiet button's wash: `typed` on the page. On grounds that are not the page a tint can take
 * the label under its number with no ink left to answer, so the wash is of the absolute away from the label.
 */
const washUnder = (theme: Theme, ink: string, typed: string): string =>
  theme.grounds ? absoluteAway(ink, absoluteInk(theme)) : typed;

/**
 * The grounds a coloured outline's label is read on: the page, the paper and
 * the host's raised surface, and in a dark theme each of them under the white
 * overlay MUI paints on an elevation-1 Paper — a `Card` there is its surface
 * plus about 5% white, and that is where an outline action usually sits.
 */
const outlineGrounds = (theme: Theme): string[] => {
  if (theme.grounds) return pageGrounds(theme);
  const { raised } = surfaces(theme);
  const flat = [theme.palette.background.default, raised, paper(theme)];
  if (theme.palette.mode !== 'dark') return flat;
  const lift = getOverlayAlpha(1);
  return [...flat, ...flat.map((ground) => blend(ground, absoluteInk(theme).white, lift))];
};

/**
 * A COLOURED OUTLINE'S LABEL IS HELD AT AA ON ITS GROUND.
 *
 * It wrote in `palette.main` outright, the fill a solid button lays white ink
 * on, not a colour chosen to be read as text. In a dark host theme an orange
 * `main` (rgb 237,123,31) on a card read 4.07:1 (FUT-6887: "Abrir no app",
 * and every outline "Baixar" beside it). The label keeps `main` wherever that
 * already makes 4.5:1 on every ground, so a theme that passed moves nothing;
 * otherwise it takes the first step toward the separating absolute that
 * passes, keeping the hue. The border is {@link outlineEdge}: a boundary owes `nonText`, not
 * a label's `text`.
 */
const outlineInk = (theme: Theme, palette: ColorPalette): string =>
  holdContrast(palette.main, outlineGrounds(theme), themeContrast(theme).text, absoluteInk(theme));

/** A neutral outline writes in the theme's text ink: the page's own, held on grounds that are not the page. */
const neutralInk = (theme: Theme): string => {
  const { primary } = theme.palette.text;
  return theme.grounds ? holdContrast(inkOn(primary, paper(theme)), pageGrounds(theme), themeContrast(theme).text, absoluteInk(theme)) : primary;
};

/** The colour a neutral outline's line starts from: a see-through one cannot be held over a gradient, so there it is what it shows on the paper. */
const neutralLine = (theme: Theme): string =>
  theme.grounds ? inkOn(theme.palette.text.secondary, paper(theme)) : theme.palette.text.secondary;

/** A neutral outline's line is the one field border, held at `nonText` on grounds that are not the page. */
const neutralBorder = (theme: Theme): string =>
  theme.grounds
    ? `1px solid ${edgeOnSurfaces(neutralLine(theme), pageGrounds(theme), absoluteInk(theme), themeContrast(theme).nonText)}`
    : fieldBorder(theme);

/** The line around it: a boundary, so held at `nonText` on what is behind it. */
const outlineEdge = (theme: Theme, palette: ColorPalette): string =>
  edgeOnSurfaces(palette.main, pageGrounds(theme), absoluteInk(theme), themeContrast(theme).nonText);

/** A tooltip's bubble in a dark theme: a hair lighter than the paper, so a colour that just reads there missed on it. */
const darkBubble = (theme: Theme): string[] => (theme.palette.mode === 'dark' ? [neutralTones(theme).inverseSurface] : []);

/** `ink` over a hovered `wash` (FUT-6356), held at `text` on every ground a quiet button sits on. */
const washedInk = (theme: Theme, ink: string, wash: string, share = WASH): string =>
  inkOverWash(ink, washUnder(theme, ink, wash), [...outlineGrounds(theme), ...(theme.grounds ? [] : darkBubble(theme))], share, absoluteInk(theme), themeContrast(theme).text);

/** The wash under a hovered ghost or text label. */
const quietWash = (theme: Theme, palette: ColorPalette): string => washUnder(theme, quietInk(theme, palette), tintOf(palette));

/** A ghost or text label over its own hover wash. */
const quietWashInk = (theme: Theme, palette: ColorPalette): string => washedInk(theme, quietInk(theme, palette), tintOf(palette));

const VARIANT_STYLES: Record<
  string,
  (theme: Theme, palette: ColorPalette, color: string) => CSSObject
> = {
  solid: (theme, typed) => {
    const { main, contrastText, hover } = solidRole(theme, typed);
    return {
      backgroundColor: main,
      color: contrastText,
      '&:hover': {
        backgroundColor: hover,
        transform: `translateY(${rem(theme, -2)})`,
        boxShadow: theme.shadows[8],
      },
    };
  },
  // A NEUTRAL outline is a field-row control ("Mais", "Exibir", "Cancelar"), so
  // it rests on the one field border and writes in the theme's own text ink —
  // a ROLE, which turns with the mode. It used to write in grey 700, a step on
  // a ramp MUI keeps the same in dark: dark on dark, 2.18:1 on a dark bar, so a
  // live "Descartar" read as disabled. A coloured outline keeps its colour,
  // which is the point of asking for one, held at AA on its ground (outlineInk).
  // Its hover draws from the same role, so it does not dim to grey 800 on a dark ground.
  outline: (theme, palette, color) => {
    const ink = color === 'neutral' ? neutralInk(theme) : outlineInk(theme, palette);
    return {
      backgroundColor: 'transparent',
      color: ink,
      border: color === 'neutral' ? neutralBorder(theme) : `1px solid ${outlineEdge(theme, palette)}`,
      '&:hover': {
        backgroundColor: alpha(washUnder(theme, ink, ink), WASH),
        // Label and border are held at AA / 3:1 over the wash (FUT-6356).
        color: washedInk(theme, ink, ink),
        borderColor: edgeOnSurfaces(
          color === 'neutral' ? neutralLine(theme) : palette.dark,
          theme.grounds
            ? [...theme.grounds, ...theme.grounds.map((ground) => blend(ground, washUnder(theme, ink, ink), WASH))]
            : [paper(theme), ...[paper(theme), ...darkBubble(theme)].map((ground) => blend(ground, ink, WASH))],
          absoluteInk(theme),
          themeContrast(theme).nonText,
        ),
      },
    };
  },
  ghost: (theme, palette) => ({
    backgroundColor: 'transparent',
    color: quietInk(theme, palette),
    '&:hover': {
      backgroundColor: alpha(quietWash(theme, palette), WASH),
      color: quietWashInk(theme, palette),
    },
  }),
  text: (theme, palette) => ({
    backgroundColor: 'transparent',
    color: quietInk(theme, palette),
    border: `none`,
    '&:hover': {
      backgroundColor: alpha(quietWash(theme, palette), WASH),
      color: quietWashInk(theme, palette),
    },
    '&.active': {
      backgroundColor: alpha(quietWash(theme, palette), 0.1),
      color: quietInk(theme, palette),
    },
  }),
  // The label is read through a thin paper on the ground, so it is held as a
  // coloured outline's is (FUT-4894: `main` read 3.11:1 on light paper).
  glass: (theme, palette) => ({
    backgroundColor: alpha(washUnder(theme, outlineInk(theme, palette), paper(theme)), 0.1),
    backdropFilter: `blur(${rem(theme, 20)})`,
    border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    color: outlineInk(theme, palette),
    '&:hover': {
      backgroundColor: alpha(washUnder(theme, outlineInk(theme, palette), paper(theme)), 0.2),
      color: washedInk(theme, outlineInk(theme, palette), paper(theme), 0.2),
      transform: `translateY(${rem(theme, -2)})`,
    },
  }),
  gradient: (theme, palette, color) => ({
    background: gradientFor(theme, color, palette),
    color: gradientPair(theme, color, palette).ink,
    // No colour eases. A gradient cannot fade: held or in progress it goes at once, and a
    // fill, an ink or a filter that faded after it left the label unreadable meanwhile.
    transition: 'transform 0.3s ease, box-shadow 0.3s ease',
    // Loading keeps the gradient, so its spinner writes in the gradient's ink, not in MUI's disabled grey.
    '&.Mui-disabled[aria-busy]': { color: gradientPair(theme, color, palette).ink },
    '&:hover': {
      filter: `brightness(${gradientHoverBrightness(gradientPair(theme, color, palette).ink, gradientPair(theme, color, palette).fills, themeContrast(theme), pageGrounds(theme))})`,
      transform: `translateY(${rem(theme, -2)})`,
      boxShadow: theme.shadows[12],
    },
  }),
};

/** The colour a variant paints its label in, or `undefined` for a variant with none of its own. */
export const buttonInk = (
  theme: Theme,
  variant: string | undefined,
  palette: ColorPalette,
  color: string,
): string | undefined => VARIANT_STYLES[variant ?? '']?.(theme, palette, color).color as string | undefined;

/**
 * The fills a variant paints its label on at rest: a gradient's two held stops,
 * a filled variant's background (translucent for glass), none for a variant
 * that paints no background of its own (the label sits on the page).
 */
export const buttonLabelFills = (
  theme: Theme,
  variant: string | undefined,
  palette: ColorPalette,
  color: string,
): string[] => {
  if (variant === 'gradient') return gradientPair(theme, color, palette).fills;
  const fill = VARIANT_STYLES[variant ?? '']?.(theme, palette, color).backgroundColor;
  return typeof fill === 'string' && fill !== 'transparent' ? [fill] : [];
};

export const variantStyles = (
  theme: Theme,
  variant: string | undefined,
  palette: ColorPalette,
  color: string,
): CSSObject => VARIANT_STYLES[variant ?? '']?.(theme, palette, color) ?? {};
