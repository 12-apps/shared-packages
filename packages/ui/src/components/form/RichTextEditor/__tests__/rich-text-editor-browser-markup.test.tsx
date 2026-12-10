/**
 * WHAT THE BROWSER DOES BEHIND THE EDITOR'S BACK (FUT-6539).
 *
 * - Typing over a selection across two blocks makes Chromium wrap the moved
 *   text in `<span style="…">`; a paste of styled html does the same. The
 *   live DOM only loses the style, on every element but an image (moving nodes
 *   broke the browser's undo); the emitted value is a copy with every bare span
 *   unwrapped.
 * - Ctrl/Cmd+U was left to the browser, which underlines past the format
 *   history, and a shortcut whose toolbar button the host turned off still
 *   applied its format. A layout whose letters are not Latin reaches the
 *   shortcuts by the key's place.
 */
import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';
import type { ToolbarConfig } from '../RichTextEditor.types';

const setup = (value = '', toolbar?: ToolbarConfig, maxLength?: number) => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} toolbar={toolbar} maxLength={maxLength} />);
  const lastEmitted = (): string => onChange.mock.calls.at(-1)?.[0] ?? '';
  return { ...view, editor: view.getByTestId('editor-content'), onChange, lastEmitted };
};

const select = (start: Node, startOffset: number, end: Node = start, endOffset = startOffset) => {
  const range = document.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const textOf = (element: Element | null): Text => {
  const node = element?.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) throw new Error('no text node');
  return node as Text;
};

// What the browser's own editing (a merge, a paste) left in the editor.
const browserLeaves = (editor: HTMLElement, html: string) => {
  editor.innerHTML = html;
};

const spanIn = (root: HTMLElement): Element | null => root.querySelector('span');

afterEach(() => {
  window.getSelection()?.removeAllRanges();
});

describe('Given a span the browser left after a merge or a paste', () => {
  it('then the input emits the text without it and the DOM keeps only a bare span', () => {
    const { editor, lastEmitted } = setup('<p>ab</p>');
    browserLeaves(editor, '<p>ab<span style="font-size: 16px">cd</span></p>');

    fireEvent.input(editor);

    expect(lastEmitted()).toBe('<p>abcd</p>');
    expect(editor.innerHTML).toBe('<p>ab<span>cd</span></p>');
  });

  it('then no node moves in the editor, so the caret and the undo history keep their places', () => {
    const { editor } = setup('<p>ab</p>');
    browserLeaves(editor, '<p>ab<span style="color: red">cd<em>ef</em></span>gh</p>');
    const span = spanIn(editor) as HTMLElement;
    const cd = textOf(span);
    select(cd, 1);

    fireEvent.input(editor);

    expect(spanIn(editor)).toBe(span);
    expect(cd.parentNode).toBe(span);
    expect(window.getSelection()?.anchorNode).toBe(cd);
    expect(window.getSelection()?.anchorOffset).toBe(1);
  });

  it('then nested spans are all unwrapped in the value, their formats kept', () => {
    const { editor, lastEmitted } = setup('<p>a</p>');
    browserLeaves(editor, '<p><span style="color: red">a<span style="font-weight: 700"><strong>b</strong></span></span></p>');

    fireEvent.input(editor);

    expect(lastEmitted()).toBe('<p>a<strong>b</strong></p>');
  });

  it('then a span that still carries a class is kept, without its style', () => {
    const { editor, lastEmitted } = setup('<p>a</p>');
    browserLeaves(editor, '<p>a<span class="mention" style="color: red">b</span></p>');

    fireEvent.input(editor);

    expect(lastEmitted()).toBe('<p>a<span class="mention">b</span></p>');
  });

  it('then a style the browser put on a format or a block goes too, in the DOM and the value', () => {
    const { editor, lastEmitted } = setup('<p>a</p>');
    browserLeaves(
      editor,
      '<p style="color: red">a<em style="font-size: 1rem; letter-spacing: 0.00938em;">b</em><strong style="color: red">c</strong></p>',
    );

    fireEvent.input(editor);

    expect(editor.innerHTML).toBe('<p>a<em>b</em><strong>c</strong></p>');
    expect(lastEmitted()).toBe('<p>a<em>b</em><strong>c</strong></p>');
  });

  it("then an image keeps the sizing the editor's image button gave it", () => {
    const { editor, lastEmitted } = setup('<p>a</p>');
    browserLeaves(editor, '<p>a<img src="https://example.com/a.png" style="max-width: 100%; height: auto;"></p>');

    fireEvent.input(editor);

    expect(lastEmitted()).toContain('style="max-width: 100%; height: auto;"');
  });

  it('then the limit counts the text of the cleaned value: at the limit it is kept', () => {
    const { editor, lastEmitted } = setup('<p>ab</p>', undefined, 4);
    browserLeaves(editor, '<p>ab<span style="font-size: 16px">cd</span></p>');

    fireEvent.input(editor);

    expect(lastEmitted()).toBe('<p>abcd</p>');
  });

  it('then past the limit the last accepted content comes back', () => {
    const { editor, onChange } = setup('<p>ab</p>', undefined, 3);
    browserLeaves(editor, '<p>ab<span style="font-size: 16px">cd</span></p>');

    fireEvent.input(editor);

    expect(onChange).not.toHaveBeenCalled();
    expect(editor.innerHTML).toBe('<p>ab</p>');
  });

  it('then the DOM keeps its style while an IME composes, the value is clean, and the next input strips it', () => {
    const { editor, lastEmitted } = setup('<p>ab</p>');
    browserLeaves(editor, '<p>ab<span style="color: red">cd</span></p>');

    fireEvent.input(editor, { isComposing: true });
    expect(editor.querySelector('span')?.getAttribute('style')).toBe('color: red');
    expect(lastEmitted()).toBe('<p>abcd</p>');

    fireEvent.input(editor);
    expect(editor.innerHTML).toBe('<p>ab<span>cd</span></p>');
    expect(lastEmitted()).toBe('<p>abcd</p>');
  });
});

describe('Given Ctrl/Cmd+U', () => {
  it('then it underlines the selection through the editor and the Underline button shows it', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p>abc</p>');
    select(textOf(editor.querySelector('p')), 0, textOf(editor.querySelector('p')), 3);

    const notPrevented = fireEvent.keyDown(editor, { key: 'u', ctrlKey: true });

    expect(notPrevented).toBe(false);
    expect(lastEmitted()).toBe('<p><u>abc</u></p>');
    expect(getByTestId('toolbar-underline').getAttribute('aria-pressed')).toBe('true');
  });

  it('then Cmd+U does the same', () => {
    const { editor, lastEmitted } = setup('<p>abc</p>');
    select(textOf(editor.querySelector('p')), 0, textOf(editor.querySelector('p')), 3);

    expect(fireEvent.keyDown(editor, { key: 'U', metaKey: true })).toBe(false);
    expect(lastEmitted()).toBe('<p><u>abc</u></p>');
  });
});

describe('Given a layout whose letters are not Latin', () => {
  it('then Ctrl plus the key in the B place is bold', () => {
    const { editor, lastEmitted } = setup('<p>abc</p>');
    select(textOf(editor.querySelector('p')), 0, textOf(editor.querySelector('p')), 3);

    expect(fireEvent.keyDown(editor, { key: 'и', code: 'KeyB', ctrlKey: true })).toBe(false);
    expect(lastEmitted()).toBe('<p><strong>abc</strong></p>');
  });

  it('then a Latin letter is read by what it types, not by its place', () => {
    const { editor, onChange } = setup('<p>abc</p>');
    select(textOf(editor.querySelector('p')), 0, textOf(editor.querySelector('p')), 3);

    // Dvorak: the key in the B place types `x`.
    expect(fireEvent.keyDown(editor, { key: 'x', code: 'KeyB', ctrlKey: true })).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Given a host that turned a format off in the toolbar', () => {
  it.each([
    ['underline', 'u'],
    ['bold', 'b'],
    ['italic', 'i'],
  ] as const)('then the %s shortcut is swallowed and changes nothing', (format, key) => {
    const { editor, onChange } = setup('<p>abc</p>', { [format]: false });
    select(textOf(editor.querySelector('p')), 0, textOf(editor.querySelector('p')), 3);

    const notPrevented = fireEvent.keyDown(editor, { key, ctrlKey: true });

    expect(notPrevented).toBe(false);
    expect(editor.innerHTML).toBe('<p>abc</p>');
    expect(onChange).not.toHaveBeenCalled();
  });
});
