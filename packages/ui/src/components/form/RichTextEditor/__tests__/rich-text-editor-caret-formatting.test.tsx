/**
 * FORMATTING FROM AN EMPTY CARET (FUT-6420).
 *
 * jsdom has no keyboard, so a keystroke is modelled the way the browser does it:
 * the character lands in the text node under the caret, the caret moves past it,
 * then `input` fires. Each case names the defect it pins.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const queryIn = (root: ParentNode, selector: string) => root.querySelector(selector);
const queryAllIn = (root: ParentNode, selector: string) => root.querySelectorAll(selector);

const ZERO_WIDTH_SPACE = '​';

const setup = (value = '') => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} />);
  const editor = view.getByTestId('editor-content');
  const lastEmitted = (): string => onChange.mock.calls.at(-1)?.[0] ?? '';
  return { ...view, editor, onChange, lastEmitted };
};

const placeCaret = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const selectAllOf = (node: Node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const keystroke = (editor: HTMLElement, text: string) => {
  const range = window.getSelection()?.getRangeAt(0);
  if (!range) throw new Error('no caret');
  const { startContainer, startOffset } = range;
  if (startContainer.nodeType === Node.TEXT_NODE) {
    (startContainer as Text).insertData(startOffset, text);
    placeCaret(startContainer, startOffset + text.length);
  } else {
    const node = document.createTextNode(text);
    startContainer.insertBefore(node, startContainer.childNodes[startOffset] ?? null);
    placeCaret(node, text.length);
  }
  fireEvent.input(editor);
};

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
});

describe('Given an empty caret, when bold is switched on from the toolbar', () => {
  it('then the next typed text is bold and the saved html carries no placeholder', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'abc');

    expect(editor.innerHTML).toBe(`<strong>${ZERO_WIDTH_SPACE}abc</strong>`);
    expect(lastEmitted()).toBe('<strong>abc</strong>');
  });

  it('then italic does the same with em', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-italic'));
    keystroke(editor, 'abc');

    expect(lastEmitted()).toBe('<em>abc</em>');
  });

  it('then switching it on and straight off again leaves nothing behind', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-bold'));
    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'abc');

    expect(lastEmitted()).toBe('abc');
  });

  it('then switching it off after typing sends the next text outside the bold', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'abc');
    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'def');

    expect(lastEmitted()).toBe('<strong>abc</strong>def');
  });

  it('then turning bold off inside bold and italic keeps the italic running', () => {
    const { editor, getByTestId, lastEmitted } = setup('<strong><em>ab</em></strong>');
    const text = queryIn(editor, 'em')?.firstChild as Text;
    placeCaret(text, 2);

    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'cd');

    expect(lastEmitted()).toBe('<strong><em>ab</em></strong><em>cd</em>');
  });
});

describe('Given an empty caret, when the link button is used', () => {
  it('then the address becomes a link of its own and typing carries on after it', () => {
    vi.spyOn(window, 'prompt').mockReturnValue('example.com');
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-link'));
    keystroke(editor, ' fim');

    const link = queryIn(editor, 'a');
    expect(link?.getAttribute('href')).toBe('https://example.com');
    expect(link?.textContent).toBe('example.com');
    expect(lastEmitted()).toContain('</a> fim');
    expect(lastEmitted()).not.toContain('example.com fim');
  });
});

describe('Given a bold line followed by Enter, when the list button is used', () => {
  const afterEnter = '<strong>Linha</strong><div><strong><br></strong></div>';

  it('then the list is not placed inside the strong', () => {
    const { editor, getByTestId } = setup(afterEnter);
    placeCaret(queryIn(editor, ':scope > div strong') as Node, 0);

    fireEvent.click(getByTestId('toolbar-unorderedList'));

    expect(queryAllIn(editor, 'strong ul')).toHaveLength(0);
    expect(queryAllIn(editor, 'strong > li, em > li, a > li')).toHaveLength(0);
    expect(queryAllIn(editor, 'ul > li')).toHaveLength(1);
  });

  it('then the saved html is a plain list and the bold line is untouched', () => {
    const { editor, getByTestId, lastEmitted } = setup(afterEnter);
    placeCaret(queryIn(editor, ':scope > div strong') as Node, 0);

    fireEvent.click(getByTestId('toolbar-unorderedList'));

    expect(lastEmitted()).toBe('<strong>Linha</strong><div><ul><li></li></ul></div>');
  });

  it('then the caret is in the item and its text keeps the bold the line had', () => {
    const { editor, getByTestId, lastEmitted } = setup(afterEnter);
    placeCaret(queryIn(editor, ':scope > div strong') as Node, 0);

    fireEvent.click(getByTestId('toolbar-unorderedList'));
    expect(queryIn(editor, 'li')?.contains(window.getSelection()?.anchorNode ?? null)).toBe(true);
    keystroke(editor, 'item');

    expect(lastEmitted()).toBe('<strong>Linha</strong><div><ul><li><strong>item</strong></li></ul></div>');
  });

  it('then text after the caret in the same bold run stays after the list', () => {
    const { editor, getByTestId, lastEmitted } = setup('<strong>abcd</strong>');
    placeCaret(queryIn(editor, 'strong')?.firstChild as Text, 2);

    fireEvent.click(getByTestId('toolbar-orderedList'));

    expect(queryAllIn(editor, 'strong ol')).toHaveLength(0);
    expect(lastEmitted()).toBe('<strong>ab</strong><ol><li></li></ol><strong>cd</strong>');
  });
});

describe('Given an empty caret, when the list button is used', () => {
  it('then the item is empty, with the caret in it, and the placeholder text is gone', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-unorderedList'));

    const item = queryIn(editor, 'ul > li');
    expect(item?.textContent?.replace(ZERO_WIDTH_SPACE, '')).toBe('');
    expect(editor.textContent).not.toContain('List item');
    expect(item?.contains(window.getSelection()?.anchorNode ?? null)).toBe(true);
    // An item with no text yet is an empty value (FUT-6539): the host
    // receives '' until something is typed in it.
    expect(lastEmitted()).toBe('');
  });

  it('then typing fills the item', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-orderedList'));
    keystroke(editor, 'um');

    expect(lastEmitted()).toBe('<ol><li>um</li></ol>');
  });

  it('then the caller-supplied item label is no longer inserted either', () => {
    render(<RichTextEditor value="" labels={{ listItem: 'Item da lista' }} />);
    placeCaret(screen.getByTestId('editor-content'), 0);

    fireEvent.click(screen.getByTestId('toolbar-unorderedList'));

    expect(screen.getByTestId('editor-content').textContent).not.toContain('Item da lista');
  });
});

describe('Given the keyboard shortcuts', () => {
  it('then Ctrl+B is taken over and behaves like the toolbar bold', () => {
    const { editor, lastEmitted } = setup();
    placeCaret(editor, 0);

    const notPrevented = fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });
    keystroke(editor, 'Novo destaque');

    expect(notPrevented).toBe(false);
    expect(lastEmitted()).toBe('<strong>Novo destaque</strong>');
  });

  it('then Cmd+I does the same with italic, in either letter case', () => {
    const { editor, lastEmitted } = setup();
    placeCaret(editor, 0);

    const notPrevented = fireEvent.keyDown(editor, { key: 'I', metaKey: true });
    keystroke(editor, 'abc');

    expect(notPrevented).toBe(false);
    expect(lastEmitted()).toBe('<em>abc</em>');
  });

  it('then Ctrl+B with a selection wraps it as the toolbar does', () => {
    const { editor, lastEmitted } = setup('abc');
    selectAllOf(editor);

    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });

    expect(lastEmitted()).toBe('<strong>abc</strong>');
  });

  it('then other keys, and Ctrl with other letters, are left alone', () => {
    const { editor } = setup();
    placeCaret(editor, 0);

    expect(fireEvent.keyDown(editor, { key: 'a' })).toBe(true);
    expect(fireEvent.keyDown(editor, { key: 'z', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(editor, { key: 'b', ctrlKey: true, shiftKey: true })).toBe(true);
  });
});

describe('Given a narrow screen, the toolbar', () => {
  it('then wraps its buttons onto a second row instead of overflowing', () => {
    const { getByTestId } = setup();

    expect(getComputedStyle(getByTestId('editor-toolbar')).flexWrap).toBe('wrap');
  });
});

describe('Given the placeholder character, the length limit', () => {
  it('then does not count it', () => {
    const onChange = vi.fn();
    render(<RichTextEditor value="" onChange={onChange} maxLength={3} />);
    const editor = screen.getByTestId('editor-content');
    placeCaret(editor, 0);

    fireEvent.click(screen.getByTestId('toolbar-bold'));
    keystroke(editor, 'abc');

    expect(screen.getByTestId('editor-counter').textContent).toBe('3/3');
    expect(getComputedStyle(screen.getByTestId('editor-counter')).color).toBe('rgb(211, 47, 47)');
    expect(onChange).toHaveBeenLastCalledWith('<strong>abc</strong>');
  });
});
