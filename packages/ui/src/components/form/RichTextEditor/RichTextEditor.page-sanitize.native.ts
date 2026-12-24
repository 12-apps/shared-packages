/**
 * The editing page's own sanitiser, as page script source. It is the web
 * `sanitize()` (RichTextEditor.sanitize.ts) rewritten without DOMPurify: the
 * same allow-list, the same DOMPurify defaults that list leans on (content
 * dropped with a script, style, svg…; `aria-*` kept; `href`/`src` held to
 * DOMPurify's URI pattern, `data:` only on an image), then the same renames
 * (`b`/`i` to `strong`/`em`, a bold or italic span to `strong`/`em`) and the
 * same dropped styles. `rich-text-editor-page-parity.test.ts` runs both over
 * one fixture list, so a change to either side that the other lacks fails.
 *
 * Defines, in the page's scope: `sanitize(html)`, `valueOfElement(root)`,
 * `valueOfContent(html)`, `textLengthOf(root)`, `freshBody()` and `ZWSP`.
 * A plain string (no template literal, no backtick inside): Hermes keeps no
 * function source, so the page cannot be built from a function's `toString`.
 */
export const SANITIZE_SCRIPT = String.raw`
var ZWSP = '\u200B';
var ALLOWED_TAGS = set('p br strong em u s a img ul ol li blockquote pre code h1 h2 h3 h4 h5 h6 span div b i');
var ALLOWED_ATTR = set('href src alt target rel style class');
var URI_SAFE_ATTR = set('alt class style');
var DATA_URI_TAGS = set('img');
var FORBID_CONTENTS = set('annotation-xml audio colgroup desc foreignobject head iframe math mi mn mo ms mtext noembed noframes noscript plaintext script selectedcontent style svg template thead title video xmp');
var LITERAL_TEXT = set('style script xmp iframe noembed noframes plaintext noscript');
var ESCAPABLE_TEXT = set('textarea title');
var VOID_TAGS = set('area base basefont bgsound br col embed frame hr img input keygen link meta param source track wbr');
var IS_ALLOWED_URI = /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;
var ATTR_WHITESPACE = /[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g;
var ARIA_ATTR = /^aria-[\-\w]+$/;
var MARKUP = /<[\/\w!]/;
var ATTR_BREAKOUT = /((--!?|])>)|<\/(style|script|title|xmp|textarea|noscript|iframe|noembed|noframes)/i;
var HTML_NS = 'http://www.w3.org/1999/xhtml';

function set(words) {
  var out = {};
  words.split(' ').forEach(function (word) { out[word] = true; });
  return out;
}

function freshBody() {
  return document.implementation.createHTMLDocument('').body;
}

// A form whose named controls shadow its own DOM properties: DOMPurify drops
// it whole, content and all. The walk reads nodes through the native getters
// saved here, so a control named nodeName, nextSibling or firstChild cannot
// steer it.
function nativeGetter(owner, name) {
  return Object.getOwnPropertyDescriptor(owner.prototype, name).get;
}
var realAttributes = nativeGetter(Element, 'attributes');
var realChildNodes = nativeGetter(Node, 'childNodes');
var realNodeName = nativeGetter(Node, 'nodeName');
var realNodeType = nativeGetter(Node, 'nodeType');
var realFirstChild = nativeGetter(Node, 'firstChild');
var realNextSibling = nativeGetter(Node, 'nextSibling');
function isClobbered(element) {
  if (!(element instanceof HTMLFormElement)) return false;
  return typeof element.nodeName !== 'string' || typeof element.textContent !== 'string' ||
    typeof element.removeChild !== 'function' || element.attributes !== realAttributes.call(element) ||
    typeof element.removeAttribute !== 'function' || typeof element.setAttribute !== 'function' ||
    typeof element.namespaceURI !== 'string' || typeof element.insertBefore !== 'function' ||
    typeof element.hasChildNodes !== 'function' || element.childNodes !== realChildNodes.call(element) ||
    typeof element.removeAttributeNode !== 'function' || typeof element.getAttributeNode !== 'function' ||
    typeof element.nodeType !== 'number';
}

function isMalformed(element, tag) {
  var isVoid = VOID_TAGS[tag];
  var literal = LITERAL_TEXT[tag];
  if (!isVoid && !literal && !ESCAPABLE_TEXT[tag]) return false;
  if (element.namespaceURI !== HTML_NS) return false;
  if (isVoid) return element.hasChildNodes();
  if (element.firstElementChild) return true;
  return Boolean(literal) && MARKUP.test(element.textContent);
}

function isUnsafe(element, tag) {
  if (element.hasChildNodes() && !element.firstElementChild && MARKUP.test(element.textContent) && MARKUP.test(element.innerHTML)) return true;
  return isMalformed(element, tag);
}

function isValidAttribute(tag, name, value) {
  if (name === 'patchsrc' || name === 'for') return false;
  if (ARIA_ATTR.test(name)) return true;
  if (!ALLOWED_ATTR[name]) return false;
  if (URI_SAFE_ATTR[name]) return true;
  if (IS_ALLOWED_URI.test(value.replace(ATTR_WHITESPACE, ''))) return true;
  if ((name === 'src' || name === 'href') && value.indexOf('data:') === 0 && DATA_URI_TAGS[tag]) return true;
  return !value;
}

function cleanAttributes(element, tag) {
  for (var index = element.attributes.length - 1; index >= 0; index -= 1) {
    var attribute = element.attributes[index];
    if (!attribute) continue;
    var name = attribute.name;
    var lowered = name.toLowerCase();
    var value = attribute.value.trim();
    var unsafe = ATTR_BREAKOUT.test(value) || (lowered === 'attributename' && value.indexOf('href') !== -1);
    if (unsafe || !isValidAttribute(tag, lowered, value)) element.removeAttribute(name);
    else if (value !== attribute.value) element.setAttribute(name, value);
  }
}

// Keeps an allowed element (its attributes cleaned), lifts a refused one's
// content into its place (dropped with it for a script, style, svg…), and
// drops comments: DOMPurify's walk, in document order.
function cleanChildren(parent) {
  var child = realFirstChild.call(parent);
  while (child) {
    var next = realNextSibling.call(child);
    var type = realNodeType.call(child);
    if (type === 1 && isClobbered(child)) {
      parent.removeChild(child);
    } else if (type === 1) {
      next = cleanElement(parent, child, next);
    } else if (type !== 3) {
      parent.removeChild(child);
    }
    child = next;
  }
}

// One element of the walk; answers the node the walk goes on from.
function cleanElement(parent, child, next) {
  var tag = realNodeName.call(child).toLowerCase();
  if (isUnsafe(child, tag)) {
    parent.removeChild(child);
  } else if (!ALLOWED_TAGS[tag] || child.namespaceURI !== HTML_NS) {
    var first = FORBID_CONTENTS[tag] ? null : realFirstChild.call(child);
    while (first && realFirstChild.call(child)) parent.insertBefore(realFirstChild.call(child), child);
    parent.removeChild(child);
    if (first) return first;
  } else {
    cleanAttributes(child, tag);
    cleanChildren(child);
  }
  return next;
}

function purify(html) {
  var doc = new DOMParser().parseFromString(html, 'text/html');
  var leading = /^[\r\n\t ]+/.exec(html);
  if (html && leading) doc.body.insertBefore(doc.createTextNode(leading[0]), doc.body.firstChild);
  cleanChildren(doc.body);
  return doc.body.innerHTML;
}

// RichTextEditor.sanitize.ts from here on, line for line.
function numericWeightOf(weight) {
  var number = weight === '' ? NaN : Number(weight);
  return number >= 1 && number <= 1000 ? number : null;
}
function isBoldWeight(weight) {
  return weight === 'bold' || weight === 'bolder' || (numericWeightOf(weight) || 0) >= 600;
}
function isNotBoldWeight(weight) {
  var number = numericWeightOf(weight);
  return weight === 'normal' || weight === 'lighter' || (number === null ? 600 : number) < 600;
}
function isItalicStyle(style) {
  return /^(?:italic|oblique)\b/.test(style);
}
function isUndone(element) {
  return element.tagName === 'B'
    ? isNotBoldWeight(element.style.fontWeight.trim().toLowerCase())
    : element.style.fontStyle === 'normal';
}
function renamedCopyOf(element) {
  var renamed = element.ownerDocument.createElement(element.tagName === 'B' ? 'strong' : 'em');
  Array.prototype.slice.call(element.attributes).forEach(function (attribute) { renamed.setAttribute(attribute.name, attribute.value); });
  Array.prototype.slice.call(element.childNodes).forEach(function (node) { renamed.appendChild(node); });
  return renamed;
}
function unwrapInPlace(element) {
  while (element.firstChild) element.parentNode.insertBefore(element.firstChild, element);
  element.parentNode.removeChild(element);
}
function unwrapAndRename(root) {
  Array.prototype.slice.call(root.querySelectorAll('b[style], i[style]')).forEach(function (element) {
    if (isUndone(element)) unwrapInPlace(element);
  });
  Array.prototype.slice.call(root.querySelectorAll('b, i')).forEach(function (element) {
    element.parentNode.replaceChild(renamedCopyOf(element), element);
  });
}
function declaredIn(element, property) {
  var declared = new RegExp('(?:^|;)\\s*' + property + '\\s*:\\s*([^;]+)', 'i').exec(element.getAttribute('style') || '');
  return declared && declared[1] ? declared[1].trim().toLowerCase() : '';
}
function fontShorthandOf(element) {
  var value = declaredIn(element, 'font');
  return value ? value.split(/\s+/) : [];
}
function formatsOf(element) {
  var words = fontShorthandOf(element);
  var weight = element.style.fontWeight.trim().toLowerCase();
  var slant = element.style.fontStyle.trim().toLowerCase() || declaredIn(element, 'font-style');
  return {
    bold: weight ? isBoldWeight(weight) : words.some(isBoldWeight),
    italic: slant ? isItalicStyle(slant) : words.some(isItalicStyle)
  };
}
function formatSpan(span) {
  var formats = formatsOf(span);
  var outer = span.parentElement;
  var bold = formats.bold && !(outer && outer.closest('strong, b'));
  var italic = formats.italic && !(outer && outer.closest('em, i'));
  var doc = span.ownerDocument;
  var strong = bold ? doc.createElement('strong') : null;
  var em = italic ? doc.createElement('em') : null;
  var inner = em || strong;
  if (!inner) return;
  while (span.firstChild) inner.appendChild(span.firstChild);
  if (strong && em) strong.appendChild(em);
  span.appendChild(strong || inner);
}
function dropStyles(root) {
  Array.prototype.slice.call(root.querySelectorAll('[style]:not(img)')).forEach(function (element) {
    element.removeAttribute('style');
  });
}

function sanitize(html) {
  var body = freshBody();
  body.innerHTML = purify(html);
  unwrapAndRename(body);
  Array.prototype.slice.call(body.querySelectorAll('span[style]')).forEach(formatSpan);
  dropStyles(body);
  return body.innerHTML;
}

// RichTextEditor.value.ts and .placeholders.ts: the value the host receives.
function stripCaretPlaceholders(html) {
  if (html.indexOf(ZWSP) === -1) return html;
  var clean = html.replace(/\u200B/g, '');
  var previous = '';
  while (previous !== clean) {
    previous = clean;
    clean = clean.replace(/<(strong|em|u|s)>(?:<br>)?<\/\1>/g, '');
  }
  return clean;
}
function textLengthOf(root) {
  return (root.textContent || '').replace(/\u200B/g, '').length;
}
function isBlank(root) {
  return root.querySelector('img') === null && (root.textContent || '').replace(/\u200B/g, '').trim() === '';
}
function cleanedCopyOf(root) {
  var copy = root.cloneNode(true);
  dropStyles(copy);
  Array.prototype.slice.call(copy.querySelectorAll('span')).forEach(function (span) {
    if (span.attributes.length === 0) unwrapInPlace(span);
  });
  return copy;
}
function valueOfElement(root) {
  var cleaned = cleanedCopyOf(root);
  return isBlank(cleaned) ? '' : stripCaretPlaceholders(sanitize(cleaned.innerHTML));
}
function valueOfContent(html) {
  var body = freshBody();
  body.innerHTML = sanitize(html);
  return valueOfElement(body);
}
`;
