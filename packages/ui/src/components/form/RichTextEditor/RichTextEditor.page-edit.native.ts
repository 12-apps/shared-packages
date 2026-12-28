/**
 * The editing page's commands, as page script source: the ten toolbar formats
 * the web editor applies (RichTextEditor.format.ts and .dom.ts), done on the
 * page's own `#editor`. Needs the names `SANITIZE_SCRIPT` defines.
 *
 * Defines, in the page's scope: `editor`, `currentRange()`, `selectRange()`,
 * `toggleInline(tag)`, `toggleList(tag)`, `toggleBlock(tag)`, `insertLink(url)`,
 * `insertImage(url)`, `insertFragment(fragment)` and `activeFormats()`.
 * A plain string with no backtick inside (see RichTextEditor.page-sanitize).
 */
export const EDIT_SCRIPT = String.raw`
var editor = document.getElementById('editor');
var savedRange = null;
var INLINE_FORMAT = { STRONG: 'bold', B: 'bold', EM: 'italic', I: 'italic', U: 'underline', S: 'strikethrough' };
var BLOCK_FORMAT = { OL: 'orderedList', UL: 'unorderedList', A: 'link', PRE: 'codeBlock', BLOCKQUOTE: 'quote' };
var INLINE_TAGS = { strong: 'STRONG,B', em: 'EM,I', u: 'U', s: 'S' };
var BLOCK_TAGS = /^(P|DIV|H[1-6]|UL|OL|PRE|BLOCKQUOTE)$/;

function inEditor(node) {
  return node === editor || editor.contains(node);
}

function caretAtEnd() {
  var range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  return range;
}

function currentRange() {
  var selection = window.getSelection();
  if (selection && selection.rangeCount > 0 && inEditor(selection.getRangeAt(0).startContainer)) return selection.getRangeAt(0);
  return savedRange && inEditor(savedRange.startContainer) ? savedRange : caretAtEnd();
}

function selectRange(range) {
  var selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
}

function caretAfter(node) {
  var range = document.createRange();
  if (node.nodeType === 3) range.setStart(node, node.data.length);
  else range.setStartAfter(node);
  range.collapse(true);
  selectRange(range);
}

function closestTag(node, names) {
  var list = names.split(',');
  for (var at = node; at && at !== editor; at = at.parentNode) {
    if (at.nodeType === 1 && list.indexOf(at.tagName) !== -1) return at;
  }
  return null;
}

function unwrap(element) {
  while (element.firstChild) element.parentNode.insertBefore(element.firstChild, element);
  element.parentNode.removeChild(element);
}

function isEmptyShell(element) {
  return element.textContent === '' && !element.querySelector('img, br');
}

// The text nodes a range covers, its boundary nodes split so each is whole.
function coveredTexts(range) {
  if (range.endContainer.nodeType === 3 && range.endOffset < range.endContainer.data.length) {
    range.endContainer.splitText(range.endOffset);
  }
  if (range.startContainer.nodeType === 3 && range.startOffset > 0) {
    var tail = range.startContainer.splitText(range.startOffset);
    var end = range.endContainer === range.startContainer ? tail : range.endContainer;
    var endOffset = range.endContainer === range.startContainer ? tail.data.length : range.endOffset;
    range.setStart(tail, 0);
    range.setEnd(end, endOffset);
  }
  var root = range.commonAncestorContainer;
  if (root.nodeType === 3) return root.data ? [root] : [];
  var texts = [];
  var walker = document.createTreeWalker(root, 4);
  for (var text = walker.nextNode(); text; text = walker.nextNode()) {
    if (text.data && range.intersectsNode(text)) texts.push(text);
  }
  return texts;
}

// Moves a node out of one ancestor: what sat before and after it stays in
// copies of that ancestor, so only the node loses the ancestor's format.
function liftOut(node, ancestor) {
  var before = document.createRange();
  before.setStart(ancestor, 0);
  before.setEndBefore(node);
  var after = document.createRange();
  after.setStartAfter(node);
  after.setEnd(ancestor, ancestor.childNodes.length);
  var head = ancestor.cloneNode(false);
  head.appendChild(before.extractContents());
  var tail = ancestor.cloneNode(false);
  tail.appendChild(after.extractContents());
  ancestor.parentNode.insertBefore(head, ancestor);
  ancestor.parentNode.insertBefore(tail, ancestor.nextSibling);
  unwrap(ancestor);
  if (isEmptyShell(head)) head.parentNode.removeChild(head);
  if (isEmptyShell(tail)) tail.parentNode.removeChild(tail);
}

function mergeAdjacent(tag) {
  Array.prototype.slice.call(editor.querySelectorAll(tag)).forEach(function (element) {
    var next = element.nextSibling;
    if (!element.parentNode || !next || next.nodeType !== 1 || next.tagName !== element.tagName || next.attributes.length) return;
    while (next.firstChild) element.appendChild(next.firstChild);
    next.parentNode.removeChild(next);
  });
}

function toggleInlineAtCaret(range, tag) {
  var outer = closestTag(range.startContainer, INLINE_TAGS[tag]);
  var placeholder = document.createTextNode(ZWSP);
  if (outer) {
    var rest = document.createRange();
    rest.setStart(range.startContainer, range.startOffset);
    rest.setEnd(outer, outer.childNodes.length);
    var tail = outer.cloneNode(false);
    tail.appendChild(rest.extractContents());
    outer.parentNode.insertBefore(tail, outer.nextSibling);
    outer.parentNode.insertBefore(placeholder, tail);
    if (isEmptyShell(tail)) tail.parentNode.removeChild(tail);
  } else {
    var wrapper = document.createElement(tag);
    wrapper.appendChild(placeholder);
    range.insertNode(wrapper);
  }
  caretAfter(placeholder);
}

function toggleInline(tag) {
  var range = currentRange();
  if (range.collapsed) return toggleInlineAtCaret(range, tag);
  var texts = coveredTexts(range);
  if (!texts.length) return;
  var names = INLINE_TAGS[tag];
  var allOn = texts.every(function (text) { return closestTag(text, names); });
  texts.forEach(function (text) {
    var outer = closestTag(text, names);
    if (allOn) {
      for (; outer; outer = closestTag(text, names)) liftOut(text, outer);
    } else if (!outer) {
      var wrapper = document.createElement(tag);
      text.parentNode.insertBefore(wrapper, text);
      wrapper.appendChild(text);
    }
  });
  mergeAdjacent(tag);
  var selected = document.createRange();
  selected.setStart(texts[0], 0);
  selected.setEnd(texts[texts.length - 1], texts[texts.length - 1].data.length);
  selectRange(selected);
}

function topBlockOf(node) {
  var at = node === editor ? null : node;
  while (at && at.parentNode !== editor) at = at.parentNode;
  return at;
}

function nodeAt(container, offset, side) {
  if (container.nodeType !== 1) return container;
  var children = container.childNodes;
  return (side === 'end' ? children[offset - 1] || children[offset] : children[offset] || children[offset - 1]) || container;
}

// The caret at the end of an element's last text block (a list's last item).
function caretInside(element) {
  var at = element;
  while (at.lastChild && at.lastChild.nodeType === 1 && !/^(BR|IMG)$/.test(at.lastChild.tagName)) at = at.lastChild;
  var range = document.createRange();
  range.selectNodeContents(at);
  range.collapse(false);
  selectRange(range);
}

// The top-level blocks a range touches; loose inline content first goes into a paragraph.
function coveredBlocks(range) {
  var first = topBlockOf(nodeAt(range.startContainer, range.startOffset, 'start'));
  var last = topBlockOf(nodeAt(range.endContainer, range.endOffset, range.collapsed ? 'start' : 'end')) || first;
  if (!first) {
    first = document.createElement('p');
    editor.appendChild(first);
    last = first;
  }
  var blocks = [];
  for (var at = first; at; at = at.nextSibling) {
    blocks.push(at);
    if (at === last) break;
  }
  return blocks.map(function (block) {
    if (block.nodeType === 1 && BLOCK_TAGS.test(block.tagName)) return block;
    var paragraph = document.createElement('p');
    editor.insertBefore(paragraph, block);
    paragraph.appendChild(block);
    return paragraph;
  });
}

function renamed(element, tag) {
  var copy = document.createElement(tag);
  while (element.firstChild) copy.appendChild(element.firstChild);
  element.parentNode.replaceChild(copy, element);
  return copy;
}

function itemsOf(block) {
  if (block.tagName === 'UL' || block.tagName === 'OL') return Array.prototype.slice.call(block.children);
  var item = document.createElement('li');
  while (block.firstChild) item.appendChild(block.firstChild);
  return [item];
}

function unlist(list) {
  var last = null;
  Array.prototype.slice.call(list.children).forEach(function (item) {
    list.parentNode.insertBefore(item, list);
    last = renamed(item, 'p');
  });
  list.parentNode.removeChild(list);
  return last;
}

function toggleList(tag) {
  var blocks = coveredBlocks(currentRange());
  var upper = tag.toUpperCase();
  var last = null;
  if (blocks.every(function (block) { return block.tagName === upper; })) {
    blocks.forEach(function (list) { last = unlist(list) || last; });
  } else if (blocks.every(function (block) { return block.tagName === 'UL' || block.tagName === 'OL'; })) {
    blocks.forEach(function (list) { last = renamed(list, tag); });
  } else {
    last = document.createElement(tag);
    editor.insertBefore(last, blocks[0]);
    blocks.forEach(function (block) {
      itemsOf(block).forEach(function (item) { last.appendChild(item); });
      block.parentNode.removeChild(block);
    });
  }
  if (last) caretInside(last);
}

function unwrapBlock(block) {
  if (block.tagName === 'PRE') {
    Array.prototype.slice.call(block.querySelectorAll('code')).forEach(unwrap);
    renamed(block, 'p');
    return;
  }
  Array.prototype.slice.call(block.childNodes).forEach(function (child) {
    var part = child;
    if (child.nodeType !== 1 || !BLOCK_TAGS.test(child.tagName)) {
      part = document.createElement('p');
      part.appendChild(child);
    }
    block.parentNode.insertBefore(part, block);
  });
  block.parentNode.removeChild(block);
}

function toggleBlock(tag) {
  var blocks = coveredBlocks(currentRange());
  var upper = tag.toUpperCase();
  if (blocks.every(function (block) { return block.tagName === upper; })) {
    var after = blocks[blocks.length - 1].nextSibling;
    blocks.forEach(unwrapBlock);
    var landed = after ? after.previousSibling : editor.lastChild;
    if (landed) caretInside(landed);
  } else {
    var wrapper = document.createElement(tag);
    editor.insertBefore(wrapper, blocks[0]);
    blocks.forEach(function (block, index) {
      if (tag !== 'pre') return wrapper.appendChild(block);
      if (index > 0) wrapper.appendChild(document.createElement('br'));
      while (block.firstChild) wrapper.appendChild(block.firstChild);
      block.parentNode.removeChild(block);
    });
    caretInside(wrapper);
  }
}

function hrefOf(url) {
  return url.indexOf('http') === 0 ? url : 'https://' + url;
}

// The web's wrapSelectionWithLink, step for step: the link holds the selected
// text only (formatting inside it is dropped), a link already there is left
// alone, and with nothing selected the address is the text.
function insertLink(url) {
  var range = currentRange();
  var text = range.toString();
  var link = document.createElement('a');
  link.setAttribute('href', hrefOf(url));
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
  link.appendChild(document.createTextNode(text || url));
  range.deleteContents();
  range.insertNode(link);
  if (text) return caretAfter(link);
  var after = document.createTextNode(ZWSP);
  link.parentNode.insertBefore(after, link.nextSibling);
  caretAfter(after);
}

function insertImage(url) {
  var image = document.createElement('img');
  image.setAttribute('src', url);
  image.style.maxWidth = '100%';
  image.style.height = 'auto';
  var range = currentRange();
  range.deleteContents();
  range.insertNode(image);
  caretAfter(image);
}

function insertFragment(fragment) {
  var range = currentRange();
  var last = fragment.lastChild;
  range.deleteContents();
  range.insertNode(fragment);
  if (last) caretAfter(last);
}

function formatsAbove(node, into) {
  for (var at = node; at && at !== editor; at = at.parentNode) {
    if (at.nodeType !== 1) continue;
    var name = INLINE_FORMAT[at.tagName] || BLOCK_FORMAT[at.tagName];
    if (name && into.indexOf(name) === -1) into.push(name);
  }
  return into;
}

// The formats the toolbar shows on: at the caret, its ancestors'; over a
// selection, an inline format only when every selected text has it.
function activeFormats(range) {
  var blockFormats = formatsAbove(range.startContainer, []).filter(function (name) { return Object.keys(BLOCK_FORMAT).some(function (key) { return BLOCK_FORMAT[key] === name; }); });
  if (range.collapsed) return formatsAbove(range.startContainer, []);
  var texts = [];
  var root = range.commonAncestorContainer;
  var walker = document.createTreeWalker(root.nodeType === 3 ? root.parentNode : root, 4);
  for (var text = walker.nextNode(); text; text = walker.nextNode()) {
    if (text.data.replace(/\u200B/g, '') && range.intersectsNode(text)) texts.push(formatsAbove(text, []));
  }
  var inline = texts.length ? texts[0].filter(function (name) {
    return blockFormats.indexOf(name) === -1 && texts.every(function (names) { return names.indexOf(name) !== -1; });
  }) : [];
  return inline.concat(blockFormats);
}
`;
