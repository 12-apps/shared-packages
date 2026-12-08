import { CARET_PLACEHOLDER, isInlineElement, hasContent, placeCaret } from './RichTextEditor.nodes';

// Removes what only the editor needs: the caret placeholders and the inline
// wrappers left empty by them (bold switched on and nothing typed).
export const stripCaretPlaceholders = (html: string): string => {
  if (!html.includes(CARET_PLACEHOLDER)) return html;

  let clean = html.replace(/\u200B/g, '');
  let previous = '';
  while (previous !== clean) {
    previous = clean;
    clean = clean.replace(/<(strong|em|u|s)>(?:<br>)?<\/\1>/g, '');
  }
  return clean;
};

const isLonePlaceholder = (node: Node | null | undefined): boolean =>
  node?.nodeType === globalThis.Node.TEXT_NODE && (node as Text).data === CARET_PLACEHOLDER;

// The text node the caret sits next to when that node holds nothing but the
// placeholder: the browser may report the caret inside it or beside it.
const lonePlaceholderBeside = (anchor: Node, offset: number, afterOnly: boolean): Text | null => {
  const before = anchor.childNodes[offset - 1];
  const beside = afterOnly ? before : (before ?? anchor.childNodes[offset]);
  return isLonePlaceholder(beside) ? (beside as Text) : null;
};

const placeholderAtCaret = (
  selection: Selection | null,
  editor: HTMLElement,
  afterOnly = false,
): Text | null => {
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return null;
  const { anchorNode, anchorOffset } = selection;
  if (!anchorNode || !editor.contains(anchorNode)) return null;
  if (!isLonePlaceholder(anchorNode)) return lonePlaceholderBeside(anchorNode, anchorOffset, afterOnly);

  return afterOnly && anchorOffset === 0 ? null : (anchorNode as Text);
};

// Removes a lone placeholder and the inline wrappers it leaves empty. Returns
// where they were, so the caller can put the caret back there.
const removePlaceholder = (node: Text, editor: HTMLElement): { parent: Node; index: number } | null => {
  let top: Node = node;
  while (
    top.parentElement &&
    top.parentElement !== editor &&
    isInlineElement(top.parentElement) &&
    !hasContent(top.parentElement)
  ) {
    top = top.parentElement;
  }

  const parent = top.parentNode;
  if (!parent) return null;
  const index = Array.prototype.indexOf.call(parent.childNodes, top) as number;
  parent.removeChild(top);
  return { parent, index };
};

// Backspace, Delete and the arrows must act on the characters the person can
// see, not on the invisible one that holds a toggled format. Called before the
// browser acts: the placeholder goes and the caret stays at the same visible
// spot, so the key then does what it does on a plain document.
export const dropPlaceholderAtCaret = (editor: HTMLElement) => {
  const selection = window.getSelection();
  const node = placeholderAtCaret(selection, editor);
  if (!node) return;

  const where = removePlaceholder(node, editor);
  if (where) placeCaret(where.parent, where.index);
};

// Once the caret has left a placeholder, it has done its job. A format that
// was switched on and never used is dropped, and the placeholder in front of
// typed text is stripped, so crossing it takes no extra arrow press. Deleting
// text keeps the caret where it is, since the browser adjusts live ranges.
const placeholderNodesIn = (editor: HTMLElement): Text[] => {
  const walker = document.createTreeWalker(editor, globalThis.NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    if ((walker.currentNode as Text).data.includes(CARET_PLACEHOLDER)) nodes.push(walker.currentNode as Text);
  }
  return nodes;
};

const spendPlaceholder = (node: Text, editor: HTMLElement, stripTyped: boolean) => {
  if (isLonePlaceholder(node)) {
    // An empty list item keeps its placeholder: it is what holds the caret.
    if (node.parentElement?.tagName !== 'LI') removePlaceholder(node, editor);
    return;
  }
  if (!stripTyped) return;
  for (let at = node.data.length - 1; at >= 0; at -= 1) {
    if (node.data[at] === CARET_PLACEHOLDER) node.deleteData(at, 1);
  }
};

// `stripTyped` also takes the placeholder out of text that has been typed after
// it. Only a key that moves or deletes asks for it: rewriting a text node the
// browser is still typing into makes its next Enter in a list item do nothing.
export const dropSpentPlaceholders = (editor: HTMLElement, stripTyped = false) => {
  if (!editor.textContent?.includes(CARET_PLACEHOLDER)) return;

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !editor.contains(selection.anchorNode)) return;

  const holding = placeholderAtCaret(selection, editor, true);
  placeholderNodesIn(editor).forEach((node) => {
    if (node !== holding) spendPlaceholder(node, editor, stripTyped);
  });
};
