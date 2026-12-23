/**
 * The numbers the native `CodeEditor` is drawn with, in dp. The web's come
 * from Monaco and its own `rem` sizes; these are the same design values.
 */

/** The editor's height when none is given: the design's 400px. */
export const CODE_EDITOR_DEFAULT_HEIGHT = 400;

/** The editor area never lays out shorter than this, as the web's wrapper. */
export const CODE_EDITOR_MIN_HEIGHT = 200;

/** A line is this many times the font size tall. */
export const CODE_EDITOR_LINE_HEIGHT = 1.5;

/** Monaco's `padding: { top: 16, bottom: 16 }`. */
export const CODE_EDITOR_BODY_PADDING = 16;

/** The space either side of the line numbers, and the code's own left inset. */
export const CODE_EDITOR_GUTTER_PADDING = 12;

/** The gutter always fits this many digits, so it does not jump at line 10. */
export const CODE_EDITOR_GUTTER_MIN_DIGITS = 2;

/** A monospace glyph's advance, as a share of the font size. */
export const CODE_EDITOR_CHAR_WIDTH = 0.6;

/** The language badge's text, and the glyph beside it. */
export const CODE_EDITOR_BADGE = { fontSize: 12, glyph: 14, letterSpacing: 0.05 } as const;

/** An action button: a `size="small"` `IconButton`, a 20px glyph in 5px of padding. */
export const CODE_EDITOR_ACTION = { glyph: 20, padding: 5 } as const;

/** How long the copy button says it copied. */
export const CODE_EDITOR_COPIED_MS = 2000;

/** `height="320px"` or `320`: the dp it lays out at; anything else falls back to the default. */
export const editorHeight = (height: number | string | undefined): number => {
  if (typeof height === 'number') return Number.isFinite(height) && height > 0 ? height : CODE_EDITOR_DEFAULT_HEIGHT;
  const px = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/.exec(height ?? '');
  return px ? Number(px[1]) : CODE_EDITOR_DEFAULT_HEIGHT;
};

/** The logical lines of a text, `\r\n` and `\n` alike. */
export const editorLines = (value: string): string[] => value.split(/\r?\n/);

/** The gutter's width for `count` lines. */
export const gutterWidth = (count: number, fontSize: number): number =>
  Math.ceil(Math.max(CODE_EDITOR_GUTTER_MIN_DIGITS, String(count).length) * fontSize * CODE_EDITOR_CHAR_WIDTH) +
  2 * CODE_EDITOR_GUTTER_PADDING;
