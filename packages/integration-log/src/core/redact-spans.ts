/**
 * Card context for TEXT. A body judged as text (a JSON string past the parse
 * limit, a body the caller or `wrapFetch` already cut) still says which
 * fields belong to a card: everything between `"card": {` and its closing
 * brace. Inside that span the key classifier judges keys as it does under a
 * `card` key in an object (`id`, `holder`, `name`, `number`, `exp_*`), so the
 * answer does not depend on how much of the body was read.
 *
 * Linear: one pattern finds the openers, one pass per span finds its close,
 * and an opener inside a span already found is skipped. A span whose close
 * was cut off runs to the end of the text.
 */
import { isCardContainer, normalizeKey } from './redact-keys';

/** `"card": {`, `card={`, `'cartao': {` — a key, a separator, an opening brace. */
const OBJECT_OPENER = /(?<![A-Za-z0-9_.[\]-])(["']?)([A-Za-z_][A-Za-z0-9_-]{0,63})\1[ \t]*[:=][ \t]*\{/g;

/**
 * The index after the bracket that closes the `{` or `[` at `open`, or the end
 * of the text when it never closes (a cut body). Brackets inside strings do
 * not count.
 */
export function closingBracketAfter(input: string, open: number): number {
  let depth = 0;
  for (let at = open; at < input.length; at += 1) {
    const char = input[at]!;
    if (char === '"') at = stringEndAfter(input, at);
    else if (char === '{' || char === '[') depth += 1;
    else if ((char === '}' || char === ']') && --depth === 0) return at + 1;
  }
  return input.length;
}

/** The index of the quote that closes the string opening at `quote`, skipping escapes (the end, when cut). */
function stringEndAfter(input: string, quote: number): number {
  for (let at = quote + 1; at < input.length; at += 1) {
    if (input[at] === '\\') at += 1;
    else if (input[at] === '"') return at;
  }
  return input.length;
}

/** The card spans of a text, `[start, end)`, in order and disjoint. */
function cardSpans(input: string): (readonly [number, number])[] {
  const spans: (readonly [number, number])[] = [];
  const pattern = new RegExp(OBJECT_OPENER.source, 'g');
  for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
    if (!isCardContainer(normalizeKey(match[2]!))) continue;
    const open = match.index + match[0].length - 1;
    const end = closingBracketAfter(input, open);
    spans.push([open, end]);
    pattern.lastIndex = end;
  }
  return spans;
}

/** Whether a position is inside a card span. Asked with increasing positions, so one pointer is enough. */
export class CardSpanCursor {
  private readonly spans: (readonly [number, number])[];
  private next = 0;

  constructor(input: string) {
    this.spans = cardSpans(input);
  }

  contains(position: number): boolean {
    while (this.next < this.spans.length && this.spans[this.next]![1] <= position) this.next += 1;
    const span = this.spans[this.next];
    return span !== undefined && span[0] <= position;
  }
}
