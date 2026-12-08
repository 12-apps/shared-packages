// Selection surgery for the editor. Each of these mutates the DOM around a
// Range and then rebuilds the selection, so the caret ends up where the user
// expects rather than at the start of the document.

import { isWhollyFormatted, removeFormatFromSelection } from './RichTextEditor.selection-formats';
import {
  CARET_PLACEHOLDER,
  blockElementFor,
  hasContent,
  isInlineElement,
  placeCaret,
  placeCaretAfter,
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
    range.insertNode(wrapper);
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
  wrapper.appendChild(document.createTextNode(selectedText));

  if (BLOCK_TAGS_TO_HOIST.has(tagName)) {
    insertBlock(range, wrapper, editor);
  } else {
    range.deleteContents();
    range.insertNode(wrapper);
  }

  // Move cursor after inserted element
  placeCaretAfter(wrapper);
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

// Unwraps the item back to plain text, keeping its content.
const removeFromList = (block: globalThis.Element) => {
  const listItem = block.closest('li');
  if (!listItem?.parentElement) return;

  listItem.parentElement.replaceChild(
    document.createTextNode(listItem.textContent || ''),
    listItem,
  );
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
