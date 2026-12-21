/**
 * A text's width where nothing can measure it: the web's canvas-less case (a
 * test DOM, SSR) and every native render. One estimate for both, on the
 * generous side, so a figure said to fit does fit.
 */

/** Width in px of `text` at a size and weight. */
export type TextMeasure = (text: string, px: number, weight: number) => number;

export const DIGITS = '0123456789';
// The estimate's per-character widths, in em, for a bold figure.
const ESTIMATE_DIGIT_EM = 0.62;
const ESTIMATE_OTHER_EM = 0.6;

/** The estimated width, as if the text were bold whatever its weight. */
export function estimateText(text: string, px: number): number {
  let em = 0;
  for (const char of text) em += DIGITS.includes(char) ? ESTIMATE_DIGIT_EM : ESTIMATE_OTHER_EM;
  return em * px;
}

/** The widest text of a list, in px (0 for none). */
export function widestText(texts: readonly string[], measure: TextMeasure, px: number, weight: number): number {
  return texts.reduce((widest, text) => Math.max(widest, measure(text, px, weight)), 0);
}
