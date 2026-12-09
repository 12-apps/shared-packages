import type { PDFFont } from "pdf-lib";

/** Format controls (zero-width, bidi, BOM), variation selectors and line separators: invisible, so never drawn. */
const INVISIBLE = /[\p{Cf}\p{Variation_Selector}\p{Zl}\p{Zp}]/gu;
/** The spaces a face may lack but that mean a plain space on paper. */
const SPACES = /[\u00a0\u202f\u2007\u2009\u200a\t]/g;
const ELLIPSIS = "\u2026";

/**
 * What stands in for a character Noto Sans has no glyph for, where ASCII says
 * the same thing. Anything else the face lacks is dropped.
 */
const STAND_IN: Readonly<Record<string, string>> = {
  "\u2192": "->",
  "\u2190": "<-",
  "\u2194": "<->",
  "\u2265": ">=",
  "\u2264": "<=",
  "\u2248": "~",
  "\u2260": "!=",
};

/**
 * One face, with the set of characters it can actually encode. Measuring and
 * cleaning live together because a width is only meaningful for text the face
 * will draw.
 */
export class Face {
  private readonly encodable: Set<number>;
  private readonly widths = new Map<string, number>();

  constructor(readonly font: PDFFont) {
    this.encodable = new Set(font.getCharacterSet());
  }

  /**
   * One line of text as the face can set it: composed (NFC, so "c" plus a
   * combining tilde is one glyph), odd spaces flattened, invisible controls
   * removed, and every character with no glyph replaced by its ASCII stand-in
   * or dropped, never printed as a box or a question mark.
   */
  clean(text: string): string {
    const flat = text.normalize("NFC").replace(SPACES, " ").replace(INVISIBLE, "").replace(/[\r\n]+/g, " ");
    let out = "";
    for (const char of flat) out += this.encodable.has(char.codePointAt(0) ?? 0) ? char : (STAND_IN[char] ?? "");
    return out;
  }

  /** The width of text that is already clean, at `size`. Short strings are remembered. */
  measure(clean: string, size: number): number {
    const key = clean.length <= 120 ? `${size}|${clean}` : undefined;
    const known = key === undefined ? undefined : this.widths.get(key);
    if (known !== undefined) return known;
    const width = this.font.widthOfTextAtSize(clean, size);
    if (key !== undefined && this.widths.size < 4000) this.widths.set(key, width);
    return width;
  }

  /** The clean text cut with an ellipsis so it is no wider than `maxWidth`. */
  fit(clean: string, size: number, maxWidth: number): string {
    if (this.measure(clean, size) <= maxWidth) return clean;
    const chars = [...clean];
    let low = 0;
    let high = chars.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (this.measure(`${chars.slice(0, mid).join("").trimEnd()}${ELLIPSIS}`, size) <= maxWidth) low = mid;
      else high = mid - 1;
    }
    return `${chars.slice(0, low).join("").trimEnd()}${ELLIPSIS}`;
  }

  /**
   * Greedy word wrap to `maxWidth`. A line break in the text starts a new line;
   * a word wider than the whole width is broken between characters rather
   * than overflowing the margin.
   */
  wrap(text: string, size: number, maxWidth: number): string[] {
    return text
      .normalize("NFC")
      .split(/\r\n|\r|\n/)
      .flatMap((paragraph) => this.wrapParagraph(this.clean(paragraph), size, maxWidth));
  }

  private wrapParagraph(clean: string, size: number, maxWidth: number): string[] {
    const words = clean.split(" ").filter((word) => word !== "");
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line === "" ? word : `${line} ${word}`;
      if (this.measure(next, size) <= maxWidth) {
        line = next;
        continue;
      }
      if (line !== "") lines.push(line);
      const pieces = this.breakWord(word, size, maxWidth);
      line = pieces.pop() ?? "";
      lines.push(...pieces);
    }
    lines.push(line);
    return lines;
  }

  /** A word split into pieces that each fit `maxWidth` (one piece when it already fits). */
  private breakWord(word: string, size: number, maxWidth: number): string[] {
    const pieces: string[] = [];
    let piece = "";
    for (const char of word) {
      if (piece !== "" && this.measure(piece + char, size) > maxWidth) {
        pieces.push(piece);
        piece = "";
      }
      piece += char;
    }
    pieces.push(piece);
    return pieces;
  }
}
