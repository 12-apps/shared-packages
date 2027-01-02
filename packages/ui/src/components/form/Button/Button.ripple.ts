import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { getLuminance, isReadable } from '../../../tokens/color';
import { absoluteInk } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { PRESS_RING_WIDTH, pressMark } from './Button.metrics';

/**
 * THE PRESS RIPPLE OF A FILLED BUTTON IS PAINTED ON THE SIDE THAT NEVER LOWERS THE LABEL (FUT-4861).
 *
 * MUI paints a ripple in `currentColor`, the label's own colour, at about 30%.
 * Under the label (see `contentAboveRippleStyles`) it no longer veils the glyph,
 * but on a button that paints its own FILL (`solid`, `gradient`) it still moves
 * that fill toward the ink, and that is what dropped a held contained button's
 * label under 4.5:1. So its press ripple is painted in the absolute on the fill's
 * side of the ink: white where the fill is lighter than the label, black where it
 * is darker. It moves the fill away from the ink, never toward it.
 *
 * Only a variant with a fill of its own is tinted. `outline`, `text`, `ghost` and
 * `glass` sit on whatever the host paints, which the button cannot read: they
 * show a press beside the word instead ({@link quietPressStyles}), unless the
 * button is told its `ground` (`buttonGroundStyles`).
 * Opacity and timing are MUI's. The focus pulsate
 * (`.MuiTouchRipple-ripplePulsate`) keeps `currentColor` where it is drawn, on a
 * `glass` button: every other variant draws a ring instead (`focusRippleFor`).
 */
const FILLED_VARIANTS: ReadonlySet<string> = new Set(['solid', 'gradient']);

export const oppositeAbsolute = (theme: Theme, ink: string, fill: string): string => {
  // No light is read from a `var()` or a `color()`: MUI's own ripple then, as an unfilled button has.
  if (!isReadable(ink) || !isReadable(fill)) return 'currentColor';
  const { black, white } = absoluteInk(theme);
  return getLuminance(fill) >= getLuminance(ink) ? white : black;
};

export const pressRippleStyles = (
  theme: Theme,
  variant: string | undefined,
  ink: string | undefined,
  fill: string,
): CSSObject =>
  ink === undefined || !FILLED_VARIANTS.has(variant ?? '')
    ? {}
    : {
        '& .MuiTouchRipple-ripple:not(.MuiTouchRipple-ripplePulsate)': {
          color: oppositeAbsolute(theme, ink, fill),
        },
      };

const PRESSED = ':has(.MuiTouchRipple-ripple:not(.MuiTouchRipple-ripplePulsate))';

/**
 * Where the press rules live: a browser with no `:has()` keeps MUI's ripple. jsdom skips the whole
 * block, whose selectors it answers with an error per element, which doubled the time of a host's tests.
 */
export const QUIET_PRESS = '@supports selector(:has(*))';

/** A button while a press ripple lives in it, the focus pulsate not counted. */
const held = `&${PRESSED}`;

/**
 * The same button under a mouse, at the weight of a plain `&:hover`: later than
 * the variant's own hover, so it undoes it, and earlier than the caller's `sx`,
 * which still decides both states. A selected (`active`) `text` button keeps its
 * wash, the only selected look drawn at rest.
 */
const heldUnderMouse = (variant: string | undefined): string => `&:where(${PRESSED}${variant === 'text' ? ':not(.active)' : ''}):hover`;

/** The ring a held button draws inside its edge in its own ink, or the `line` under its word, and nothing under the word. */
const heldMark = (theme: Theme, line: boolean): CSSObject => ({
  '& .MuiTouchRipple-root': { boxShadow: pressMark(line, rem(theme, PRESS_RING_WIDTH), 'currentColor') },
  '& .MuiTouchRipple-ripple': { color: 'transparent' },
});

/** That mark alone, for a control whose press keeps the ink and the ground the pointer shows, whoever states them. */
export const pressMarkStyles = (theme: Theme, line = false): CSSObject => ({ [QUIET_PRESS]: { [held]: heldMark(theme, line) } });

/**
 * A HELD `outline`, `text`, `ghost` OR `glass` BUTTON READS AS IT DOES AT REST (FUT-8231).
 *
 * MUI's ripple is the word's own ink at 30% under the word, which took a label
 * from 4.56:1 to 3.06:1. A thinner one is no answer: an ink held just over its
 * number leaves room for under 1% of itself, which nobody sees, and on a ground
 * the button cannot know any wash lowers some word. So nothing is laid under
 * the word: the button wears its rest fill and ink, or the caller's, and the
 * press is a ring inside its edge in that same ink, as visible on any ground as
 * the word is.
 * With no room beside the word (`line`, see `pressesOnALine`) it is a line under it.
 */
export const quietPressStyles = (theme: Theme, variant: string | undefined, { backgroundColor, color }: CSSObject, line = false): CSSObject =>
  color === undefined || FILLED_VARIANTS.has(variant ?? '')
    ? {}
    : {
        [QUIET_PRESS]: {
          [heldUnderMouse(variant)]: { backgroundColor, color },
          [held]: heldMark(theme, line),
        },
      };
