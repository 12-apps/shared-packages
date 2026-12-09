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

// True when the html is made only of the bare `<br>`, `<p>` and `<div>` tags
// (and their closers, without attributes) a browser leaves behind when all the
// text is deleted: `<br>`, `<p><br></p>`, `<div><br></div>`, an empty `<p></p>`,
// with or without caret placeholders. Anything else (a `<strong><br></strong>`,
// a tag with an attribute, a list item, an image) counts as content.
export const isEmptyContent = (html: string): boolean =>
  /^(?:<br>|<\/?(?:p|div)>)*$/.test(stripCaretPlaceholders(html).trim());

// True when the editor holds nothing a person wrote: no text (caret
// placeholders and whitespace do not count) and no image, whatever empty blocks
// hold it (a cleared list item, heading, quote or code block). This decides the
// value the host receives (`''`); the hint keeps `isEmptyContent`'s narrower
// shapes, so it is never drawn over an empty bullet (FUT-6539, FUT-6427).
export const isBlankContent = (root: ParentNode): boolean =>
  root.querySelector('img') === null &&
  (root.textContent ?? '').replaceAll(CARET_PLACEHOLDER, '').trim() === '';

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

// A place between two characters: a text node and the index of the gap in it.
interface Spot {
  node: Text;
  index: number;
}

const spotAtEdge = (node: Text, forward: boolean): Spot => ({ node, index: forward ? 0 : node.length });

// The editor's collapsed caret, or null when it is elsewhere or a range.
const collapsedCaretIn = (editor: HTMLElement): Selection | null => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return null;
  return editor.contains(selection.anchorNode) ? selection : null;
};

// The caret as a spot in a text node, when it can be read that way.
const caretInText = (selection: Selection, forward: boolean): Spot | null => {
  const { anchorNode, anchorOffset } = selection;
  if (anchorNode?.nodeType === globalThis.Node.TEXT_NODE) return { node: anchorNode as Text, index: anchorOffset };

  const child = anchorNode?.childNodes[forward ? anchorOffset : anchorOffset - 1] ?? null;
  const node = isInlineElement(child) ? edgeTextOf(child, forward) : child;
  return node?.nodeType === globalThis.Node.TEXT_NODE ? spotAtEdge(node as Text, forward) : null;
};

// The next character from a spot, and the spot just before it, or null at the
// end of the line.
const stepFrom = (at: Spot, editor: HTMLElement, forward: boolean): { at: Spot; char: string } | null => {
  const inside = forward ? at.index < at.node.length : at.index > 0;
  if (inside) return { at, char: at.node.data.charAt(forward ? at.index : at.index - 1) };

  const node = textNodeBeside(at.node, editor, forward);
  return node ? stepFrom(spotAtEdge(node, forward), editor, forward) : null;
};

export const skipPlaceholdersAtCaret = (editor: HTMLElement, forward: boolean) => {
  const selection = collapsedCaretIn(editor);
  if (!selection) return;

  let at = caretInText(selection, forward);
  let landing: Spot | null = null;
  while (at) {
    const step = stepFrom(at, editor, forward);
    if (step?.char !== CARET_PLACEHOLDER) break;
    at = { node: step.at.node, index: step.at.index + (forward ? 1 : -1) };
    landing = at;
  }
  if (landing) placeCaret(landing.node, landing.index);
};

// Where ArrowLeft from after `node.data[from]` lands once the placeholders in
// front of that character are crossed too, or null when there are none.
const startOfPlaceholderRun = (node: Text, from: number): number | null => {
  if (from < 1 || node.data[from] === CARET_PLACEHOLDER) return null;
  let target = from;
  while (target > 0 && node.data[target - 1] === CARET_PLACEHOLDER) target -= 1;
  return target === from ? null : target;
};

// ArrowLeft onto the start of text typed after a placeholder: the browser would
// stop between the placeholder and the text, where typing joins the format. On a
// document without the placeholder it stops at the end of the text before it,
// so the caret is put there instead. Returns true when it moved the caret.
export const stepLeftOverPlaceholder = (editor: HTMLElement): boolean => {
  const selection = collapsedCaretIn(editor);
  const anchor = selection?.anchorNode;
  if (!selection || anchor?.nodeType !== globalThis.Node.TEXT_NODE) return false;

  const node = anchor as Text;
  const target = startOfPlaceholderRun(node, selection.anchorOffset - 1);
  if (target === null) return false;

  const previous = target === 0 ? textNodeBeside(node, editor, false) : null;
  if (previous) placeCaret(previous, previous.length);
  else placeCaret(node, target);
  return true;
};
