/**
 * A TEXT THAT MAY BREAK AFTER A MARK, FOR BOTH RENDERERS.
 *
 * An id is one word to a browser: in a narrow column it is cut wherever the
 * line ends. With `after="."` it is cut after a dot first.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

export interface BreakAfterBaseProps {
  text: string;
  /** The mark a line may end with, such as `.`, `/` or `::`. */
  after: string;
}

/** `text` cut after each `after`; the parts joined are the text again. */
export function partsAfter(text: string, after: string): string[] {
  if (after === '') return [text];
  const pieces = text.split(after);
  const last = pieces.pop() ?? '';
  const parts = pieces.map((piece) => piece + after);
  return last === '' ? parts : [...parts, last];
}
