import {
  CARET_PLACEHOLDER,
  hasContent,
  isInlineElement,
  isLonePlaceholder,
  placeCaret,
} from './RichTextEditor.nodes';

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
// where they were, so the caller can put the caret back there. A wrapper that
// holds `keep` (the placeholder the caret is in) stays: a second format
// switched on inside the first is still waiting for its text.
const removePlaceholder = (
  node: Text,
  editor: HTMLElement,
  keep: Node | null = null,
): { parent: Node; index: number } | null => {
  let top: Node = node;
  while (
    top.parentElement &&
    top.parentElement !== editor &&
    isInlineElement(top.parentElement) &&
    !hasContent(top.parentElement) &&
    !(keep && top.parentElement.contains(keep))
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

// Once the caret has left a placeholder, it has done its job: a format that was
// switched on and never used is dropped. Text typed after a placeholder is never
// rewritten: the browser's undo history recorded that typing at its offsets, so
// a script edit there would make Undo and Redo land a character off.
const placeholderNodesIn = (editor: HTMLElement): Text[] => {
  const walker = document.createTreeWalker(editor, globalThis.NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    if (isLonePlaceholder(walker.currentNode)) nodes.push(walker.currentNode);
  }
  return nodes;
};

export const dropSpentPlaceholders = (editor: HTMLElement) => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !editor.contains(selection.anchorNode)) return;
  if (!editor.textContent?.includes(CARET_PLACEHOLDER)) return;

  const holding = placeholderAtCaret(selection, editor, true);
  placeholderNodesIn(editor).forEach((node) => {
    // An empty list item keeps its placeholder: it is what holds the caret.
    if (node === holding || node.parentElement?.tagName === 'LI') return;
    removePlaceholder(node, editor, holding);
  });
};

// The arrows, Backspace and Delete act on the characters the person can see.
// A placeholder left in front of typed text would cost an extra press that
// moves nothing, so the caret is first moved across it, which is not an edit:
// the browser then moves or deletes from the same visible spot, as it would on
// a document without placeholders.
const BLOCK_SELECTOR = 'p, li, div, h1, h2, h3, h4, h5, h6, blockquote, pre';

const textNodeBeside = (node: Text, editor: HTMLElement, forward: boolean): Text | null => {
  const walker = document.createTreeWalker(editor, globalThis.NodeFilter.SHOW_TEXT);
  walker.currentNode = node;
  const next = (forward ? walker.nextNode() : walker.previousNode()) as Text | null;
  if (!next) return null;
  // Never across a line: the caret would land in the next block.
  return next.parentElement?.closest(BLOCK_SELECTOR) === node.parentElement?.closest(BLOCK_SELECTOR)
    ? next
    : null;
};

// The first or last text node inside an inline element.
const edgeTextOf = (element: Node, first: boolean): Text | null => {
  const walker = document.createTreeWalker(element, globalThis.NodeFilter.SHOW_TEXT);
  let found: Text | null = null;
  while (walker.nextNode()) {
    found = walker.currentNode as Text;
    if (first) break;
  }
  return found;
};

// The caret as a text node and an offset in it, when it can be read that way.
const caretInText = (selection: Selection, forward: boolean): { node: Text; offset: number } | null => {
  const { anchorNode, anchorOffset } = selection;
  if (anchorNode?.nodeType === globalThis.Node.TEXT_NODE) return { node: anchorNode as Text, offset: anchorOffset };

  const child = anchorNode?.childNodes[forward ? anchorOffset : anchorOffset - 1] ?? null;
  const node = isInlineElement(child) ? edgeTextOf(child, forward) : child;
  if (node?.nodeType !== globalThis.Node.TEXT_NODE) return null;
  return { node: node as Text, offset: forward ? 0 : (node as Text).length };
};

// The next character's position, or null at the end of the line.
const stepFrom = (at: { node: Text; offset: number }, editor: HTMLElement, forward: boolean) => {
  const inside = forward ? at.offset < at.node.length : at.offset > 0;
  if (inside) return { at, char: at.node.data[forward ? at.offset : at.offset - 1] };

  const node = textNodeBeside(at.node, editor, forward);
  if (!node) return null;
  return stepFrom({ node, offset: forward ? 0 : node.length }, editor, forward);
};

export const skipPlaceholdersAtCaret = (editor: HTMLElement, forward: boolean) => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return;
  if (!editor.contains(selection.anchorNode)) return;

  let at = caretInText(selection, forward);
  let landing: { node: Text; offset: number } | null = null;
  while (at) {
    const step = stepFrom(at, editor, forward);
    if (!step || step.char !== CARET_PLACEHOLDER) break;
    at = { node: step.at.node, offset: step.at.offset + (forward ? 1 : -1) };
    landing = at;
  }
  if (landing) placeCaret(landing.node, landing.offset);
};

// ArrowLeft onto the start of text typed after a placeholder: the browser would
// stop between the placeholder and the text, where typing joins the format. On a
// document without the placeholder it stops at the end of the text before it,
// so the caret is put there instead. Returns true when it moved the caret.
export const stepLeftOverPlaceholder = (editor: HTMLElement): boolean => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return false;
  const { anchorNode, anchorOffset } = selection;
  if (anchorNode?.nodeType !== globalThis.Node.TEXT_NODE || !editor.contains(anchorNode)) return false;

  const node = anchorNode as Text;
  if (anchorOffset < 2 || node.data[anchorOffset - 1] === CARET_PLACEHOLDER) return false;
  let target = anchorOffset - 1;
  while (target > 0 && node.data[target - 1] === CARET_PLACEHOLDER) target -= 1;
  if (target === anchorOffset - 1) return false;

  const previous = target === 0 ? textNodeBeside(node, editor, false) : null;
  if (previous) placeCaret(previous, previous.length);
  else placeCaret(node, target);
  return true;
};
