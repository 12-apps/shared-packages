/**
 * FUT-6420, round 4 of the review: Ctrl+Z after formatting a selection lost
 * text. jsdom has no undo stack, so these tests give it a small one
 * (fake-undo-history.ts). A format changed by script behind that history's
 * back makes the recorded typing undo against a node the format split, which
 * is what Chromium did.
 */
import { act, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';
import {
  installFakeUndoHistory,
  placeCaret,
  redo,
  selectAllOf,
  selectText,
  typeRecorded,
  undo,
} from './fake-undo-history';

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

const queryIn = (root: ParentNode, selector: string) => root.querySelector(selector);

const setup = (value = '') => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} toolbar={FULL_TOOLBAR} />);
  const editor = view.getByTestId('editor-content');
  const lastEmitted = (): string => onChange.mock.calls.at(-1)?.[0] ?? '';
  return { ...view, editor, lastEmitted };
};

const selectionChanged = () => act(() => void document.dispatchEvent(new Event('selectionchange')));

beforeEach(installFakeUndoHistory);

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

    undo();
    expect(editor.innerHTML).toBe('hello world');
    expect(lastEmitted()).toBe('hello world');

    redo();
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

    undo();
    expect(editor.innerHTML).toBe('hello world');
    redo();
    expect(editor.innerHTML).toBe(formatted);
  });

  it('then the typing before it still undoes cleanly after it, and nothing is lost on redo', () => {
    const { editor, lastEmitted } = typedHelloWorld();
    const typed = editor.firstChild as Text;

    pressCtrl(editor, 'b');
    undo();
    expect(editor.firstChild).toBe(typed);
    expect(typed.data).toBe('hello world');

    undo();
    expect(editor.textContent).toBe('');
    expect(lastEmitted()).toBe('');

    redo();
    expect(editor.innerHTML).toBe('hello world');
    redo();
    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
  });

  it('then the selection comes back with undo and with redo', () => {
    const { editor } = typedHelloWorld();

    pressCtrl(editor, 'b');
    undo();
    expect(editor.innerHTML).toBe('hello world');
    expect(window.getSelection()!.toString()).toBe('world');

    redo();
    expect(window.getSelection()!.toString()).toBe('world');
    const strong = queryIn(editor, 'strong')!;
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

    undo();
    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    undo();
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

    undo();
    expect(editor.innerHTML).toBe(before);
    redo();
    expect(editor.innerHTML).toBe('<p><strong>ab<em>cd</em>ef</strong></p>');
    undo();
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
    expect(queryIn(editor, tag)?.textContent).toBe('world');

    undo();
    expect(editor.innerHTML).toBe('hello world');
    redo();
    expect(queryIn(editor, tag)?.textContent).toBe('world');
  });

  it('then bold on a selection inside a list item is undone in one step', () => {
    const { editor } = setup('<ul><li>um dois</li></ul>');
    selectText(queryIn(editor, 'li')!.firstChild!, 3, 7);

    pressCtrl(editor, 'b');
    expect(editor.innerHTML).toBe('<ul><li>um <strong>dois</strong></li></ul>');

    undo();
    expect(editor.innerHTML).toBe('<ul><li>um dois</li></ul>');
  });

  it('then switching the list off on a selection inside an item is undone in one step', () => {
    const { editor, getByTestId } = setup('<ul><li>um dois</li></ul>');
    selectText(queryIn(editor, 'li')!.firstChild!, 3, 7);

    fireEvent.click(getByTestId('toolbar-unorderedList'));
    expect(editor.innerHTML).toBe('<p>um dois</p>');

    undo();
    expect(editor.innerHTML).toBe('<ul><li>um dois</li></ul>');
  });
});

describe('Given a browser that cannot record the edit', () => {
  it('then the format is still applied, to the person own nodes rather than copies', () => {
    Object.defineProperty(document, 'execCommand', { value: () => false, configurable: true, writable: true });
    const { editor, lastEmitted } = typedHelloWorld();
    const typed = editor.firstChild as Text;

    pressCtrl(editor, 'b');

    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    expect(editor.firstChild).toBe(typed);
    expect(typed.data).toBe('hello ');
    expect(lastEmitted()).toBe('hello <strong>world</strong>');
    expect(window.getSelection()!.toString()).toBe('world');
  });
});
