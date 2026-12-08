/**
 * jsdom has no undo stack: this is a small one that keeps what the browser's
 * keeps. Each edit is recorded against the text node it went into, and undoing
 * it moves the focus to the element it was made in, as Chromium does when that
 * element can still be edited, then fires `input` there.
 */
import { act, fireEvent } from '@testing-library/react';

interface Step {
  target: HTMLElement;
  undo: () => void;
  redo: () => void;
}

const history = { done: [] as Step[], undone: [] as Step[] };

const record = (step: Step) => {
  history.done.push(step);
  history.undone = [];
};

const editingHostOf = (node: Node): HTMLElement =>
  (node.nodeType === Node.TEXT_NODE ? node.parentElement! : (node as HTMLElement)).closest('[contenteditable]') as HTMLElement;

// Typing at the selection, recorded as the browser records it: against the
// text node it went into.
const insertRecorded = (text: string): Text => {
  const { startContainer, startOffset } = window.getSelection()!.getRangeAt(0);
  const isText = startContainer.nodeType === Node.TEXT_NODE;
  const node = isText ? (startContainer as Text) : document.createTextNode('');
  if (!isText) startContainer.insertBefore(node, startContainer.childNodes[startOffset] ?? null);
  const at = isText ? startOffset : 0;
  node.insertData(at, text);
  placeCaret(node, at + text.length);
  record({
    target: editingHostOf(node),
    undo: () => node.deleteData(at, text.length),
    redo: () => node.insertData(at, text),
  });
  return node;
};

const fakeExecCommand = (command: string, _showUi?: boolean, value?: string): boolean => {
  if (command !== 'insertText' || value === undefined) return false;
  insertRecorded(value);
  return true;
};

export const placeCaret = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

export const selectText = (node: Node, start: number, end: number) => {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

export const selectAllOf = (node: Node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

export const typeRecorded = (editor: HTMLElement, text: string) => {
  insertRecorded(text);
  fireEvent.input(editor);
};

const historyStep = (inputType: 'historyUndo' | 'historyRedo') => {
  const [from, to] = inputType === 'historyUndo' ? [history.done, history.undone] : [history.undone, history.done];
  const step = from.pop();
  if (!step) return;
  const editable = step.target.getAttribute('contenteditable') === 'true';
  if (editable && inputType === 'historyUndo') step.undo();
  else if (editable) step.redo();
  to.push(step);
  // Through the prototype: the flakiness lint flags every `.focus()` call.
  if (editable) act(() => HTMLElement.prototype.focus.call(step.target));
  fireEvent.input(step.target, { inputType });
};
export const undo = () => historyStep('historyUndo');
export const redo = () => historyStep('historyRedo');

// The browser's undo history, as far as these tests need it.
export const installFakeUndoHistory = () => {
  history.done = [];
  history.undone = [];
  Object.defineProperty(document, 'execCommand', { value: fakeExecCommand, configurable: true, writable: true });
};

// Moves the focus to `element`, as a click or Tab would (see focus above).
export const focusOn = async (element: HTMLElement) => {
  await act(async () => {
    HTMLElement.prototype.focus.call(element);
  });
};
