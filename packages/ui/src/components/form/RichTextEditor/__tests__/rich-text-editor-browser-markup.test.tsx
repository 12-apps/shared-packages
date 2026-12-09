/**
 * WHAT THE BROWSER DOES BEHIND THE EDITOR'S BACK (FUT-6539).
 *
 * - Typing over a selection across two blocks makes Chromium wrap the moved
 *   text in `<span style="…">`; a paste of styled html does the same. The
 *   editor makes no span of its own, so every span is unwrapped after input.
 * - Ctrl/Cmd+U was left to the browser, which underlines past the format
 *   history, and a shortcut whose toolbar button the host turned off still
 *   applied its format.
 */
import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';
import type { ToolbarConfig } from '../RichTextEditor.types';

const setup = (value = '', toolbar?: ToolbarConfig) => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} toolbar={toolbar} />);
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
  it('then the input emits the text without it and the DOM holds no span', () => {
    const { editor, lastEmitted } = setup('<p>ab</p>');
    browserLeaves(editor, '<p>ab<span style="font-size: 16px">cd</span></p>');

    fireEvent.input(editor);

    expect(lastEmitted()).toBe('<p>abcd</p>');
    expect(editor.innerHTML).toBe('<p>abcd</p>');
  });

  it('then a caret inside the span\'s text is still inside that text after the input', () => {
    const { editor } = setup('<p>ab</p>');
    browserLeaves(editor, '<p>ab<span style="font-size: 16px">cd</span></p>');
    const cd = textOf(spanIn(editor));
    select(cd, 1);

    fireEvent.input(editor);

    const selection = window.getSelection();
    expect(selection?.anchorNode).toBe(cd);
    expect(selection?.anchorOffset).toBe(1);
    expect(cd.parentNode).toBe(editor.querySelector('p'));
  });

  it('then a selection counted in the span\'s own children is recounted in its parent', () => {
    const { editor } = setup('<p>ab</p>');
    browserLeaves(editor, '<p>ab<span style="color: red">cd<em>ef</em></span>gh</p>');
    const p = editor.querySelector('p') as HTMLElement;
    const span = editor.querySelector('span') as HTMLElement;
    // From between `cd` and `<em>` inside the span to after the span in the paragraph.
    select(span, 1, p, 2);

    fireEvent.input(editor);

    const selection = window.getSelection();
    expect(p.innerHTML).toBe('abcd<em>ef</em>gh');
    expect(selection?.anchorNode).toBe(p);
    expect(selection?.anchorOffset).toBe(2);
    expect(selection?.focusNode).toBe(p);
    expect(selection?.focusOffset).toBe(3);
    expect(selection?.toString()).toBe('ef');
  });

  it('then nested spans are all unwrapped, their formats kept', () => {
    const { editor, lastEmitted } = setup('<p>a</p>');
    browserLeaves(editor, '<p><span style="color: red">a<span style="font-weight: 700"><strong>b</strong></span></span></p>');

    fireEvent.input(editor);

    expect(lastEmitted()).toBe('<p>a<strong>b</strong></p>');
  });

  it('then nothing is unwrapped while an IME composes, and the next input does it', () => {
    const { editor, lastEmitted } = setup('<p>ab</p>');
    browserLeaves(editor, '<p>ab<span style="color: red">cd</span></p>');

    fireEvent.input(editor, { isComposing: true });
    expect(editor.querySelector('span')).not.toBeNull();

    fireEvent.input(editor);
    expect(editor.innerHTML).toBe('<p>abcd</p>');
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
