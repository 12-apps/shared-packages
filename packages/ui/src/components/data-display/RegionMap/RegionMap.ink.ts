import { REGION_MAP_METRICS as M } from './RegionMap.metrics';
import { washUnderWord, wordUnderWashes } from '../pressable-ink';
import { glassOf, paneOf } from '../../../tokens/glass';
import type { InkTheme } from '../../../tokens/ink-for';
import { type PaintedRole, roleMark, roleTyped, roleWord } from '../../../tokens/role-paint';
import { heldOnFill, statedWord } from '../../../tokens/words-on-fill';

/**
 * WHAT A REGION MAP IS DRAWN IN, for both renderers (FUT-8239).
 *
 * The drawing stands on a card of its own. The legend and the list paint nothing: they stand on whatever lies around the
 * map, so their words and marks are held there.
 */

/** A theme of either renderer, as far as the map reads it. */
export interface RegionMapTheme extends InkTheme {
  palette: InkTheme['palette'] & {
    primary: PaintedRole;
    info: PaintedRole;
    text: { primary: string; secondary: string };
    action: { hover: string };
  };
}

/** What is drawn on the map's own card. */
export const drawingInk = (theme: RegionMapTheme) => {
  const { primary, info, text, background } = theme.palette;
  return {
    /** The pin, its solid circles, the centre, and the line of a highlighted area. */
    pin: roleMark(theme, primary),
    /** The dashed circles. */
    circle: roleMark(theme, info),
    pinCircle: roleTyped(primary, M.pinCircle.fillAlpha),
    highlight: roleTyped(primary, M.highlight.fillAlpha),
    hatch: glassOf(paneOf(text.primary, M.hatch.groundAlpha)),
    ghostDot: glassOf(paneOf(background.paper, M.ghost.dotAlpha)),
  };
};

/** The legend and the list: a quiet word, and the marks that repeat the drawing's. */
export const aroundInk = (theme: RegionMapTheme) => {
  const { pin, circle, hatch } = drawingInk(theme);
  const mark = (ink: string): string => heldOnFill(theme, ink, undefined, 'nonText');
  const quiet = theme.palette.text.secondary;
  const line = mark(quiet);
  return {
    quiet: statedWord(theme, quiet),
    line,
    pin: mark(pin),
    circle: mark(circle),
    hatch,
    /** The swatch of the web's legend: the drawing's hatch, a line every `pitch`. */
    stripes: (width: string, pitch: string): string => `repeating-linear-gradient(135deg, ${line} 0 ${width}, ${hatch} ${width} ${pitch})`,
  };
};

/** How much of white or black a wash is where the theme's own would dim the words. */
const WASH_SHARE = 0.04;

/** `ink` as the word of a part that lays `own` under a pointer or a press, and the `wash` to lay there. */
const pressable = (theme: RegionMapTheme, ink: string, own: string): { word: string; wash: string } => {
  const word = wordUnderWashes(theme, ink, own);
  return { word, wash: washUnderWord(theme, word, own, WASH_SHARE) };
};

/** The button that opens the list: its word, and the ground it has under a pointer or a press (`own` on the page). */
export const toggleInk = (theme: RegionMapTheme, own: string): { word: string; wash: string } => pressable(theme, roleWord(theme.palette.primary), own);

/** What an excluded row keeps of its ground under a press. */
const PRESSED_SHARE = 0.7;

export interface RowInk {
  /** The row's own ground; none where it lets what is behind it through. */
  ground?: string;
  pressedGround: string;
  /** The line round a row with no ground. */
  line?: string;
  name: string;
  detail: string;
}

/** A row of the list: inverted when excluded, quiet when it lies outside the circles. */
export const rowInk = (theme: RegionMapTheme, excluded: boolean, outside: boolean): RowInk => {
  const { text, background, action } = theme.palette;
  if (excluded) {
    const pressed = glassOf(paneOf(text.primary, PRESSED_SHARE));
    const name = statedWord(theme, background.paper, [[text.primary, pressed]]);
    return { ground: text.primary, pressedGround: pressed, name, detail: name };
  }
  const quiet = pressable(theme, text.secondary, action.hover);
  const name = outside ? quiet : pressable(theme, text.primary, action.hover);
  return { pressedGround: name.wash, line: aroundInk(theme).line, name: name.word, detail: quiet.word };
};
