import { alpha } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';

import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';

type Sx = Record<string, unknown>;

export interface ChosenPalette {
  main: string;
  /** The step a `tinted` option writes its label from. */
  dark: string;
  /** The step under the pointer, the theme's `hover` where it has one. */
  hover: string;
  contrastText: string;
}

/**
 * The chosen option in every state. MUI's own `.Mui-selected:hover` (and its
 * focus-visible) out-rank a plain `.Mui-selected` rule and paint the chosen
 * option a translucent grey under white text: hovered, as it always is right
 * after a click, or focused, it stopped reading as chosen (FUT-3831). Keyboard
 * focus adds a `ring` in the colour given, on any part, never a new fill.
 */
export function chosenSx(theme: Theme, ring: string, chosen: Sx, hovered = chosen, focused = chosen): Sx {
  const width = rem(theme, FIELD_BORDER_WIDTH * 2);
  return {
    '&.Mui-selected': chosen,
    '&.Mui-selected:hover': hovered,
    '&.Mui-selected.Mui-focusVisible': focused,
    '&.Mui-focusVisible': { outline: `${width} solid ${ring}`, outlineOffset: width },
  };
}

/**
 * The colour's fill, the darker step on hover. `steady` (the framed look) keeps
 * the resting fill under the pointer: a tap on a touch screen leaves the hover
 * on, and the darker step of a warm brand reads as red.
 */
export function selectedSx(theme: Theme, palette: ChosenPalette, gradient: boolean, steady: boolean): Sx {
  const fill = (from: string): Sx => ({ backgroundColor: from, color: palette.contrastText });
  const drawn = (from: string): Sx => ({
    ...fill(from),
    ...(gradient && { background: `linear-gradient(135deg, ${from}, ${palette.hover})` }),
  });
  return chosenSx(theme, palette.main, drawn(palette.main), drawn(steady ? palette.main : palette.hover), fill(palette.main));
}

/**
 * The chosen option drawn NEUTRAL (`selection="quiet"`, FUT-4063): the text ink
 * on a faint wash of it, ringed by a hairline in the secondary ink (an inset
 * shadow, so the option does not grow when chosen). The ring and the ink carry
 * the choice, never a brand colour.
 */
export function quietSelectedSx(theme: Theme, steady: boolean): Sx {
  const { primary, secondary } = theme.palette.text;
  const chosen = (wash: number): Sx => ({
    backgroundColor: alpha(primary, wash),
    color: primary,
    boxShadow: `inset 0 0 0 ${rem(theme, FIELD_BORDER_WIDTH)} ${secondary}`,
  });
  return chosenSx(theme, primary, chosen(0.08), chosen(steady ? 0.08 : 0.12), chosen(0.08));
}
