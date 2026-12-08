// A format applied to a selection, as ONE step of the browser's own undo
// history. Changing the DOM from script left that history pointing at text
// nodes the format had split, so Ctrl+Z after it lost text.
//
// So the format is worked out on copies of the content's nodes, and the
// person's own nodes are kept aside untouched. The browser records a one-
// character edit in a hidden element of the editor's own (the marker), which
// stands for the format in its history: when the browser undoes that edit, the
// person's nodes go back in, and when it redoes it, the formatted ones. Every
// step recorded before or after the format keeps pointing at nodes that are
// exactly as it left them, so undo and redo never lose or repeat text.

type Path = number[];
interface Point {
  path: Path;
  offset: number;
}
interface Spot {
  start: Point;
  end: Point;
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

const spotOf = (range: globalThis.Range, root: Node): Spot => ({
  start: { path: pathOf(range.startContainer, root), offset: range.startOffset },
  end: { path: pathOf(range.endContainer, root), offset: range.endOffset },
});

const rangeAt = (root: Node, spot: Spot | null): globalThis.Range | null => {
  const start = spot && nodeAt(root, spot.start.path);
  const end = spot && nodeAt(root, spot.end.path);
  if (!spot || !start || !end) return null;
  const range = document.createRange();
  try {
    range.setStart(start, spot.start.offset);
    range.setEnd(end, spot.end.offset);
  } catch {
    return null;
  }
  return range;
};

const select = (range: globalThis.Range | null) => {
  if (!range) return;
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const selectionSpotIn = (editor: HTMLElement): Spot | null => {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  return editor.contains(range.startContainer) && editor.contains(range.endContainer) ? spotOf(range, editor) : null;
};

// Puts `nodes` in the editor with the selection they had, and the focus back.
const restore = (editor: HTMLElement, nodes: Node[], spot: Spot | null) => {
  editor.replaceChildren(...nodes);
  editor.focus({ preventScroll: true });
  select(rangeAt(editor, spot));
};

interface Step {
  own: Node[];
  ownSpot: Spot;
  formatted: Node[];
  formattedSpot: Spot | null;
}

const markers = new WeakSet<EventTarget>();

// The marker takes the focus for the moment the browser records or undoes its
// edit: the editor's own focus handlers ignore that round trip.
export const isHistoryMarker = (target: EventTarget | null): boolean => target != null && markers.has(target);

const createMarker = (): HTMLElement => {
  const marker = document.createElement('div');
  marker.setAttribute('contenteditable', 'true');
  marker.tabIndex = -1;
  marker.setAttribute('aria-hidden', 'true');
  // Rendered (the browser edits only what is laid out) but never seen or reached.
  Object.assign(marker.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    opacity: '0',
    pointerEvents: 'none',
  });
  markers.add(marker);
  document.body.append(marker);
  return marker;
};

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

// `changed` runs after undo or redo has swapped the content.
export const createFormatHistory = (editor: HTMLElement, changed: () => void): FormatHistory => {
  const marker = createMarker();
  const done: Step[] = [];
  const undone: Step[] = [];

  const onHistory = (event: Event) => {
    const { inputType } = event as InputEvent;
    const [from, to] = inputType === 'historyUndo' ? [done, undone] : [undone, done];
    if (inputType !== 'historyUndo' && inputType !== 'historyRedo') return;
    const step = from.pop();
    if (!step) return;
    to.push(step);
    if (inputType === 'historyUndo') restore(editor, step.own, step.ownSpot);
    else restore(editor, step.formatted, step.formattedSpot);
    changed();
  };
  marker.addEventListener('input', onHistory);

  const apply = (range: globalThis.Range, format: (range: globalThis.Range) => void) => {
    const own = Array.from(editor.childNodes);
    const ownSpot = spotOf(range, editor);
    const before = editor.innerHTML;

    // Work on copies, so the person's nodes are never split or moved.
    editor.replaceChildren(...own.map((node) => node.cloneNode(true)));
    const copyRange = rangeAt(editor, ownSpot);
    if (copyRange) {
      select(copyRange);
      format(copyRange);
    }
    const formattedSpot = selectionSpotIn(editor);
    if (!copyRange || editor.innerHTML === before) {
      restore(editor, own, formattedSpot ?? ownSpot);
      return;
    }

    const step = { own, ownSpot, formatted: Array.from(editor.childNodes), formattedSpot };
    if (recordIn(marker)) {
      done.push(step);
      undone.length = 0;
    }
    restore(editor, step.formatted, formattedSpot);
  };

  const dispose = () => {
    marker.removeEventListener('input', onHistory);
    marker.remove();
  };

  return { apply, dispose };
};
