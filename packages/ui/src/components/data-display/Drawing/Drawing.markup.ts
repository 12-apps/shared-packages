/**
 * What both renderers draw: the document checked and completed, so the same
 * text shows the same picture on each. Pure, no DOM.
 */

/** What may stand before the root element, each matched where the last one ended. */
const PROLOG = /\s+|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE(?:[^[>]|\[[^\]]*\])*>/iy;

/** The root's opening tag; a quoted attribute may hold a `>`. */
const ROOT_TAG = /^<svg(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/;

/** `color="…"` or `style="color: …"`, and not `stop-color` or `flood-color`. */
const OWN_COLOR = /(?<![-\w])color\s*[=:]/;

/**
 * `<!ENTITY name "text">` with plain text and comments (one that names another
 * entity or holds markup is left out), the head of any other declaration, whose
 * name is taken all the same (XML keeps the first), or a comment, a processing instruction or a quoted literal,
 * taken whole so nothing in it is read. One left open runs to the end, so each
 * character is read once.
 */
const ENTITY =
  /<!--[\s\S]*?(?:-->|$)|<\?[\s\S]*?(?:\?>|$)|<!ENTITY\s+([A-Za-z_:][\w.:-]*)\s+(?:"((?:[^"&<]|<!--(?:(?!-->)[^"])*-->){0,1024})"|'((?:[^'&<]|<!--(?:(?!-->)[^'])*-->){0,1024})')\s*>|<!ENTITY\s+([A-Za-z_:][\w.:-]*)\s|"[^"]*(?:"|$)|'[^']*(?:'|$)/g;
const REFERENCE = /&([A-Za-z_:][\w.:-]*);/g;
/**
 * A part XML takes literally, matched whole so nothing inside it is replaced;
 * a start tag, its quoted values whole; or a reference in text.
 */
const TOKEN =
  /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<[A-Za-z_:](?:[^<>"']|"[^"<]*"|'[^'<]*')*>|&([A-Za-z_:][\w.:-]*);/g;
/** The most text the declared entities may add to one document. */
const ENTITY_BUDGET = 1_000_000;
const ATTRIBUTE = /([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const LENGTH = /^\s*(\+?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(px|pt|pc|mm|cm|in|q)?\s*$/i;
/** CSS px in one of each absolute unit. */
const PIXELS = new Map([
  ['px', 1],
  ['pt', 4 / 3],
  ['pc', 16],
  ['in', 96],
  ['cm', 96 / 2.54],
  ['mm', 96 / 25.4],
  ['q', 96 / 101.6],
]);
/** Half a surrogate pair, which `encodeURIComponent` throws on. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** The entities a DOCTYPE's internal subset declares with plain text. */
function declaredEntities(doctype: string): Map<string, string | undefined> {
  const found = new Map<string, string | undefined>();
  for (const [, name, quoted, single, other] of doctype.matchAll(ENTITY)) {
    const declared = name ?? other;
    if (declared !== undefined && !found.has(declared)) found.set(declared, quoted ?? single);
  }
  return found;
}

/**
 * An attribute that took entity text, in quotes that text cannot end: a device
 * does not decode `&quot;`, so that stays the last resort.
 */
function quote(name: string, value: string, own: string): string {
  const other = own === '"' ? "'" : '"';
  if (!value.includes(own)) return `${name}=${own}${value}${own}`;
  if (!value.includes(other)) return `${name}=${other}${value}${other}`;
  const escaped = own === '"' ? '&quot;' : '&apos;';
  return `${name}=${own}${value.replaceAll(own, escaped)}${own}`;
}

/** Each reference to a declared entity replaced by its text, once: what it puts in is not read again. */
function expand(text: string, entities: Map<string, string | undefined>): string {
  if (entities.size === 0) return text;
  let budget = ENTITY_BUDGET;
  const written = (match: string, name: string): string => {
    const value = entities.get(name);
    if (value === undefined || value.length > budget) return match;
    budget -= value.length;
    return value;
  };
  return text.replace(TOKEN, (match, name: string | undefined) => {
    if (name !== undefined) return written(match, name);
    if (match.startsWith('<!')) return match;
    return match.replace(ATTRIBUTE, (attribute, key: string, double?: string, single?: string) => {
      const raw = double ?? single ?? '';
      const value = raw.replace(REFERENCE, written);
      return value === raw ? attribute : quote(key, value, double === undefined ? "'" : '"');
    });
  });
}

/** The text from the root on, the DOCTYPE's entities written out and what trails the root dropped. */
function fromRoot(svg: string): string {
  const prolog = new RegExp(PROLOG);
  let start = 0;
  let doctype = '';
  for (let match = prolog.exec(svg); match; match = prolog.exec(svg)) {
    start = prolog.lastIndex;
    if (/^<!DOCTYPE/i.test(match[0])) doctype = match[0];
  }
  let rest = svg.slice(start).trimEnd();
  while (rest.endsWith('-->') && rest.includes('<!--')) {
    rest = rest.slice(0, rest.lastIndexOf('<!--')).trimEnd();
  }
  return expand(rest, declaredEntities(doctype));
}

/** An absolute length in px, or 0 for one that names no size of its own (`50%`, `2em`). */
function pixels(length: string | undefined): number {
  const [, size, unit = 'px'] = LENGTH.exec(length ?? '') ?? [];
  const value = Number(size) * (PIXELS.get(unit.toLowerCase()) ?? 0);
  return Number.isFinite(value) ? value : 0;
}

/**
 * A root sized by `width` and `height` alone scales in a browser's `<img>` and
 * not on a device; the `viewBox` those two imply makes both scale it.
 */
function impliedViewBox(root: string): string {
  const attributes = new Map(
    Array.from(root.matchAll(ATTRIBUTE), ([, name = '', quoted, single]) => [name, quoted ?? single]),
  );
  if (attributes.has('viewBox')) return '';
  const width = pixels(attributes.get('width'));
  const height = pixels(attributes.get('height'));
  return width > 0 && height > 0 ? ` viewBox="0 0 ${width} ${height}"` : '';
}

/**
 * The document to draw, or `null` when the text is empty, is not an SVG
 * document, or is cut short.
 *
 * The root gets what a standalone image needs and a hand-written document often
 * leaves out: `xmlns` (an `<img>` draws nothing without it), `xmlns:xlink` when
 * an `xlink:` attribute is used, and `color`, so `currentColor` is SVG's own
 * black on both renderers rather than whatever text surrounds a native one.
 */
export function svgDocument(svg: string): string | null {
  const text = fromRoot(svg);
  const root = ROOT_TAG.exec(text)?.[0];
  if (root === undefined) return null;
  const complete = root.endsWith('/>') ? text === root : /<\/svg\s*>$/.test(text);
  if (!complete) return null;

  const added = [
    /\sxmlns\s*=/.test(root) ? '' : ' xmlns="http://www.w3.org/2000/svg"',
    /\sxlink:/.test(text) && !/\sxmlns:xlink\s*=/.test(root) ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : '',
    OWN_COLOR.test(root) ? '' : ' color="black"',
    impliedViewBox(root),
  ].join('');
  return `<svg${added}${text.slice('<svg'.length)}`;
}

/** The document as an image URL: UTF-8, percent-encoded, so `#`, `%`, quotes and line breaks survive. */
export function svgDataUri(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup.replace(LONE_SURROGATE, '\uFFFD'))}`;
}
