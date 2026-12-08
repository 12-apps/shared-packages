import { blockElementFor, hasContent } from './RichTextEditor.nodes';

// `b` and `i` mean the same as `strong` and `em` to a reader, whichever the
// browser or a paste put there.
const SAME_FORMAT: Record<string, string[]> = {
  strong: ['STRONG', 'B'],
  em: ['EM', 'I'],
  u: ['U'],
  s: ['S'],
};

export const closestFormat = (node: Node, tagName: string, editor: HTMLElement | null): HTMLElement | null => {
  const names = SAME_FORMAT[tagName] ?? [tagName.toUpperCase()];
  let current: Node | null = node.parentNode;
  while (current && current !== editor) {
    if (current.nodeType === globalThis.Node.ELEMENT_NODE && names.includes((current as HTMLElement).tagName)) {
      return current as HTMLElement;
    }
    current = current.parentNode;
  }
  return null;
};

// Unwraps every element inside `root` that already means `tagName`, so a format
// applied around a selection is not nested inside itself.
export const unwrapSameFormat = (root: DocumentFragment | HTMLElement, tagName: string) => {
  const names = SAME_FORMAT[tagName] ?? [tagName.toUpperCase()];
  root.querySelectorAll(names.join(',')).forEach((element) => {
    element.replaceWith(...Array.from(element.childNodes));
  });
};

// The text a range really covers: each text node with the stretch of it inside.
export const coveredText = (range: globalThis.Range): Array<{ node: Text; start: number; end: number }> => {
  const root = range.commonAncestorContainer;
  const covered: Array<{ node: Text; start: number; end: number }> = [];
  const consider = (node: Text) => {
    if (!range.intersectsNode(node)) return;
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.length;
    const text = node.data.slice(start, end).replace(/\u200B/g, '');
    if (text !== '') covered.push({ node, start, end });
  };

  if (root.nodeType === globalThis.Node.TEXT_NODE) {
    consider(root as Text);
    return covered;
  }
  const walker = document.createTreeWalker(root, globalThis.NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) consider(walker.currentNode as Text);
  return covered;
};

// True when every character the selection covers already has the format.
export const isWhollyFormatted = (range: globalThis.Range, tagName: string, editor: HTMLElement | null): boolean => {
  const covered = coveredText(range);
  return covered.length > 0 && covered.every(({ node }) => closestFormat(node, tagName, editor) != null);
};

// Takes the format off the selected text only: the element is split around
// each covered piece, and what lies outside the selection keeps the format.
export const removeFormatFromSelection = (range: globalThis.Range, tagName: string, editor: HTMLElement | null) => {
  const pieces = coveredText(range).map(({ node, start, end }) => {
    if (end < node.length) node.splitText(end);
    return start > 0 ? node.splitText(start) : node;
  });

  pieces.forEach((piece) => {
    const open = closestFormat(piece, tagName, editor);
    if (!open) return;

    const before = document.createRange();
    before.setStart(open, 0);
    before.setEndBefore(piece);
    const head = before.extractContents();

    const after = document.createRange();
    after.setStartAfter(piece);
    after.setEnd(open, open.childNodes.length);
    const tail = after.extractContents();

    const parent = open.parentNode;
    if (!parent) return;
    if (hasContent(head)) {
      const first = open.cloneNode(false);
      first.appendChild(head);
      parent.insertBefore(first, open);
    }
    if (hasContent(tail)) {
      const last = open.cloneNode(false);
      last.appendChild(tail);
      parent.insertBefore(last, open.nextSibling);
    }
    while (open.firstChild) parent.insertBefore(open.firstChild, open);
    parent.removeChild(open);
  });

  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  if (!first || !last) return;
  const kept = document.createRange();
  kept.setStart(first, 0);
  kept.setEnd(last, last.length);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(kept);
};

const INLINE_FORMAT_KEYS: Array<[string, string]> = [
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
  ['strikethrough', 's'],
];

const BLOCK_FORMAT_SELECTORS: Array<[string, string]> = [
  ['orderedList', 'ol'],
  ['unorderedList', 'ul'],
  ['link', 'a'],
  ['quote', 'blockquote'],
  ['codeBlock', 'pre'],
];

const isElementOf = (node: Node, tagName: string): boolean =>
  node.nodeType === globalThis.Node.ELEMENT_NODE && (node as HTMLElement).tagName.toLowerCase() === tagName;

// A caret is in a format when an element of it is around, or the caret sits
// directly in the element; a selection when every character it covers is.
const inlineFormatOn = (range: globalThis.Range, tag: string, editor: HTMLElement): boolean => {
  if (range.collapsed) {
    return closestFormat(range.startContainer, tag, editor) != null || isElementOf(range.startContainer, tag);
  }
  const text = coveredText(range);
  return text.length > 0 && text.every(({ node }) => closestFormat(node, tag, editor) != null);
};

// The toolbar buttons that are "on" where the caret or selection is.
export const activeFormatsAt = (range: globalThis.Range, editor: HTMLElement): Set<string> => {
  const active = new Set<string>();
  if (!editor.contains(range.commonAncestorContainer)) return active;

  INLINE_FORMAT_KEYS.forEach(([key, tag]) => {
    if (inlineFormatOn(range, tag, editor)) active.add(key);
  });
  const element = blockElementFor(range);
  BLOCK_FORMAT_SELECTORS.forEach(([key, selector]) => {
    if (element?.closest(selector)) active.add(key);
  });
  return active;
};
