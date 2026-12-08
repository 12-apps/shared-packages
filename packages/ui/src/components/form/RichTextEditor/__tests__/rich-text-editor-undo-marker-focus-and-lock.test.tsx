/**
 * FUT-6420, round 5 of the review. The undo history of a selection format
 * (RichTextEditor.history.ts) sends the focus through a hidden marker and
 * back. That trip must stay invisible: the host's onFocus/onBlur and the focus
 * ring follow real focus, a locked editor is never changed by undo, the
 * marker lives inside the editor (so a dialog's focus trap and a modal
 * dialog's top layer hold it), and a selection made backwards keeps its
 * direction through the format and its undo.
 */
import Dialog from '@mui/material/Dialog/index.js';
import { createTheme } from '@mui/material/styles/index.js';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';
import { focusOn, installFakeUndoHistory, placeCaret, redo, typeRecorded, undo } from './fake-undo-history';

interface EditorProps {
  testId: string;
  onFocus?: () => void;
  onBlur?: () => void;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  disabled?: boolean;
}

const Editor = ({ testId, ...props }: EditorProps) => <RichTextEditor value="" data-testid={testId} {...props} />;

const contentOf = (paper: HTMLElement) => paper.querySelector<HTMLElement>('[data-testid="editor-content"]')!;
const markerOf = (paper: HTMLElement) => paper.querySelector<HTMLElement>('[aria-hidden="true"][contenteditable]')!;

const pressCtrl = (editor: HTMLElement, key: string) => fireEvent.keyDown(editor, { key, ctrlKey: true });

// `hello world` typed into a focused editor, then `world` selected, from its
// end back to its start when `backward`.
const typeHelloWorldAndSelect = async (editor: HTMLElement, backward = false) => {
  await focusOn(editor);
  placeCaret(editor, 0);
  typeRecorded(editor, 'hello world');
  const text = editor.firstChild!;
  if (backward) window.getSelection()!.setBaseAndExtent(text, 11, text, 6);
  else window.getSelection()!.setBaseAndExtent(text, 6, text, 11);
};

// True when the selection's focus end comes before its anchor.
const selectionIsBackward = (): boolean => {
  const selection = window.getSelection()!;
  const range = document.createRange();
  range.setStart(selection.anchorNode!, selection.anchorOffset);
  range.setEnd(selection.focusNode!, selection.focusOffset);
  return !selection.isCollapsed && range.collapsed;
};

// The focus ring is the border in the theme's primary colour.
const ringIsOn = (paper: HTMLElement) => {
  const probe = document.createElement('div');
  probe.style.color = createTheme().palette.primary.main;
  document.body.append(probe);
  const primary = getComputedStyle(probe).color;
  probe.remove();
  return getComputedStyle(paper).borderTopColor === primary;
};

beforeEach(installFakeUndoHistory);

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  Reflect.deleteProperty(document, 'execCommand');
  vi.restoreAllMocks();
});

describe('Given a format on a selection, its undo marker', () => {
  it('then lives inside the editor, hidden from the accessibility tree', async () => {
    const view = render(<Editor testId="a" />);
    const paper = view.getByTestId('a');
    const marker = markerOf(paper);

    expect(marker.parentElement).toBe(paper);
    expect(marker.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Given an editor that holds the focus, a format and its undo and redo', () => {
  it('then tell the host nothing: the focus never left the editor', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const view = render(<Editor testId="a" onFocus={onFocus} onBlur={onBlur} />);
    const editor = contentOf(view.getByTestId('a'));
    await typeHelloWorldAndSelect(editor);
    onFocus.mockClear();

    pressCtrl(editor, 'b');
    undo();
    redo();

    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    await waitFor(() => expect(document.activeElement).toBe(editor));
    await waitFor(() => expect(ringIsOn(view.getByTestId('a'))).toBe(true));
    expect(onFocus).not.toHaveBeenCalled();
    expect(onBlur).not.toHaveBeenCalled();
  });

  it('then tell the host nothing inside a dialog that traps the focus', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const view = render(
      <Dialog open>
        <Editor testId="a" onFocus={onFocus} onBlur={onBlur} />
      </Dialog>,
    );
    const editor = contentOf(view.getByTestId('a'));
    await typeHelloWorldAndSelect(editor);
    onFocus.mockClear();

    pressCtrl(editor, 'b');
    undo();
    redo();

    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    await waitFor(() => expect(document.activeElement).toBe(editor));
    expect(onFocus).not.toHaveBeenCalled();
    expect(onBlur).not.toHaveBeenCalled();
  });
});

describe('Given a format in one editor and the focus in another field, an undo that reaches the format', () => {
  it('then moves the focus, the ring and the host events from the other editor to this one', async () => {
    const onFocusA = vi.fn();
    const onBlurB = vi.fn();
    const view = render(
      <>
        <Editor testId="a" onFocus={onFocusA} />
        <Editor testId="b" onBlur={onBlurB} />
      </>,
    );
    const a = contentOf(view.getByTestId('a'));
    const b = contentOf(view.getByTestId('b'));
    await typeHelloWorldAndSelect(a);
    pressCtrl(a, 'b');
    await focusOn(b);
    onFocusA.mockClear();

    undo();

    expect(a.innerHTML).toBe('hello world');
    await waitFor(() => expect(document.activeElement).toBe(a));
    expect(onBlurB).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onFocusA).toHaveBeenCalledTimes(1));
    expect(ringIsOn(view.getByTestId('a'))).toBe(true);
    expect(ringIsOn(view.getByTestId('b'))).toBe(false);
  });

  it('then tells the host the editor took the focus from a plain input', async () => {
    const onFocus = vi.fn();
    const view = render(
      <>
        <Editor testId="a" onFocus={onFocus} />
        <input aria-label="other" />
      </>,
    );
    const editor = contentOf(view.getByTestId('a'));
    await typeHelloWorldAndSelect(editor);
    pressCtrl(editor, 'b');
    await focusOn(view.getByLabelText('other'));
    onFocus.mockClear();

    undo();

    await waitFor(() => expect(document.activeElement).toBe(editor));
    await waitFor(() => expect(onFocus).toHaveBeenCalledTimes(1));
    expect(ringIsOn(view.getByTestId('a'))).toBe(true);
  });
});

describe.each([
  ['read-only', { readOnly: true }],
  ['disabled', { disabled: true }],
])('Given a format, then the editor made %s and the focus in another field', (_name, locked) => {
  const setupLocked = async () => {
    const onLockedChange = vi.fn();
    const rendered = render(
      <>
        <Editor testId="a" onChange={onLockedChange} />
        <input aria-label="other" />
      </>,
    );
    const editor = contentOf(rendered.getByTestId('a'));
    await typeHelloWorldAndSelect(editor);
    pressCtrl(editor, 'b');
    rendered.rerender(
      <>
        <Editor testId="a" onChange={onLockedChange} {...locked} />
        <input aria-label="other" />
      </>,
    );
    const other = rendered.getByLabelText('other');
    await focusOn(other);
    onLockedChange.mockClear();
    const unlock = () =>
      rendered.rerender(
        <>
          <Editor testId="a" onChange={onLockedChange} />
          <input aria-label="other" />
        </>,
      );
    return { editor, other, onLockedChange, unlock };
  };

  it('then undo changes nothing in it, emits nothing and leaves the focus where it was', async () => {
    const { editor, other, onLockedChange } = await setupLocked();

    undo();

    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    expect(onLockedChange).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(other));
  });

  it('then, unlocked again, redo and undo still match the browser history', async () => {
    const { editor, unlock } = await setupLocked();
    undo();
    unlock();

    redo();
    expect(editor.innerHTML).toBe('hello <strong>world</strong>');
    undo();
    expect(editor.innerHTML).toBe('hello world');
  });
});

describe.each([
  ['Ctrl+B', 'b'],
  ['Ctrl+I', 'i'],
])('Given a selection made backwards, %s', (_name, key) => {
  it('then keeps the selection backwards, so Shift+Arrow still moves its start', async () => {
    const view = render(<Editor testId="a" />);
    const editor = contentOf(view.getByTestId('a'));
    await typeHelloWorldAndSelect(editor, true);

    pressCtrl(editor, key);

    expect(window.getSelection()!.toString()).toBe('world');
    expect(selectionIsBackward()).toBe(true);
  });

  it('then keeps it backwards through undo and redo', async () => {
    const view = render(<Editor testId="a" />);
    const editor = contentOf(view.getByTestId('a'));
    await typeHelloWorldAndSelect(editor, true);
    pressCtrl(editor, key);

    undo();
    expect(window.getSelection()!.toString()).toBe('world');
    expect(selectionIsBackward()).toBe(true);

    redo();
    expect(window.getSelection()!.toString()).toBe('world');
    expect(selectionIsBackward()).toBe(true);
  });
});

describe('Given a selection made forwards, Ctrl+B', () => {
  it('then keeps it forwards', async () => {
    const view = render(<Editor testId="a" />);
    const editor = contentOf(view.getByTestId('a'));
    await typeHelloWorldAndSelect(editor);

    pressCtrl(editor, 'b');

    expect(window.getSelection()!.toString()).toBe('world');
    expect(selectionIsBackward()).toBe(false);
  });
});

describe('Given a format with an undo step pending, the editor unmounted', () => {
  it('then an undo that reaches the step changes and emits nothing', async () => {
    const onChange = vi.fn();
    const view = render(<Editor testId="a" onChange={onChange} />);
    const editor = contentOf(view.getByTestId('a'));
    await typeHelloWorldAndSelect(editor);
    pressCtrl(editor, 'b');
    view.unmount();
    onChange.mockClear();

    expect(() => undo()).not.toThrow();
    expect(onChange).not.toHaveBeenCalled();
  });
});
