/** HOW WIDE A CHART'S WORDS ARE on the web, read from the page's type, so that it is known while the chart is hidden too. */

/** In px. Widths are rounded, and an exact fit would be cut short. */
export const ROUNDING = 1;

/** A space the page adds: a fixed one in px, and a share of the type's size where the page gives a percentage. */
interface Spacing {
  fixed: number;
  share: number;
}

/** The type the page gives an element. */
export interface Face {
  style: string;
  weight: string | number;
  family: string;
  /** The type size as the page computed it, and how many of it the words are written in. */
  type: string;
  em: number;
  /** The space after each letter. */
  after: Spacing;
  /** The space added to each one between words. */
  between: Spacing;
  /** Capitals or small letters, where the page turns the words into them. */
  letters: string;
}

/** `normal`, `2px`, `50%` or `calc(50% + 2px)`, as a browser computes them. */
function spacingOf(computed: string): Spacing {
  const terms = [...computed.matchAll(/([+-]?)\s*(\d*\.?\d+(?:e[+-]?\d+)?)(px|%)/gi)];
  const sumOf = (unit: string): number => terms.filter((term) => term[3] === unit).reduce((sum, [, sign, size]) => sum + Number(`${sign}${size}`), 0);
  return { fixed: sumOf('px'), share: sumOf('%') / 100 };
}

export function faceOf(element: Element): Face {
  const { fontStyle, fontWeight, fontFamily, fontSize, letterSpacing, wordSpacing, textTransform } = getComputedStyle(element);
  return {
    style: fontStyle,
    weight: fontWeight,
    family: fontFamily,
    type: fontSize,
    em: 1,
    after: spacingOf(letterSpacing),
    between: spacingOf(wordSpacing),
    letters: textTransform,
  };
}

/** The letters as a person counts them: an accent or a flag is one with what it is made of. */
const lettersOf = (words: string): string[] => ('Segmenter' in Intl ? Array.from(new Intl.Segmenter().segment(words), ({ segment }) => segment) : Array.from(words));

const capitalOf = (word: string): string => {
  const [first = '', ...rest] = lettersOf(word);
  return first.toUpperCase() + rest.join('');
};

/** The words in the letters that a `text-transform` draws them in. */
function turned(words: string, letters: string): string {
  if (letters === 'uppercase') return words.toUpperCase();
  if (letters === 'lowercase') return words.toLowerCase();
  if (letters !== 'capitalize') return words;
  // By the browser's own words, which end at a hyphen too.
  if ('Segmenter' in Intl) return Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(words), ({ segment }) => capitalOf(segment)).join('');
  return words.replace(/\S+/g, capitalOf);
}

let pen: CanvasRenderingContext2D | null = null;

/** How wide a line is, in px, whether or not it is drawn, asked at the size it is drawn at. 0 where no canvas can tell. */
export function widthOf(words: string, { style, weight, family, type, em, after, between, letters }: Face): number {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return 0;
  // An SVG text draws a run of spaces as one, and none at its ends.
  const drawn = turned(words, letters).replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
  // A space that does not break is one too.
  const spaces = drawn.match(/[ \u00a0]/g)?.length ?? 0;
  // Not measured at one size and multiplied: a browser may round each letter at each size, an emoji among them.
  pen.font = `${style} ${weight} ${type.replace(/^[\d.]+/, (size) => String(Number(size) * em))} ${family}`;
  // A percentage is of the size each line is drawn at, so it shrinks with it. The px do not.
  const inPx = ({ fixed, share }: Spacing): number => fixed + share * parseFloat(type) * em;
  return pen.measureText(drawn).width + lettersOf(drawn).length * inPx(after) + spaces * inPx(between);
}

/** The share of its size at which a line fits in `room`, no less than `least`. */
export function shareToFit(words: string, room: number, face: Face, least: number): number {
  const widthAt = (share: number): number => widthOf(words, { ...face, em: face.em * share });
  let share = 1;
  // One step is not always enough: rounded letters and the space after them do not shrink in proportion. Each step takes 1% at least, so it ends.
  for (let width = widthAt(share); width > room && share > least; width = widthAt(share)) share = Math.max(least, share * Math.min(room / width, 0.99));
  return share;
}

/** The most letters that fit in `room` with an ellipsis after them. */
export function cutWords(words: string, room: number, width: (words: string) => number): string {
  const letters = lettersOf(words);
  const cuts = letters.map((_, i) => `${letters.slice(0, i + 1).join('').trimEnd()}…`);
  return cuts.filter((cut) => width(cut) <= room).at(-1) ?? '…';
}
