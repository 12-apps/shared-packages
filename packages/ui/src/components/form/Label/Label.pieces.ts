/** Longer than a word of Portuguese or English on a form: an e-mail or a code, which breaks rather than cross the screen. */
const UNBROKEN_LETTERS = 18;

/** The spaces a line may end at, and the zero-width one. Not U+00A0, U+2007, U+202F or U+FEFF, which hold what is round them together. */
const SPACE = /[\t-\r \u1680\u2000-\u2006\u2008-\u200b\u2028\u2029\u205f\u3000]/;

/** Kana, Chinese characters, Hangul and the full-width letters: a line may end between any two. */
const IDEOGRAPH =
  /[\u3041-\u3096\u309d-\u30fa\u30fc-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7a3\uf900-\ufaff\uff10-\uff19\uff21-\uff3a\uff41-\uff5a]|[\ud840-\ud8bf][\udc00-\udfff]/;
/** Brackets and quotes that stay with what follows them. */
const OPENS = /[([{\u201c\u2018\u300c\u300e\u3010\u3008\u300a\u3014\uff08\uff3b\uff5b]/;
/** And those, with the full stops and commas, that stay with what is before them. */
const CLOSES = /[)\]}\u201d\u2019\u300d\u300f\u3011\u3009\u300b\u3015\uff09\uff3d\uff5d\u3001\u3002\uff0c\uff0e\uff01\uff1f\uff1a\uff1b\u2026]/;

const HYPHENS = ['-', '\u2010'];
const EN_DASH = '\u2013';
const EM_DASH = '\u2014';

const isLetter = (sign: string): boolean => sign.toLowerCase() !== sign.toUpperCase();
const isWordSign = (sign: string): boolean => isLetter(sign) || /\d/.test(sign);

/** Round an ideograph no space is needed; only punctuation stays with it. */
function breaksRoundIdeograph(before: string, after: string): boolean {
  if (IDEOGRAPH.test(after)) return IDEOGRAPH.test(before) || isWordSign(before) || CLOSES.test(before);
  return IDEOGRAPH.test(before) && (isWordSign(after) || OPENS.test(after));
}

/** Whether a line may end after `piece` and before `after`, with no space between them. */
function breaksAfter(piece: string[], after: string): boolean {
  const before = piece[piece.length - 1] ?? '';
  if (before === '') return false;
  if (after === EM_DASH || before === EM_DASH || before === EN_DASH) return after !== before;
  // `0001-90` and `Auto-atendimento`, never the sign of a number: `-5,00`, `R$-5,00`, `(-5)`.
  if (HYPHENS.includes(before)) return isWordSign(piece[piece.length - 2] ?? '') && (isWordSign(after) || IDEOGRAPH.test(after));
  return breaksRoundIdeograph(before, after);
}

/**
 * THE PIECES OF A TEXT THAT STAY WHOLE, one for each place a line may end: what
 * a label is never narrower than. A piece ends only where Chromium breaks the
 * drawn text; where in doubt it goes on, which costs a few pixels and never cuts
 * a word. So `a/b` is one piece.
 */
export function wholePieces(text: string): string[] {
  return pieceRanges(text).map(([start, end]) => text.slice(start, end));
}

/** Where in the text each of them starts and ends. */
function pieceRanges(text: string): Array<[start: number, end: number]> {
  const ranges: Array<[number, number]> = [];
  let piece: string[] = [];
  let at = 0;
  const end = (): void => {
    if (piece.length > 0) ranges.push([at - piece.join('').length, at]);
    piece = [];
  };
  // By character, not by unit: a rare Chinese one takes two.
  for (const sign of Array.from(text)) {
    if (SPACE.test(sign) || breaksAfter(piece, sign)) end();
    if (!SPACE.test(sign)) piece.push(sign);
    at += sign.length;
  }
  end();
  return ranges;
}

/** The same, only the start of one too long to hold. */
export function heldRanges(text: string): Array<[start: number, end: number]> {
  return pieceRanges(text).map(([start, end]) => {
    const held = Array.from(text.slice(start, end)).slice(0, UNBROKEN_LETTERS).join('');
    return [start, start + held.length];
  });
}

/** The words of them, each once. */
export function heldPieces(text: string): string[] {
  return Array.from(new Set(heldRanges(text).map(([start, end]) => text.slice(start, end))));
}

/** Whether the text can be drawn narrower than on one line. */
export function canGiveWay(text: string): boolean {
  const pieces = wholePieces(text);
  return pieces.length > 1 || pieces.some((piece) => Array.from(piece).length > UNBROKEN_LETTERS);
}
