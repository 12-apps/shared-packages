import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha } from './color';
import { inkFor, type InkTheme } from './ink-for';
import { type GreyTheme, neutralTones } from './neutral-tones';
import { lit, NOTICE } from './notice';
import { fillHere } from './words-on-fill';

/**
 * THE COLOURS OF A HINT'S BUBBLE (`Tooltip`, `InteractiveTooltip`), for both renderers: what it is painted in, the ink of
 * its words held there at the number the theme declares, its hairline and its glow.
 */

/** What a bubble is painted in: `inverse` and `canvas` are steps of the theme's grey ramp, `paper` its paper, `glass` that paper let through. */
export type BubbleGround = 'inverse' | 'black' | 'white' | 'canvas' | 'paper' | 'glass';

type BubbleTheme = InkTheme & GreyTheme & { palette: { mode: 'light' | 'dark'; text: { primary: string }; primary: { main: string }; divider: string } };

export interface BubbleRequest {
  ground: BubbleGround;
  /** How much of the paper a `glass` bubble keeps. */
  paper?: number;
  /** The share of its colour the hairline keeps; none, no hairline. */
  edge?: number;
  /** The share of the brand its glow keeps; none, no glow. */
  glow?: number;
}

export interface BubblePaint {
  ground: string;
  ink: string;
  edge?: string;
  glow?: string;
}

/** How a ground of the bubble is painted, the ink wanted on it and the colour of its hairline. */
const bubbleLook = (theme: BubbleTheme, ground: BubbleGround, paper: number): [ground: string, ink: string, edge: string] => {
  const { background, text, divider, mode } = theme.palette;
  const { black, white } = ABSOLUTE_INK;
  const { inverseSurface, canvas } = neutralTones(theme);
  const looks: Record<BubbleGround, [string, string, string]> = {
    inverse: [inverseSurface, white, divider],
    black: [black, white, white],
    // By night the theme's own word is white too.
    white: [white, mode === 'dark' ? inverseSurface : text.primary, black],
    canvas: [canvas, black, black],
    paper: [background.paper, text.primary, divider],
    glass: [alpha(background.paper, paper), text.primary, divider],
  };
  return looks[ground];
};

/** `theme` is the one around the trigger: a `glass` bubble lets what lies there through, so its words are held on the mix. */
export const bubblePaint = (theme: BubbleTheme, { ground, paper = 1, edge, glow }: BubbleRequest): BubblePaint => {
  const [plain, ink, line] = bubbleLook(theme, ground, paper);
  // Lit here and not by a filter, which would light the words along with it.
  const painted = glow === undefined ? plain : lit(plain, NOTICE.glow.brightness);
  return {
    ground: painted,
    ink: inkFor(theme, { ink, on: [fillHere(theme) ?? [], painted] }),
    edge: edge === undefined ? undefined : alpha(line, edge),
    glow: glow === undefined ? undefined : alpha(theme.palette.primary.main, glow),
  };
};
