import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { BUTTON_WASH_ALPHA, GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED, GLASS_BORDER_ALPHA } from './Button.metrics';
import { blurredWord, controlEdge, controlWord, layerOf, movedFillLine, pageWord, quietShade } from '../../../tokens/control-ink';
import { resolveContrast } from '../../../tokens/contrast.core';
import { disabledInk } from '../../../tokens/disabled-ink';
import { controlPaint, type FillRole, inkOnStops, isBrand, type SolidPaint } from '../../../tokens/brand-fill';
import { fieldEdge } from '../../../tokens/field-edge';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height';
import { fillUnderInk, gradientHoverBrightness, gradientLabel, solidAtRest, stopsUnderInk } from '../../../tokens/held-pair';
import { absoluteInk, inkPair } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { type PaintedRole, roleGradient, roleLine, roleWord } from '../../../tokens/role-paint';
import { RAISED_EDGE_VAR } from '../../../utils/raised-paper';

export interface ColorPalette extends FillRole, Omit<PaintedRole, keyof FillRole> {
  dark: string;
  light: string;
}

/** The number for a word where a theme declares none. */
const DEFAULT_WORD = resolveContrast().text;
/** The number the theme declares for a word. */
const wordNumber = (theme: Theme): number => resolveContrast(theme.contrast).text;

// Gradients run between two related hues: the two brand colours into each other,
// a signal from its light to its dark, anything else from its own main to its own dark.
const gradientStops = ({ palette: { primary, secondary } }: Theme, color: string, palette: ColorPalette): [string, string] => {
  if (color === 'primary') return [primary.main, secondary.main];
  if (color === 'secondary') return [secondary.main, primary.main];
  return [['success', 'warning', 'danger'].includes(color) ? palette.light : palette.main, palette.dark];
};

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
 * goes through {@link inkOver}: a gradient is TWO fills, the named pairs run
 * light-to-dark, and an ink chosen against `main` says nothing about the end
 * the gradient actually reaches. Both stops go in, and the ink has to survive
 * the worse of them.
 *
 * A brand's stops move no further than the default number asks ({@link gradientGround}), so above it the ink alone answers.
 */
const gradientInk = (theme: Theme, color: string, palette: ColorPalette, min = wordNumber(theme)): string => {
  const ink = gradientLabel(gradientStops(theme, color, palette), palette.contrastText, inkPair(theme));
  return isBrand(color) ? inkOnStops(gradientGround(theme, color, palette), ink, min) : ink;
};

/**
 * The stops a gradient paints, each held under its label (FUT-4894), since the better ink of two stops could still miss
 * on one of them: a brand's at the default number whatever the theme declares, any other's at the theme's.
 */
const gradientGround = (theme: Theme, color: string, palette: ColorPalette, min = wordNumber(theme)): string[] => {
  const stops = gradientStops(theme, color, palette);
  return stopsUnderInk(stops, gradientLabel(stops, palette.contrastText, inkPair(theme)), absoluteInk(theme), isBrand(color) ? DEFAULT_WORD : min);
};

const gradientFor = (...of: Parameters<typeof gradientGround>): string => {
  const [from, to] = gradientGround(...of);
  return roleGradient(135, `${from} 0%`, `${to} 100%`);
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
 * and buys the contrast back ({@link quietShade}); where that step does not read
 * on every surface the button may stand on, `controlWord` takes the role's own
 * word, or the nearest shade that does. `main` still drives the hover wash.
 */
const quietWord = (theme: Theme, palette: ColorPalette, wash?: string): string =>
  controlWord(theme, [quietShade(palette, theme.palette.mode), roleWord(palette)], wash);

const paper = (theme: Theme): string => theme.palette.background.paper;

/** The wash a hovered outline, ghost or text button lays over its surface. */
const washOf = (color: string): string => layerOf(color, BUTTON_WASH_ALPHA);

/**
 * The word of an outline or a glass button: its colour's `main` wherever that
 * reads on every ground at the theme's number, so a theme that passed moves
 * nothing; else the role's own word or the nearest shade that does, the hue
 * kept (FUT-6887: an orange `main` on a dark card read 4.07:1).
 */
const colorWords = (palette: ColorPalette): [string, string] => [palette.main, roleWord(palette)];

/** The line round an outline: the colour asked for, held at the theme's number for a boundary. */
const colorLine = (theme: Theme, palette: ColorPalette): string => controlEdge(theme, [palette.main, roleLine(theme, palette)]);

/** The faint divider round a glass button: as it is round one that is off. */
const faintLine = (theme: Theme): string => layerOf(theme.palette.divider, GLASS_BORDER_ALPHA);

/** The line round a glass button over its `fill`, which says where it ends: the divider, as thick as its number asks. */
export const glassLine = (theme: Theme, fill: string): string => controlEdge(theme, [faintLine(theme)], fill);

const bordered = (line: string): string => `${FIELD_BORDER_WIDTH}px solid ${line}`;

/** What `ghost` and `text` share: a label on the bare ground, and a wash of the button's colour under the pointer. */
const quiet = (theme: Theme, palette: ColorPalette, wash = washOf(palette.main)): CSSObject => ({
  backgroundColor: 'transparent',
  color: quietWord(theme, palette),
  '&:hover': { backgroundColor: wash, color: quietWord(theme, palette, wash) },
});

/** A signal's solid: its fill moves until its label makes the theme's number. */
const signalPaint = (theme: Theme, { main, contrastText, dark }: ColorPalette): SolidPaint => {
  const min = wordNumber(theme);
  const { ink, fill } = solidAtRest(main, contrastText, absoluteInk(theme), inkPair(theme), min);
  return { ink, fill, hover: fillUnderInk(dark, ink, absoluteInk(theme), min) };
};

/** `theme` with the numbers of one that declares none. */
const atDefault = (theme: Theme): Theme => (theme.contrast ? { ...theme, contrast: undefined } : theme);

/** The line round a `fill` that a stricter number moved out of sight from where it `stood`: laid inside its edge, so it takes no room. */
export const movedLine = (theme: Theme, stood: string, fill: string): CSSObject => {
  const line = movedFillLine(theme, stood, fill);
  return line ? { outline: bordered(line), outlineOffset: `-${FIELD_BORDER_WIDTH}px` } : {};
};

/** A brand's solid is its colour as typed ({@link controlPaint}); a signal's fill moves until its label reads. */
const solidPaint = (theme: Theme, palette: ColorPalette, color: string): SolidPaint =>
  controlPaint(theme, color, palette, () => signalPaint(theme, palette));

const VARIANT_STYLES: Record<
  string,
  (theme: Theme, palette: ColorPalette, color: string) => CSSObject
> = {
  solid: (theme, palette, color) => {
    const { ink, fill, hover } = solidPaint(theme, palette, color);
    const stood = solidPaint(atDefault(theme), palette, color);
    return {
      backgroundColor: fill,
      color: ink,
      ...movedLine(theme, stood.fill, fill),
      '&:hover': {
        backgroundColor: hover,
        ...movedLine(theme, stood.hover, hover),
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
  // which is the point of asking for one, held on its ground ({@link colorWords}).
  // Its hover draws from the same role, so it does not dim to grey 800 on a dark ground.
  outline: (theme, palette, color) => {
    const neutral = color === 'neutral';
    const words: [string, ...string[]] = neutral ? [theme.palette.text.primary] : colorWords(palette);
    const wash = washOf(pageWord(theme, words[0]));
    return {
      backgroundColor: 'transparent',
      color: controlWord(theme, words),
      border: bordered(neutral ? controlEdge(theme, [fieldEdge(theme)]) : colorLine(theme, palette)),
      '&:hover': {
        backgroundColor: wash,
        // Label and border are held over the wash too (FUT-6356).
        color: controlWord(theme, words, wash),
        borderColor: controlEdge(theme, [neutral ? theme.palette.text.secondary : palette.dark], wash),
      },
    };
  },
  // On a raised surface by night the soft box MUI's shadow draws around it is lost
  // in the plain paper, so it takes the surface's own edge (FUT-7379).
  ghost: (theme, palette) => ({
    ...quiet(theme, palette),
    ...(theme.palette.mode === 'dark' ? { outline: `1px solid var(${RAISED_EDGE_VAR}, transparent)` } : {}),
  }),
  text: (theme, palette) => {
    const wash = washOf(palette.main);
    return {
      ...quiet(theme, palette, wash),
      border: 0,
      '&.active': { backgroundColor: wash, color: quietWord(theme, palette, wash) },
    };
  },
  // The label is read through a thin paper on the ground, so it is held as a
  // coloured outline's is, under that paper (FUT-4894: `main` read 3.11:1 on light paper).
  glass: (theme, palette) => {
    const [rest, lit] = [GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED].map((share) => layerOf(paper(theme), share)) as [string, string];
    // It starts from the word an outline writes here: two buttons side by side read alike.
    const words = [controlWord(theme, colorWords(palette)), palette.main];
    return {
      backgroundColor: rest,
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: bordered(glassLine(theme, rest)),
      color: blurredWord(theme, words, rest),
      '&:hover': {
        backgroundColor: lit,
        color: blurredWord(theme, words, lit),
        borderColor: glassLine(theme, lit),
        transform: `translateY(${rem(theme, -2)})`,
      },
    };
  },
  gradient: (theme, palette, color) => ({
    background: gradientFor(theme, color, palette),
    color: gradientInk(theme, color, palette),
    '&:hover': {
      filter: `brightness(${gradientHoverBrightness(gradientInk(theme, color, palette), gradientGround(theme, color, palette), wordNumber(theme))})`,
      transform: `translateY(${rem(theme, -2)})`,
      boxShadow: theme.shadows[12],
    },
  }),
};

/**
 * The label of a button that is off, in the range the theme declares (`./tokens/disabled-ink`), on the ground it really
 * stands on: the disabled fill MUI's `contained` takes, the bare page, or, for a gradient, its two stops, which stay
 * painted. On a soft `ground` that is what lies around it.
 */
const disabledLabel = (theme: Theme, variant: string | undefined, palette: ColorPalette, color: string, ground?: string): string =>
  disabledInk(theme, variant === 'gradient'
    ? { on: gradientGround(theme, color, palette, DEFAULT_WORD), from: gradientInk(theme, color, palette, DEFAULT_WORD) }
    : { filled: variant !== 'outline' && variant !== 'text', on: ground === undefined ? undefined : [ground] });

const OFF_VARIANT: Record<string, (theme: Theme, palette: ColorPalette, color: string) => CSSObject> = {
  solid: () => ({ outline: 'none' }),
  gradient: (theme, palette, color) => ({ backgroundImage: gradientFor(theme, color, palette, DEFAULT_WORD) }),
  glass: (theme) => ({ backdropFilter: 'none', borderColor: faintLine(theme) }),
};

/**
 * What a button that is off writes over its variant: its label; no line round a solid one; the stops of a gradient one as
 * the default number holds them; and, round a glass one, the faint divider with no blur behind it. A blur inside a glass Card lays the Card's own paper under the label a second time, a ground the label was
 * not calculated on.
 */
export const offStyles = (...of: Parameters<typeof disabledLabel>): CSSObject => ({
  color: disabledLabel(...of),
  ...OFF_VARIANT[of[1] ?? '']?.(of[0], of[2], of[3]),
});

/** The styles a variant paints with: none for a name it does not know. */
export const variantStyles = (
  theme: Theme,
  variant: string | undefined,
  palette: ColorPalette,
  color: string,
): CSSObject => VARIANT_STYLES[variant ?? '']?.(theme, palette, color) ?? {};

/** The colour a variant paints its label in, or `undefined` for a variant with none of its own. */
export const buttonInk = (...of: Parameters<typeof variantStyles>): string | undefined => variantStyles(...of).color as string | undefined;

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
  if (variant === 'gradient') return gradientGround(theme, color, palette);
  const fill = variantStyles(theme, variant, palette, color).backgroundColor;
  return typeof fill === 'string' && fill !== 'transparent' ? [fill] : [];
};
