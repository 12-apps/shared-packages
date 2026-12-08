// What the editor's DOM helpers share: the caret placeholder, what counts as an
// inline wrapper, and moving the caret.

// A zero-width space gives an empty inline wrapper (or list item) a text node to
// hold the caret, so what is typed next lands inside it. It never leaves the
// editor: `stripCaretPlaceholders` removes it from the html the host receives.
export const CARET_PLACEHOLDER = '\u200B';

export const INLINE_TAGS = new Set(['STRONG', 'EM', 'B', 'I', 'U', 'S', 'A', 'SPAN', 'CODE']);

export const isInlineElement = (node: Node | null): node is HTMLElement =>
  node?.nodeType === globalThis.Node.ELEMENT_NODE && INLINE_TAGS.has((node as HTMLElement).tagName);

export const hasContent = (node: Node): boolean =>
  (node.textContent ?? '').replace(/\u200B/g, '') !== '' ||
  (node as Element | DocumentFragment).querySelector?.('img') != null;

export const placeCaret = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);

  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

// A text node that holds nothing but the placeholder: a format switched on with
// nothing typed in it yet.
export const isLonePlaceholder = (node: Node | null | undefined): node is Text =>
  node?.nodeType === globalThis.Node.TEXT_NODE && (node as Text).data === CARET_PLACEHOLDER;

// Selects from the start of `first` to the end of `last`: the text a format was
// applied to, in one block or across several.
export const selectAcross = (first: Node, last: Node) => {
  const range = document.createRange();
  range.setStart(first, 0);
  range.setEnd(last, last.nodeType === globalThis.Node.TEXT_NODE ? (last as Text).length : last.childNodes.length);

  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

export const placeCaretAfter = (node: Node) => {
  const range = document.createRange();
  range.setStartAfter(node);
  range.collapse(true);

  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

// Resolves to the nearest element, since a collapsed selection reports its text
// node as the common ancestor.
export const blockElementFor = (range: globalThis.Range): globalThis.Element | null => {
  const node = range.commonAncestorContainer;

  return node.nodeType === globalThis.Node.TEXT_NODE
    ? node.parentElement
    : (node as globalThis.Element);
};
