import DOMPurify from 'dompurify';

import { dropStyles } from './RichTextEditor.unwrap';

// Deliberately narrow: anything not listed is stripped, and no data-* attributes
// survive, so pasted markup cannot smuggle in behaviour.
const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    'p', 'br', 'strong', 'em', 'u', 's', 'a', 'img', 'ul', 'ol', 'li',
    'blockquote', 'pre', 'code', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div',
    // Kept only to be renamed to `strong` and `em` below: never in the output.
    'b', 'i',
  ],
  ALLOWED_ATTR: ['href', 'src', 'alt', 'target', 'rel', 'style', 'class'],
  ALLOW_DATA_ATTR: false,
  KEEP_CONTENT: true,
};

// The browser's own bold and italic tags, which a paste brings in: they are the
// editor's `strong` and `em`, so the editor shows what the value holds (FUT-6594).
const renamedCopyOf = (element: Element): Element => {
  const renamed = element.ownerDocument.createElement(element.tagName === 'B' ? 'strong' : 'em');
  // The few attributes the allow-list kept (a class) go along.
  Array.from(element.attributes).forEach(({ name, value }) => renamed.setAttribute(name, value));
  renamed.append(...Array.from(element.childNodes));
  return renamed;
};

// A `b` or `i` whose own style sets the weight or the slant back to normal is
// no bold or italic: Google Docs wraps every copy in
// `<b style="font-weight:normal" id="docs-internal-guid-…">`, and renaming it
// before the style is dropped made the whole paste bold.
// A weight below 600 (normal, lighter, 100-500) is not bold.
const NOT_BOLD = /^(?:normal|lighter|[1-5]\d\d)$/;

const isUndone = (element: HTMLElement): boolean =>
  element.tagName === 'B'
    ? NOT_BOLD.test(element.style.fontWeight.trim())
    : element.style.fontStyle === 'normal';

const unwrapAndRename = (root: HTMLElement) => {
  for (const element of Array.from(root.querySelectorAll<HTMLElement>('b[style], i[style]'))) {
    if (isUndone(element)) element.replaceWith(...Array.from(element.childNodes));
  }
  for (const element of Array.from(root.querySelectorAll('b, i'))) element.replaceWith(renamedCopyOf(element));
};

// A span whose style makes it bold or italic is the editor's `strong` or `em`,
// before the style is dropped: Google Docs marks its bold and italic runs only
// that way (`<span style="font-weight:700">`), so dropping the style lost them.
const BOLD = /^(?:bold|bolder|[6-9]\d\d)$/;
const ITALIC = /^(?:italic|oblique)$/;

// The words of a `font:` shorthand, for a style that sets weight or slant there.
const fontShorthandOf = (element: HTMLElement): string[] => {
  const declared = /(?:^|;)\s*font\s*:\s*([^;]+)/i.exec(element.getAttribute('style') ?? '');
  const value = declared?.[1];
  return value ? value.trim().toLowerCase().split(/\s+/) : [];
};

const formatsOf = (element: HTMLElement): { bold: boolean; italic: boolean } => {
  const words = fontShorthandOf(element);
  const weight = element.style.fontWeight.trim().toLowerCase();
  const slant = element.style.fontStyle.trim().toLowerCase();
  return {
    bold: weight ? BOLD.test(weight) : words.some((word) => BOLD.test(word)),
    italic: slant ? ITALIC.test(slant) : words.some((word) => ITALIC.test(word)),
  };
};

// The span stays (bare once its style goes, unwrapped in the value); its
// children move into `strong`, `em`, or `strong` > `em`.
const formatSpan = (span: HTMLElement) => {
  const { bold, italic } = formatsOf(span);
  const doc = span.ownerDocument;
  const strong = bold ? doc.createElement('strong') : null;
  const em = italic ? doc.createElement('em') : null;
  const inner = em ?? strong;
  if (!inner) return;
  inner.append(...Array.from(span.childNodes));
  if (strong && em) strong.append(em);
  span.append(strong ?? inner);
};

const formatStyledSpans = (root: HTMLElement) => {
  Array.from(root.querySelectorAll<HTMLElement>('span[style]')).forEach(formatSpan);
};

// The one way editor html reaches the DOM or the host. The writes (the
// render-path effect, the over-limit restore, a paste) and the value `onChange`
// emits all use it, so they cannot drift to different configs (FUT-6585).
// It drops every inline style but an image's, as an input does
// (RichTextEditor.unwrap.ts): a host value's style kept on the first render
// was removed by the first keystroke, so typing one letter changed the value
// (FUT-6581). The string mode is kept on purpose: with RETURN_DOM, DOMPurify
// removes an element carrying a disallowed `is` attribute, text included,
// where the string mode only empties the attribute. The clean string is then
// parsed into a document of its own, never the live one, so nothing fetches
// or runs while the styles are dropped.
export const sanitize = (html: string): string => {
  const { body } = document.implementation.createHTMLDocument('');
  body.innerHTML = DOMPurify.sanitize(html, SANITIZE_CONFIG);
  unwrapAndRename(body);
  formatStyledSpans(body);
  dropStyles(body);
  return body.innerHTML;
};
