import { alpha, darken, lighten } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { blend } from '../../../tokens/color';
import {
  edgeOnSurfaces,
  fillUnderInk,
  gradientHoverBrightness,
  holdContrast,
  inkOverWash,
  LABEL_MIN_CONTRAST,
  solidAtRest,
  stopsUnderInk,
} from './Button.hover';
import { disabledInk } from '../../../tokens/disabled-ink';
import { controlPaint, type FillRole, type SolidPaint } from '../../../tokens/brand-fill';
import { fieldBorder } from '../../../tokens/field-height';
import { absoluteInk, inkPair } from '../../../tokens/ink';
import { pageGrounds } from '../../../tokens/page-grounds';
import { rem } from '../../../tokens/relative';
import { inkOver } from '../../../tokens/theme';
import { labelHere } from '../../../tokens/words-on-fill';
import { RAISED_EDGE_VAR } from '../../../utils/raised-paper';

export interface ColorPalette extends FillRole {
  dark: string;
  light: string;
}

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
 */
const gradientInk = (theme: Theme, color: string, palette: ColorPalette): string =>
  inkOver(gradientStops(theme, color, palette), palette.contrastText, inkPair(theme));

/**
 * The stops a gradient paints, each held at AA under its label (FUT-4894):
 * the better ink of two stops could still miss 4.5:1 on one of them (white on
 * the default primary-to-secondary pair read 4.47 and 4.23:1).
 */
const heldStops = (theme: Theme, color: string, palette: ColorPalette): string[] =>
  stopsUnderInk(gradientStops(theme, color, palette), gradientInk(theme, color, palette), absoluteInk(theme));

const gradientFor = (theme: Theme, color: string, palette: ColorPalette): string => {
  const [from, to] = heldStops(theme, color, palette);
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
 * bordered variant, so nothing that was already legible moves.
 */
const quietInk = (theme: Theme, palette: ColorPalette): string =>
  theme.palette.mode === 'dark' ? lighten(palette.main, 0.35) : darken(palette.main, 0.3);

/** The wash a hovered outline, ghost or text button lays over its surface. */
const WASH = 0.1;
const paper = (theme: Theme): string => theme.palette.background.paper;

/**
 * A COLOURED OUTLINE'S LABEL IS HELD AT AA ON ITS GROUND.
 *
 * It wrote in `palette.main` outright, the fill a solid button lays white ink
 * on, not a colour chosen to be read as text. In a dark host theme an orange
 * `main` (rgb 237,123,31) on a card read 4.07:1 (FUT-6887: "Abrir no app",
 * and every outline "Baixar" beside it). The label keeps `main` wherever that
 * already makes 4.5:1 on every ground, so a theme that passed moves nothing;
 * otherwise it takes the first step toward the separating absolute that
 * passes, keeping the hue. The border stays `main`: a boundary needs 3:1, not
 * a label's 4.5.
 */
const outlineInk = (theme: Theme, palette: ColorPalette): string =>
  holdContrast(palette.main, pageGrounds(theme), LABEL_MIN_CONTRAST, absoluteInk(theme));

/** A ghost or text label over its own hover wash, held at AA (FUT-6356). */
const quietWashInk = (theme: Theme, palette: ColorPalette, wash: string): string => {
  const ink = quietInk(theme, palette);
  return labelHere(theme, ink, wash, inkOverWash(ink, palette.main, paper(theme), WASH, absoluteInk(theme)));
};

/** What `ghost` and `text` share: a label on the bare ground, and a wash of the button's colour under the pointer. */
const quiet = (theme: Theme, palette: ColorPalette, wash = alpha(palette.main, WASH)): CSSObject => ({
  backgroundColor: 'transparent',
  color: labelHere(theme, quietInk(theme, palette)),
  '&:hover': { backgroundColor: wash, color: quietWashInk(theme, palette, wash) },
});

/** A brand's solid is its colour as typed ({@link controlPaint}); a signal's fill moves until its label reads. */
const solidPaint = (theme: Theme, palette: ColorPalette, color: string): SolidPaint =>
  controlPaint(theme, color, palette, () => {
    const { ink, fill } = solidAtRest(palette.main, palette.contrastText, absoluteInk(theme), inkPair(theme));
    return { ink, fill, hover: fillUnderInk(palette.dark, ink, absoluteInk(theme)) };
  });

const VARIANT_STYLES: Record<
  string,
  (theme: Theme, palette: ColorPalette, color: string) => CSSObject
> = {
  solid: (theme, palette, color) => {
    const { ink, fill, hover } = solidPaint(theme, palette, color);
    return {
      backgroundColor: fill,
      color: ink,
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
    const ink = color === 'neutral' ? theme.palette.text.primary : outlineInk(theme, palette);
    const wash = alpha(ink, WASH);
    return {
      backgroundColor: 'transparent',
      color: labelHere(theme, ink),
      border: color === 'neutral' ? fieldBorder(theme) : `1px solid ${palette.main}`,
      '&:hover': {
        backgroundColor: wash,
        // Label and border are held at AA / 3:1 over the wash (FUT-6356).
        color: labelHere(theme, ink, wash, inkOverWash(ink, ink, paper(theme), WASH, absoluteInk(theme))),
        borderColor: edgeOnSurfaces(
          color === 'neutral' ? theme.palette.text.secondary : palette.dark,
          [paper(theme), blend(paper(theme), ink, WASH)],
          absoluteInk(theme),
        ),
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
    const wash = alpha(palette.main, WASH);
    return {
      ...quiet(theme, palette, wash),
      border: `none`,
      '&.active': { backgroundColor: wash, color: labelHere(theme, quietInk(theme, palette), wash) },
    };
  },
  // The label is read through a thin paper on the ground, so it is held as a
  // coloured outline's is (FUT-4894: `main` read 3.11:1 on light paper).
  glass: (theme, palette) => {
    const [rest, lit] = [alpha(paper(theme), 0.1), alpha(paper(theme), 0.2)];
    const ink = outlineInk(theme, palette);
    return {
      backgroundColor: rest,
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
      color: labelHere(theme, ink, rest),
      '&:hover': {
        backgroundColor: lit,
        color: labelHere(theme, ink, lit, inkOverWash(ink, paper(theme), paper(theme), 0.2, absoluteInk(theme))),
        transform: `translateY(${rem(theme, -2)})`,
      },
    };
  },
  gradient: (theme, palette, color) => ({
    background: gradientFor(theme, color, palette),
    color: gradientInk(theme, color, palette),
    '&:hover': {
      filter: `brightness(${gradientHoverBrightness(gradientInk(theme, color, palette), heldStops(theme, color, palette))})`,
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
    ? { on: heldStops(theme, color, palette), from: gradientInk(theme, color, palette) }
    : { filled: variant !== 'outline' && variant !== 'text', on: ground === undefined ? undefined : [ground] });

/**
 * What a button that is off writes over its variant: its label, and no blur behind a glass one. A blur inside a glass
 * Card lays the Card's own paper under the label a second time, a ground the label was not calculated on.
 */
export const offStyles = (...of: Parameters<typeof disabledLabel>): CSSObject => ({ color: disabledLabel(...of), ...(of[1] === 'glass' ? { backdropFilter: 'none' } : {}) });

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
  if (variant === 'gradient') return heldStops(theme, color, palette);
  const fill = variantStyles(theme, variant, palette, color).backgroundColor;
  return typeof fill === 'string' && fill !== 'transparent' ? [fill] : [];
};
