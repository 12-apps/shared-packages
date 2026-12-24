/**
 * `react-native-svg`'s parser drops a run of text that is only white space, so
 * `<tspan>Mesa</tspan> <tspan>4</tspan>` was drawn `Mesa4`, and it keeps the
 * line breaks in a run with letters. Each run in a `<text>` is rewritten as a
 * browser draws it, white space alone as CDATA, which the parser keeps. Device
 * only.
 */

/**
 * CDATA, a comment, a processing instruction, a tag (closing slash, name,
 * attributes, self-closing slash), a run of text, or a `<` that starts none.
 */
const PART =
  /<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<!--[\s\S]*?(?:-->|$)|<\?[\s\S]*?(?:\?>|$)|<(\/?)([A-Za-z_:][^\s<>/"']*)(?![^\s<>/"'])((?:[^<>"'/]|\/(?!>)|"[^"<]*"|'[^'<]*')*)(\/?)>|([^<]+)|</g;
/**
 * One attribute: its name and its value, in either kind of quotes. The value is
 * optional so that a name with none is passed over whole, not tried again from
 * each of its characters.
 */
const ATTRIBUTE = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
/** Only the white space XML knows; a non-breaking space is text. */
const XML_BLANK = /^[\t\n\r ]*$/;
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
  /** The part whose last character is a space the `<text>` may end on. */
  trailing: number | null;
}

const cdata = (text: string): string => `<![CDATA[${text}]]>`;

/** The element a tag opens, inside `parent`. */
function opened(parent: Open, name: string, attributes: string): Open {
  const space = [...attributes.matchAll(ATTRIBUTE)].find(
    ([, written, double, single]) => written === 'xml:space' && (double ?? single) !== undefined,
  );
  // A browser counts it on a `<text>` and inside one, and reads any other value as not `preserve`.
  const inherited = parent.drawn && parent.preserve;
  return {
    preserve: space === undefined ? inherited : (space[2] ?? space[3]) === 'preserve',
    drawn: (parent.drawn || name === 'text') && !UNSEEN.has(name),
  };
}

/** Text that will be drawn: the space waiting for it is written, unless it brings its own. */
function draw(parts: string[], line: Line, text: string): void {
  if (text === '') return;
  if (line.pending !== null && !/^[\t\n\r ]/.test(text)) parts[line.pending] = cdata(' ');
  Object.assign(line, { pending: null, trailing: null, spaced: /[\t\n\r ]$/.test(text) });
}

/** A run under `xml:space="preserve"`: all of it is drawn. */
function preserved(parts: string[], line: Line, part: string, text: string): void {
  const kept = /\S/.test(text) ? text : text.replace(/\r\n|[\t\n\r]/g, ' ');
  // A browser keeps the white space waiting before the run, whatever the run starts with.
  if (line.pending !== null) parts[line.pending] = cdata(' ');
  line.pending = null;
  draw(parts, line, kept);
  parts.push(/\S/.test(text) ? part : cdata(kept));
  // A browser collapses white space only against white space that collapses.
  line.spaced = false;
}

/** White space alone: one space, written only if text follows it. */
function wait(parts: string[], line: Line): void {
  if (line.spaced || line.pending !== null) return;
  line.pending = parts.push('') - 1;
}

/** A run as a browser draws it: each stretch of white space one space, none after another. */
function collapsed(parts: string[], line: Line, part: string, text: string, isCdata: boolean): void {
  if (XML_BLANK.test(text)) {
    wait(parts, line);
    return;
  }
  const single = text.replace(/[\t\n\r ]+/g, ' ');
  const kept = line.spaced && single.startsWith(' ') ? single.slice(1) : single;
  draw(parts, line, kept);
  // What the parser would drop, a non-breaking space alone, is written as CDATA too.
  const written = isCdata || !/\S/.test(kept) ? cdata(kept) : kept;
  const at = parts.push(kept === text && /\S/.test(text) ? part : written) - 1;
  if (kept.endsWith(' ')) line.trailing = at;
}

/** A part that is not a tag, or a tag as it is written: what it draws, and the part itself. */
function write(parts: string[], line: Line, inside: Open, part: string, run?: string, data?: string): void {
  const text = run ?? data;
  // A CDATA section left open is left for the parser to refuse.
  const open = data !== undefined && !part.endsWith(']]>');
  if (!inside.drawn || !text || open) parts.push(part);
  else if (inside.preserve) preserved(parts, line, part, text);
  else collapsed(parts, line, part, text, data !== undefined);
}

/** At the end of a `<text>` a browser drops the white space, waiting or written. */
function close(parts: string[], line: Line): void {
  if (line.trailing !== null) parts[line.trailing] = (parts[line.trailing] as string).replace(/ (\]\]>)?$/, '$1');
  Object.assign(line, { spaced: true, pending: null, trailing: null });
}

/** Into the element a tag opens, or out of the one it closes. */
function enter(parts: string[], stack: Open[], line: Line, closes: boolean, name: string, attributes: string): void {
  const inside = stack[stack.length - 1] as Open;
  if (!closes) stack.push(opened(inside, name, attributes));
  else if (stack.length > 1) stack.pop();
  // Only where the `<text>` itself closes: a `<title>` in it does not end its line.
  if (closes && inside.drawn && !(stack[stack.length - 1] as Open).drawn) close(parts, line);
}

/** The document with the white space of its `<text>`s as a browser draws it, kept for the parser. */
export function keptSpaces(markup: string): string {
  const parts: string[] = [];
  const stack: Open[] = [{ preserve: false, drawn: false }];
  const line: Line = { spaced: true, pending: null, trailing: null };
  for (const [part, data, closing, name, attributes = '', selfClosing, run] of markup.matchAll(PART)) {
    write(parts, line, stack[stack.length - 1] as Open, part, run, data);
    if (name !== undefined && selfClosing !== '/') enter(parts, stack, line, closing === '/', name, attributes);
  }
  return parts.join('');
}
