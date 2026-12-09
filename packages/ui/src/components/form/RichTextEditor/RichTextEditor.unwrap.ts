// The editor makes no `span` of its own (its wrappers are strong, em, u, s and
// a), but the browser does: typing over a selection that spans two blocks makes
// Chromium wrap the moved text in `<span style="…">` to keep its computed
// style, and a paste of styled html brings its spans along. An inline colour
// copied from a computed style stays fixed when the theme changes mode, so
// every span is unwrapped after each input, its children kept in place
// (FUT-6539).
//
// Only nodes move: the content is never rewritten through `innerHTML`, which
// would lose the browser's undo history and the caret.

interface Boundary {
  node: Node;
  offset: number;
}

const indexIn = (parent: Node, child: Node): number =>
  Array.prototype.indexOf.call(parent.childNodes, child) as number;

// Where a selection end must point once `span`'s children have moved up into
// its parent. A text node keeps its identity when it moves, so an end inside
// one is still right; an end counted in the span's own children, or in the
// parent's children after the span, is recounted in the parent.
const boundaryAfterUnwrap = (boundary: Boundary, span: HTMLElement, parent: Node): Boundary => {
  const at = indexIn(parent, span);
  if (boundary.node === span) return { node: parent, offset: at + boundary.offset };
  if (boundary.node === parent && boundary.offset > at) {
    return { node: parent, offset: boundary.offset + span.childNodes.length - 1 };
  }
  return boundary;
};

const unwrap = (span: HTMLElement) => {
  const parent = span.parentNode;
  if (!parent) return;
  while (span.firstChild) parent.insertBefore(span.firstChild, span);
  parent.removeChild(span);
};

// The ends of the selection, when it is inside `editor`; null when it is not.
const selectionEndsIn = (editor: HTMLElement): { anchor: Boundary; focus: Boundary } | null => {
  const selection = window.getSelection();
  const { anchorNode, focusNode } = selection ?? {};
  if (!selection || !anchorNode || !focusNode || !editor.contains(anchorNode)) return null;
  return {
    anchor: { node: anchorNode, offset: selection.anchorOffset },
    focus: { node: focusNode, offset: selection.focusOffset },
  };
};

// Unwraps every span inside `editor` and puts back a selection that was in it.
// Returns whether anything changed.
export const unwrapSpans = (editor: HTMLElement): boolean => {
  if (!editor.querySelector('span')) return false;

  const ends = selectionEndsIn(editor);
  for (let span = editor.querySelector('span'); span?.parentNode; span = editor.querySelector('span')) {
    const parent = span.parentNode;
    if (ends) {
      ends.anchor = boundaryAfterUnwrap(ends.anchor, span, parent);
      ends.focus = boundaryAfterUnwrap(ends.focus, span, parent);
    }
    unwrap(span);
  }

  if (ends) {
    const { anchor, focus } = ends;
    window.getSelection()?.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
  }
  return true;
};

// The input path's call. Not while an IME composes: moving the text under it
// would end the composition; the next input after it unwraps.
export const unwrapSpansAfterInput = (editor: HTMLElement, event?: Event): boolean =>
  (event as InputEvent | undefined)?.isComposing === true ? false : unwrapSpans(editor);
