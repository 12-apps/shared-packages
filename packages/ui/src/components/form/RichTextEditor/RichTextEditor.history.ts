// A format applied to a selection, as ONE step of the browser's own undo
// history. Changing the DOM from script left that history pointing at text
// nodes the format had split, so Ctrl+Z after it lost text.
//
// So the format is worked out on copies of the content's nodes, and the
// person's own nodes are kept aside untouched. The browser records a one-
// character edit in a hidden element inside the editor (the marker), which
// stands for the format in its history: when the browser undoes that edit, the
// person's nodes go back in, and when it redoes it, the formatted ones. Every
// step recorded before or after the format keeps pointing at nodes that are
// exactly as it left them, so undo and redo never lose or repeat text.

type Path = number[];
interface Point {
  path: Path;
  at: number;
}
interface Spot {
  start: Point;
  end: Point;
  // The selection was made from its end to its start (Shift+Left): the
  // person's next Shift+Arrow must move that same end.
  backward: boolean;
}

const pathOf = (node: Node, root: Node): Path => {
  const path: Path = [];
  let current: Node = node;
  while (current !== root && current.parentNode) {
    path.unshift(Array.prototype.indexOf.call(current.parentNode.childNodes, current));
    current = current.parentNode;
  }
  return path;
};

const nodeAt = (root: Node, path: Path): Node | null =>
  path.reduce<Node | null>((node, index) => node?.childNodes[index] ?? null, root);

const spotOf = (range: globalThis.Range, root: Node, backward: boolean): Spot => ({
  start: { path: pathOf(range.startContainer, root), at: range.startOffset },
  end: { path: pathOf(range.endContainer, root), at: range.endOffset },
  backward,
});

const isBackward = (selection: Selection | null): boolean => {
  if (!selection?.rangeCount || selection.isCollapsed) return false;
  const range = selection.getRangeAt(0);
  return selection.anchorNode !== range.startContainer || selection.anchorOffset !== range.startOffset;
};

const rangeAt = (root: Node, spot: Spot | null): globalThis.Range | null => {
  const start = spot && nodeAt(root, spot.start.path);
  const end = spot && nodeAt(root, spot.end.path);
  if (!spot || !start || !end) return null;
  const range = document.createRange();
  try {
    range.setStart(start, spot.start.at);
    range.setEnd(end, spot.end.at);
  } catch {
    return null;
  }
  return range;
};

const select = (range: globalThis.Range | null, backward = false) => {
  const selection = window.getSelection();
  if (!range || !selection) return;
  if (backward) {
    selection.setBaseAndExtent(range.endContainer, range.endOffset, range.startContainer, range.startOffset);
    return;
  }
  selection.removeAllRanges();
  selection.addRange(range);
};

const selectionSpotIn = (editor: HTMLElement, backward: boolean): Spot | null => {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const inside = editor.contains(range.startContainer) && editor.contains(range.endContainer);
  return inside ? spotOf(range, editor, backward) : null;
};

const selectSpot = (editor: HTMLElement, spot: Spot | null) => select(rangeAt(editor, spot), spot?.backward);

// Puts `nodes` in the editor with the selection they had, and the focus back.
const restore = (editor: HTMLElement, nodes: Node[], spot: Spot | null) => {
  editor.replaceChildren(...nodes);
  editor.focus({ preventScroll: true });
  selectSpot(editor, spot);
};

interface Step {
  own: Node[];
  ownSpot: Spot;
  formatted: Node[];
  formattedSpot: Spot | null;
}

// Records the edit that stands for a format. False where the browser has no
// undo history to record it in.
const recordIn = (marker: HTMLElement): boolean => {
  if (typeof document.execCommand !== 'function') return false;
  const end = document.createRange();
  end.selectNodeContents(marker);
  end.collapse(false);
  select(end);
  return document.execCommand('insertText', false, '.');
};

export interface FormatHistory {
  apply: (range: globalThis.Range, format: (range: globalThis.Range) => void) => void;
  dispose: () => void;
}

// An editor that is read-only or disabled renders `contenteditable="false"`.
const isEditable = (element: HTMLElement): boolean => element.getAttribute('contenteditable') === 'true';

// `marker` is the editor's own hidden contenteditable, rendered next to its
// content (inside any dialog or focus trap the editor is in). `changed` runs
// after undo or redo has swapped the content.
export const createFormatHistory = (editor: HTMLElement, marker: HTMLElement, changed: () => void): FormatHistory => {
  const done: Step[] = [];
  const undone: Step[] = [];

  const onHistory = (event: Event) => {
    const { inputType } = event as InputEvent;
    const [from, to] = inputType === 'historyUndo' ? [done, undone] : [undone, done];
    if (inputType !== 'historyUndo' && inputType !== 'historyRedo') return;
    const step = from.pop();
    if (!step) return;
    to.push(step);
    // A read-only or disabled editor is left as it is, focus included. The
    // browser has still moved past the step, without changing anything, and so
    // does this history: the two stay in step for when the editor is unlocked.
    if (!isEditable(editor)) return;
    if (inputType === 'historyUndo') restore(editor, step.own, step.ownSpot);
    else restore(editor, step.formatted, step.formattedSpot);
    changed();
  };
  marker.addEventListener('input', onHistory);

  // No history to record the step in: the format goes on the person's own
  // nodes, so whatever the browser recorded before still points at the text.
  const formatOwn = (own: Node[], ownSpot: Spot, format: (range: globalThis.Range) => void) => {
    restore(editor, own, ownSpot);
    const ownRange = rangeAt(editor, ownSpot);
    if (!ownRange) return;
    select(ownRange);
    format(ownRange);
    selectSpot(editor, selectionSpotIn(editor, ownSpot.backward));
  };

  const apply = (range: globalThis.Range, format: (range: globalThis.Range) => void) => {
    const backward = isBackward(window.getSelection());
    const own = Array.from(editor.childNodes);
    const ownSpot = spotOf(range, editor, backward);
    const before = editor.innerHTML;

    // Work on copies, so the person's nodes are never split or moved.
    editor.replaceChildren(...own.map((node) => node.cloneNode(true)));
    const copyRange = rangeAt(editor, ownSpot);
    if (copyRange) {
      select(copyRange);
      format(copyRange);
    }
    const formattedSpot = selectionSpotIn(editor, backward);
    if (!copyRange || editor.innerHTML === before) {
      restore(editor, own, formattedSpot ?? ownSpot);
      return;
    }

    const step = { own, ownSpot, formatted: Array.from(editor.childNodes), formattedSpot };
    if (!recordIn(marker)) {
      formatOwn(own, ownSpot, format);
      return;
    }
    done.push(step);
    undone.length = 0;
    restore(editor, step.formatted, formattedSpot);
  };

  // The marker itself is React's: it leaves with the editor.
  const dispose = () => marker.removeEventListener('input', onHistory);

  return { apply, dispose };
};
