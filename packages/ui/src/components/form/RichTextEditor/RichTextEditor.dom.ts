// Selection surgery for the editor. Each of these mutates the DOM around a
// Range and then rebuilds the selection, so the caret ends up where the user
// expects rather than at the start of the document.

import { isWhollyFormatted, removeFormatFromSelection, unwrapSameFormat } from './RichTextEditor.selection-formats';
import {
  CARET_PLACEHOLDER,
  blockElementFor,
  hasContent,
  isInlineElement,
  isLonePlaceholder,
  placeCaret,
  placeCaretAfter,
  selectContents,
} from './RichTextEditor.nodes';

const BLOCK_TAGS_TO_HOIST = new Set(['pre', 'blockquote']);

// The inline elements around a node, innermost first.
const inlineChainOf = (node: Node | null, editor: HTMLElement | null): HTMLElement[] => {
  const chain: HTMLElement[] = [];
  let current = node?.nodeType === globalThis.Node.TEXT_NODE ? node.parentNode : node;
  while (current && current !== editor && isInlineElement(current)) {
    chain.push(current);
    current = current.parentNode;
  }
  return chain;
};

// The placeholder of a format switched on with nothing typed yet, when the caret
// is in it or right after it.
const lonePlaceholderAt = (range: globalThis.Range): Text | null => {
  const { startContainer, startOffset } = range;
  if (isLonePlaceholder(startContainer)) return startContainer;
  const before = startContainer.childNodes[startOffset - 1];
  return isLonePlaceholder(before) ? before : null;
};

// Opens `tagName` at a collapsed caret, or closes it when the caret is already
// inside one: the toggle then applies to the characters typed next.
const toggleInlineAtCaret = (range: globalThis.Range, tagName: string) => {
  const editor = (range.commonAncestorContainer as Node).parentElement?.closest('[contenteditable]') ?? null;
  const chain = inlineChainOf(range.startContainer, editor as HTMLElement | null);
  const open = chain.find((element) => element.tagName.toLowerCase() === tagName);
  const placeholder = document.createTextNode(CARET_PLACEHOLDER);

  if (!open) {
    const wrapper = document.createElement(tagName);
    wrapper.appendChild(placeholder);
    // A second format switched on before anything was typed takes the place of
    // the first one's placeholder, so the two nest around ONE placeholder and
    // neither is left holding an empty one that would be dropped as unused.
    const pending = lonePlaceholderAt(range);
    if (pending) pending.replaceWith(wrapper);
    else range.insertNode(wrapper);
    placeCaret(placeholder, 1);
    return;
  }

  // Split `open` at the caret: what follows moves to a copy after it, and the
  // caret goes between the two, still inside any other format that was running.
  const rest = document.createRange();
  rest.setStart(range.startContainer, range.startOffset);
  rest.setEndAfter(open);
  const tail = rest.extractContents();

  const stillRunning = chain.slice(0, chain.indexOf(open));
  let carrier: Node = placeholder;
  stillRunning.forEach((element) => {
    const copy = element.cloneNode(false);
    copy.appendChild(carrier);
    carrier = copy;
  });

  open.after(carrier);
  if (hasContent(tail)) carrier.parentNode?.insertBefore(tail, carrier.nextSibling);
  if (!hasContent(open)) open.remove();
  placeCaret(placeholder, 1);
};

// A block cannot live inside a paragraph or a heading: the sanitiser re-parses
// `<p><ul>` into something else and the render effect then rewrites the editor,
// sending the caret to the start. Split the paragraph around the block instead:
// what preceded it stays in the first element, what followed goes in a copy
// after the block, and a half with nothing in it is dropped.
const PARAGRAPH_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

const hoistOutOfParagraph = (block: HTMLElement) => {
  const paragraph = block.parentElement;
  if (!paragraph || !PARAGRAPH_TAGS.has(paragraph.tagName)) return;

  const rest = document.createRange();
  rest.setStartAfter(block);
  rest.setEnd(paragraph, paragraph.childNodes.length);
  const tail = rest.extractContents();

  paragraph.after(block);
  if (hasContent(tail)) {
    const following = paragraph.cloneNode(false);
    following.appendChild(tail);
    block.after(following);
  }
  if (!hasContent(paragraph)) paragraph.remove();
};

// Puts a block where it belongs when the caret sits inside inline formatting:
// the outermost inline element is split around it, never wrapped by it, and a
// block that landed inside a paragraph is lifted out of it.
// Returns the formatting that was running, outermost first, so the caller can
// carry it into the block.
const insertBlock = (range: globalThis.Range, block: HTMLElement, editor: HTMLElement | null) => {
  const chain = inlineChainOf(range.commonAncestorContainer, editor);
  const outer = chain[chain.length - 1];

  range.deleteContents();
  if (!outer) {
    range.insertNode(block);
    hoistOutOfParagraph(block);
    return chain.slice().reverse();
  }

  const rest = document.createRange();
  rest.setStart(range.endContainer, range.endOffset);
  rest.setEndAfter(outer);
  const tail = rest.extractContents();

  outer.after(block);
  if (hasContent(tail)) block.after(tail);
  if (!hasContent(outer)) outer.remove();
  hoistOutOfParagraph(block);
  return chain.slice().reverse();
};

// Moves the ends of a range onto the first and last text it covers: Select all
// can report the editor's own children as the ends, which would take the
// paragraph itself into the selection.
const tightenToText = (range: globalThis.Range) => {
  const root = range.commonAncestorContainer;
  if (root.nodeType === globalThis.Node.TEXT_NODE) return;
  const walker = document.createTreeWalker(root, globalThis.NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) {
    if (range.intersectsNode(walker.currentNode)) texts.push(walker.currentNode as Text);
  }
  const first = texts[0];
  const last = texts[texts.length - 1];
  if (!first || !last) return;
  if (first !== range.startContainer) range.setStart(first, 0);
  if (last !== range.endContainer) range.setEnd(last, last.length);
};

const BLOCK_CONTENT = 'p, div, ul, ol, li, blockquote, pre, h1, h2, h3, h4, h5, h6';

// The selected nodes go inside the new format, keeping the formats they already
// had (bold on `a<em>b</em>c` keeps the italic); the same format inside is
// unwrapped rather than nested. A selection across blocks still gets its text.
const wrapInline = (range: globalThis.Range, wrapper: HTMLElement, selectedText: string) => {
  tightenToText(range);
  if (range.cloneContents().querySelector(BLOCK_CONTENT)) {
    wrapper.appendChild(document.createTextNode(selectedText));
    range.deleteContents();
  } else {
    const fragment = range.extractContents();
    unwrapSameFormat(fragment, wrapper.tagName.toLowerCase());
    wrapper.appendChild(fragment);
  }
  range.insertNode(wrapper);
  // Extracting part of an element leaves an empty copy of it beside the cut.
  [wrapper.previousSibling, wrapper.nextSibling].forEach((side) => {
    if (isInlineElement(side) && !hasContent(side)) side.remove();
  });
};

export const wrapSelection = (range: globalThis.Range, tagName: string, editor: HTMLElement | null = null) => {
  const selectedText = range.toString();
  if (!selectedText) {
    if (!BLOCK_TAGS_TO_HOIST.has(tagName)) toggleInlineAtCaret(range, tagName);
    return;
  }

  // A format already on all of the selection is switched off, as the browser's
  // own toggle does; on a mixed selection it is applied to all of it.
  if (!BLOCK_TAGS_TO_HOIST.has(tagName) && isWhollyFormatted(range, tagName, editor)) {
    removeFormatFromSelection(range, tagName, editor);
    return;
  }

  const wrapper = document.createElement(tagName);

  if (BLOCK_TAGS_TO_HOIST.has(tagName)) {
    wrapper.appendChild(document.createTextNode(selectedText));
    insertBlock(range, wrapper, editor);
    placeCaretAfter(wrapper);
    return;
  }

  wrapInline(range, wrapper, selectedText);
  // The text stays selected, as the browser's own toggle leaves it: pressing the
  // same format again switches it back off.
  selectContents(wrapper);
};

export const wrapSelectionWithLink = (range: globalThis.Range, url: string) => {
  const selectedText = range.toString();

  const link = document.createElement('a');
  link.href = url.startsWith('http') ? url : `https://${url}`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.appendChild(document.createTextNode(selectedText || url));

  range.deleteContents();
  range.insertNode(link);

  if (selectedText) {
    placeCaretAfter(link);
    return;
  }

  // Typing resumes after the link, not inside it.
  const placeholder = document.createTextNode(CARET_PLACEHOLDER);
  link.after(placeholder);
  placeCaret(placeholder, 1);
};

export const insertImage = (range: globalThis.Range, src: string) => {
  const img = document.createElement('img');
  img.src = src;
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  
  range.deleteContents();
  range.insertNode(img);
  
  // Move cursor after inserted element
  const newRange = document.createRange();
  newRange.setStartAfter(img);
  newRange.collapse(true);
  
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(newRange);
};

// Takes the item out of its list as a paragraph of its own, in place: the items
// before it stay in the list, the ones after it go in a copy of the list after
// the paragraph, and the item's own nodes (with their formats) move across, so
// the caret stays where it was in them.
// The caret, when it sits inside `element`, as the node and offset to put back.
const caretInside = (element: Element): { node: Node; at: number } | null => {
  const selection = window.getSelection();
  const caret = selection?.rangeCount ? selection.getRangeAt(0) : null;
  return caret && element.contains(caret.startContainer) ? { node: caret.startContainer, at: caret.startOffset } : null;
};

// Splits `list` after `item` (the rest go in a copy after it) and takes the item out.
const splitListAt = (list: HTMLElement, item: Element): HTMLElement => {
  const following = list.cloneNode(false) as HTMLElement;
  while (item.nextSibling) following.appendChild(item.nextSibling);
  item.remove();
  return following;
};

const removeFromList = (block: globalThis.Element) => {
  const listItem = block.closest('li');
  const list = listItem?.parentElement;
  if (!listItem || !list) return;

  const caret = caretInside(listItem);
  const paragraph = document.createElement('p');
  paragraph.append(...Array.from(listItem.childNodes));
  const following = splitListAt(list, listItem);

  list.after(paragraph);
  if (following.hasChildNodes()) paragraph.after(following);
  if (!list.hasChildNodes()) list.remove();

  if (caret) placeCaret(caret.node === listItem ? paragraph : caret.node, caret.at);
};

const wrapInList = (
  range: globalThis.Range,
  listType: 'ol' | 'ul',
  editor: HTMLElement | null,
) => {
  const selectedText = range.toString();
  const list = document.createElement(listType);
  const listItem = document.createElement('li');
  const text = document.createTextNode(selectedText || CARET_PLACEHOLDER);

  // The formatting the caret was in carries into the item.
  const running = insertBlock(range, list, editor);
  let carrier: Node = text;
  running
    .slice()
    .reverse()
    .forEach((element) => {
      const copy = element.cloneNode(false);
      copy.appendChild(carrier);
      carrier = copy;
    });
  listItem.appendChild(carrier);
  list.appendChild(listItem);

  // Move cursor inside list item
  placeCaret(text, text.length);
};

export const toggleList = (
  range: globalThis.Range,
  listType: 'ol' | 'ul',
  editor: HTMLElement | null,
) => {
  if (!editor) return;

  const block = blockElementFor(range);
  if (!block) return;

  if (block.closest(listType)) {
    removeFromList(block);
    return;
  }

  wrapInList(range, listType, editor);
};
