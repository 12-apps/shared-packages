/** HOW WIDE A CHART'S WORDS ARE on the web, read from the page's type, so that it is known while the chart is hidden too. */

/** In px. Widths are rounded, and an exact fit would be cut short. */
export const ROUNDING = 1;

/** The type the page gives an element. */
export interface Face {
  style: string;
  weight: string | number;
  family: string;
  /** The type size and the space after each letter, in px. */
  size: number;
  spacing: number;
}

export function faceOf(element: Element): Face {
  const { fontStyle, fontWeight, fontFamily, fontSize, letterSpacing } = getComputedStyle(element);
  return { style: fontStyle, weight: fontWeight, family: fontFamily, size: parseFloat(fontSize) || 0, spacing: parseFloat(letterSpacing) || 0 };
}

/** The letters as a person counts them: an accent or a flag is one with what it is made of. */
const lettersOf = (words: string): string[] => ('Segmenter' in Intl ? Array.from(new Intl.Segmenter().segment(words), ({ segment }) => segment) : Array.from(words));

let pen: CanvasRenderingContext2D | null = null;

/** How wide a line is, in px, whether or not it is drawn. 0 where no canvas can tell. */
export function widthOf(words: string, { style, weight, family, size, spacing }: Face): number {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return 0;
  // An SVG text draws a run of spaces as one, and none at its ends.
  const drawn = words.replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
  pen.font = `${style} ${weight} ${size}px ${family}`;
  return pen.measureText(drawn).width + lettersOf(drawn).length * spacing;
}

/** The most letters that fit in `room` with an ellipsis after them. */
export function cutWords(words: string, room: number, width: (words: string) => number): string {
  const letters = lettersOf(words);
  const cuts = letters.map((_, i) => `${letters.slice(0, i + 1).join('').trimEnd()}…`);
  return cuts.filter((cut) => width(cut) <= room).at(-1) ?? '…';
}
