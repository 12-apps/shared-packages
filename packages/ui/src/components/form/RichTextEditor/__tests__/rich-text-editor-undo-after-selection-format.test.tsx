/**
 * FUT-6420, round 4 of the review: Ctrl+Z after formatting a selection lost
 * text. jsdom has no undo stack, so these tests give it a small one that keeps
 * what the browser's keeps: each edit is recorded against the text node it
 * went into, and undoing it fires `input` on the element it was made in. A
 * format changed by script behind that history's back makes the recorded
 * typing undo against a node the format split, which is what Chromium did.
 */
import { act, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const FULL_TOOLBAR = {
  bold: true,
  italic: true,
  underline: true,
  strikethrough: true,
  orderedList: true,
  unorderedList: true,
  link: true,
  image: true,
  codeBlock: true,
  quote: true,
};

interface Step {
  target: HTMLElement;
  undo: () => void;
  redo: () => void;
}

// The browser's undo history, as far as these tests need it.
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

const placeCaret = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

const selectText = (node: Node, start: number, end: number) => {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

const selectAllOf = (node: Node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

const typeRecorded = (editor: HTMLElement, text: string) => {
  insertRecorded(text);
  fireEvent.input(editor);
};

const historyStep = (inputType: 'historyUndo' | 'historyRedo') => {
  const [from, to] = inputType === 'historyUndo' ? [history.done, history.undone] : [history.undone, history.done];
  const step = from.pop();
  if (!step) return;
  if (inputType === 'historyUndo') step.undo();
  else step.redo();
  to.push(step);
  fireEvent.input(step.target, { inputType });
};
const undo = (_editor: HTMLElement) => historyStep('historyUndo');
const redo = (_editor: HTMLElement) => historyStep('historyRedo');

const setup = (value = '') => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} toolbar={FULL_TOOLBAR} />);
  const editor = view.getByTestId('editor-content');
  const lastEmitted = (): string => onChange.mock.calls.at(-1)?.[0] ?? '';
  return { ...view, editor, lastEmitted };
};

const selectionChanged = () => act(() => void document.dispatchEvent(new Event('selectionchange')));

beforeEach(() => {
  history.done = [];
  history.undone = [];
  Object.defineProperty(document, 'execCommand', { value: fakeExecCommand, configurable: true, writable: true });
});

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  Reflect.deleteProperty(document, 'execCommand');
  vi.restoreAllMocks();
});

// `hello world` typed, then `world` selected.
const typedHelloWorld = () => {
  const view = setup();
  placeCaret(view.editor, 0);
  typeRecorded(view.editor, 'hello world');
  selectText(view.editor.firstChild!, 6, 11);
  return view;
};

const pressCtrl = (editor: HTMLElement, key: string) => fireEvent.keyDown(editor, { key, ctrlKey: true });

describe('Given typed text, a format applied to a selection', () => {
  it.each([
    ['Ctrl+B', (editor: HTMLElement) => pressCtrl(editor, 'b'), 'hello <strong>world</strong>'],
    ['Ctrl+I', (editor: HTMLElement) => pressCtrl(editor, 'i'), 'hello <em>world</em>'],
  ])('then %s is undone in one step, back to the text as typed', (_name, format, formatted) => {
    const { editor, lastEmitted } = typedHelloWorld();

    format(editor);
    expect(editor.innerHTML).toBe(formatted);

    undo(editor);
    expect(editor.innerHTML).toBe('hello world');
    expect(lastEmitted()).toBe('hello world');

    redo(editor);
    expect(editor.innerHTML).toBe(formatted);
  });

  it.each([
    ['bold', 'hello <strong>world</strong>'],
    ['italic', 'hello <em>world</em>'],
    ['underline', 'hello <u>world</u>'],
    ['strikethrough', 'hello <s>world</s>'],
  ])('then the toolbar %s is undone in one step, and redone', (format, formatted) => {
    const { editor, getByTestId } = typedHelloWorld();

    fireEvent.click(getByTestId(`toolbar-${format}`));
    expect(editor.innerHTML).toBe(formatted);

    undo(editor);
    expect(editor.innerHTML).toBe('hello world');
    redo(editor);
    expect(editor.innerHTML).toBe(formatted);
  });

  it('then the typing before it still undoes cleanly after it, and nothing is lost on redo', () => {
    const { editor, lastEmitted } = typedHelloWorld();
    const typed = editor.firstChild as Text;

    pressCtrl(editor, 'b');
    undo(editor);
    expect(editor.firstChild).toBe(typed);
    expect(typed.data).toBe('hello world');

    undo(editor);
    expect(editor.textContent).toBe('');
    expect(lastEmitted()).toBe('');

    redo(editor);
    expect(editor.innerHTML).toBe('hello world');
    redo(editor);
    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
  });

  it('then the selection comes back with undo and with redo', () => {
    const { editor } = typedHelloWorld();

    pressCtrl(editor, 'b');
    undo(editor);
    expect(window.getSelection()!.toString()).toBe('world');

    redo(editor);
    expect(window.getSelection()!.toString()).toBe('world');
    const strong = editor.querySelector('strong')!;
    expect(strong.contains(window.getSelection()!.getRangeAt(0).startContainer)).toBe(true);
  });

  it('then the person typed nodes are never split or moved by the format', () => {
    const { editor } = typedHelloWorld();
    const typed = editor.firstChild as Text;

    pressCtrl(editor, 'b');
    selectionChanged();

    expect(typed.data).toBe('hello world');
    expect(typed.isConnected).toBe(false);
  });

  it('then a second press, which switches it off, is undone in one step too', () => {
    const { editor } = typedHelloWorld();

    pressCtrl(editor, 'b');
    pressCtrl(editor, 'b');
    expect(editor.innerHTML).toBe('hello world');

    undo(editor);
    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    undo(editor);
    expect(editor.innerHTML).toBe('hello world');
  });
});

describe('Given a selection with an italic word inside it, bold', () => {
  it('then undo gives back the italic word and the text around it', () => {
    const { editor } = setup('<p>ab<em>cd</em>ef</p>');
    const before = editor.innerHTML;
    selectAllOf(editor);

    pressCtrl(editor, 'b');
    expect(editor.innerHTML).toBe('<p><strong>ab<em>cd</em>ef</strong></p>');

    undo(editor);
    expect(editor.innerHTML).toBe(before);
    redo(editor);
    expect(editor.innerHTML).toBe('<p><strong>ab<em>cd</em>ef</strong></p>');
    undo(editor);
    expect(editor.textContent).toBe('abcdef');
  });
});

describe('Given a selection, a list', () => {
  it.each([
    ['unorderedList', 'ul'],
    ['orderedList', 'ol'],
  ])('then the toolbar %s is undone in one step', (format, tag) => {
    const { editor, getByTestId } = typedHelloWorld();

    fireEvent.click(getByTestId(`toolbar-${format}`));
    expect(editor.querySelector(tag)?.textContent).toBe('world');

    undo(editor);
    expect(editor.innerHTML).toBe('hello world');
    redo(editor);
    expect(editor.querySelector(tag)?.textContent).toBe('world');
  });

  it('then bold on a selection inside a list item is undone in one step', () => {
    const { editor } = setup('<ul><li>um dois</li></ul>');
    selectText(editor.querySelector('li')!.firstChild!, 3, 7);

    pressCtrl(editor, 'b');
    expect(editor.innerHTML).toBe('<ul><li>um <strong>dois</strong></li></ul>');

    undo(editor);
    expect(editor.innerHTML).toBe('<ul><li>um dois</li></ul>');
  });

  it('then switching the list off on a selection inside an item is undone in one step', () => {
    const { editor, getByTestId } = setup('<ul><li>um dois</li></ul>');
    selectText(editor.querySelector('li')!.firstChild!, 3, 7);

    fireEvent.click(getByTestId('toolbar-unorderedList'));
    expect(editor.innerHTML).toBe('<p>um dois</p>');

    undo(editor);
    expect(editor.innerHTML).toBe('<ul><li>um dois</li></ul>');
  });
});

describe('Given a browser that cannot record the edit', () => {
  it('then the format is still applied, from the copy', () => {
    Object.defineProperty(document, 'execCommand', { value: () => false, configurable: true, writable: true });
    const { editor, lastEmitted } = typedHelloWorld();

    pressCtrl(editor, 'b');

    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    expect(lastEmitted()).toBe('hello <strong>world</strong>');
    expect(window.getSelection()!.toString()).toBe('world');
  });
});
