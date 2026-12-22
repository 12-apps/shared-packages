/**
 * `react-native-svg`'s parser drops a run of text that is only white space, so
 * `<tspan>Mesa</tspan> <tspan>4</tspan>` was drawn `Mesa4`. The white space a
 * browser draws is written as CDATA, which the parser keeps. Device only.
 */

/**
 * CDATA, a comment, a processing instruction, a tag (closing slash, name,
 * attributes, self-closing slash), a run of text, or a `<` that starts none.
 */
const PART =
  /<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<!--[\s\S]*?(?:-->|$)|<\?[\s\S]*?(?:\?>|$)|<(\/?)([A-Za-z_:][^\s<>/"']*)((?:[^<>"'/]|\/(?!>)|"[^"<]*"|'[^'<]*')*)(\/?)>|([^<]+)|</g;
const XML_SPACE = /\sxml:space\s*=\s*(["'])(default|preserve)\1/;
/** The white space XML knows; a non-breaking space is text. */
const ENDS = /^([\t\n\r ]*)([\s\S]*?)([\t\n\r ]*)$/;
/** Holds text no one is shown. */
const UNSEEN = new Set(['title', 'desc', 'metadata']);

interface Open {
  preserve: boolean;
  /** Inside a `<text>`, the only place white space is drawn. */
  drawn: boolean;
}

/** Where the walk through one `<text>` stands. */
interface Line {
  /** Nothing is drawn yet, or the last thing drawn was a space. */
  spaced: boolean;
  /** The part holding white space that shows only if text follows it. */
  pending: number | null;
}

const cdata = (text: string): string => `<![CDATA[${text}]]>`;

/** The element a tag opens, inside `parent`. */
function opened(parent: Open, name: string, attributes: string): Open {
  const space = XML_SPACE.exec(attributes)?.[2];
  return {
    preserve: space === undefined ? parent.preserve : space === 'preserve',
    drawn: (parent.drawn || name === 'text') && !UNSEEN.has(name),
  };
}

/** Text that will be drawn: the space waiting for it is written, unless it brings its own. */
function draw(parts: string[], line: Line, text: string): void {
  if (text === '') return;
  if (line.pending !== null && !/^[\t\n\r ]/.test(text)) parts[line.pending] = cdata(' ');
  line.pending = null;
  line.spaced = /[\t\n\r ]$/.test(text);
}

/** A run of text the parser would drop, inside a `<text>`. */
function blank(parts: string[], line: Line, run: string, preserve: boolean): void {
  if (preserve) {
    const kept = run.replace(/\r\n|[\t\n\r]/g, ' ');
    parts.push(cdata(kept));
    draw(parts, line, kept);
    return;
  }
  const [, before = '', text = ''] = ENDS.exec(run) ?? [];
  const wait = (): void => {
    if (line.spaced || line.pending !== null) return;
    line.pending = parts.push('') - 1;
  };
  if (text === '') {
    wait();
    return;
  }
  // A non-breaking space, which the parser drops as it does a plain one.
  if (before !== '') wait();
  const kept = text.replace(/[\t\n\r ]+/g, ' ');
  draw(parts, line, kept);
  parts.push(cdata(kept));
  if (text.length + before.length < run.length) wait();
}

/** The document with the white space a browser draws in its `<text>`s kept for the parser. */
export function keptSpaces(markup: string): string {
  const parts: string[] = [];
  const stack: Open[] = [{ preserve: false, drawn: false }];
  const line: Line = { spaced: true, pending: null };
  for (const [part, data, closing, name, attributes = '', selfClosing, run] of markup.matchAll(PART)) {
    const inside = stack[stack.length - 1] as Open;
    if (run !== undefined && inside.drawn && !/\S/.test(run)) {
      blank(parts, line, run, inside.preserve);
      continue;
    }
    if (inside.drawn && (run !== undefined || data !== undefined)) draw(parts, line, run ?? data ?? '');
    parts.push(part);
    if (name === undefined || selfClosing === '/') continue;
    if (closing === '/') {
      if (stack.length > 1) stack.pop();
    } else stack.push(opened(inside, name, attributes));
    // Out of the `<text>`: white space still waiting is at its end, where a browser drops it.
    if (!(stack[stack.length - 1] as Open).drawn && inside.drawn) Object.assign(line, { spaced: true, pending: null });
  }
  return parts.join('');
}
