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

/** Half a surrogate pair, which `encodeURIComponent` throws on. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

function fromRoot(svg: string): string {
  const prolog = new RegExp(PROLOG);
  let start = 0;
  while (prolog.test(svg)) start = prolog.lastIndex;
  let rest = svg.slice(start).trimEnd();
  while (rest.endsWith('-->') && rest.includes('<!--')) {
    rest = rest.slice(0, rest.lastIndexOf('<!--')).trimEnd();
  }
  return rest;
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
  ].join('');
  return `<svg${added}${text.slice('<svg'.length)}`;
}

/** The document as an image URL: UTF-8, percent-encoded, so `#`, `%`, quotes and line breaks survive. */
export function svgDataUri(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup.replace(LONE_SURROGATE, '\uFFFD'))}`;
}
