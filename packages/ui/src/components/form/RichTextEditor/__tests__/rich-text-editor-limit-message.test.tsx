/**
 * AN INPUT PAST `maxLength` IS REFUSED, AND SAYS SO (FUT-6540).
 *
 * The editor used to undo such an input after the fact, with an innerHTML
 * rewrite that lost the caret and said nothing. Now a measurable input is
 * refused in `beforeinput`, before the DOM changes; the counter row shows the
 * limit words and a polite live region reads them once per burst. An input
 * that cannot be refused there is put back with the caret at its text offset.
 * A value already over the limit can still be shortened and formatted.
 *
 * jsdom has no keyboard: a refused input is a cancellable `beforeinput` the
 * test dispatches itself, and an accepted one is the DOM edit the browser
 * would make, followed by `input`.
 */
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const LIMIT_WORDS = 'Character limit reached';

const setup = (value: string, maxLength: number) => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} maxLength={maxLength} onChange={onChange} />);
  const editor = view.getByTestId('editor-content');
  const status = view.getByRole('status');
  const words = () => view.queryByTestId('editor-limit-reached');
  return { ...view, editor, status, words, onChange };
};

const firstText = (editor: HTMLElement): Text => {
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const node = walker.nextNode();
  if (!node) throw new Error('no text');
  return node as Text;
};

const select = (node: Node, start: number, end = start) => {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const caret = () => {
  const range = window.getSelection()?.getRangeAt(0);
  return { node: range?.startContainer, offset: range?.startOffset, collapsed: range?.collapsed };
};

// What the browser fires before it inserts `data` (or pastes `pasted`).
const beforeInput = (
  editor: HTMLElement,
  init: { inputType: string; data?: string; pasted?: string; cancelable?: boolean },
): InputEvent => {
  const event = new InputEvent('beforeinput', {
    bubbles: true,
    cancelable: init.cancelable ?? true,
    inputType: init.inputType,
    data: init.data ?? null,
  });
  if (init.pasted !== undefined) {
    const pasted = init.pasted;
    Object.defineProperty(event, 'dataTransfer', {
      value: { getData: (type: string) => (type === 'text/plain' ? pasted : '') },
    });
  }
  // A native listener's state update: `act` lets React render it.
  act(() => {
    editor.dispatchEvent(event);
  });
  return event;
};

// An accepted edit: the browser deletes the character before the caret.
const backspaceAtEnd = (editor: HTMLElement) => {
  const text = firstText(editor);
  text.deleteData(text.length - 1, 1);
  select(text, text.length);
  fireEvent.input(editor);
};

afterEach(() => {
  window.getSelection()?.removeAllRanges();
});

describe('Given the text at maxLength', () => {
  it('then one more character is prevented, the DOM and the caret stay, and the limit is said', () => {
    const { editor, status, words } = setup('<p>abcde</p>', 5);
    const text = firstText(editor);
    select(text, 2);

    const event = beforeInput(editor, { inputType: 'insertText', data: 'Z' });

    expect(event.defaultPrevented).toBe(true);
    expect(editor.innerHTML).toBe('<p>abcde</p>');
    expect(caret()).toEqual({ node: text, offset: 2, collapsed: true });
    expect(words()?.textContent).toBe(LIMIT_WORDS);
    expect(status.textContent).toBe(LIMIT_WORDS);
  });

  it('then a paste is refused whole, not cut to fit', () => {
    const { editor, words } = setup('<p>abc</p>', 5);
    select(firstText(editor), 3);

    const event = beforeInput(editor, { inputType: 'insertFromPaste', pasted: 'xyz' });

    expect(event.defaultPrevented).toBe(true);
    expect(editor.textContent).toBe('abc');
    expect(words()?.textContent).toBe(LIMIT_WORDS);
  });

  it('then a paste over a selection as long as it is accepted', () => {
    const { editor, words } = setup('<p>abcde</p>', 5);
    select(firstText(editor), 1, 4);

    const event = beforeInput(editor, { inputType: 'insertFromPaste', pasted: 'xyz' });

    expect(event.defaultPrevented).toBe(false);
    expect(words()).toBeNull();
  });

  it('then a new paragraph, which adds no character, is not prevented', () => {
    const { editor } = setup('<p>abcde</p>', 5);
    select(firstText(editor), 5);

    expect(beforeInput(editor, { inputType: 'insertParagraph' }).defaultPrevented).toBe(false);
  });

  it('then a second refusal does not set the live region again, and an accepted input clears both', () => {
    const { editor, status, words } = setup('<p>abcde</p>', 5);
    select(firstText(editor), 5);
    beforeInput(editor, { inputType: 'insertText', data: 'Z' });

    const mutations: MutationRecord[] = [];
    const observer = new MutationObserver((records) => mutations.push(...records));
    observer.observe(status, { childList: true, characterData: true, subtree: true });
    beforeInput(editor, { inputType: 'insertText', data: 'Y' });
    mutations.push(...observer.takeRecords());
    observer.disconnect();

    expect(mutations).toHaveLength(0);
    expect(status.textContent).toBe(LIMIT_WORDS);

    backspaceAtEnd(editor);

    expect(editor.textContent).toBe('abcd');
    expect(words()).toBeNull();
    expect(status.textContent).toBe('');
  });
});

describe('Given an input beforeinput could not cancel', () => {
  it('then the content is put back and the caret returns to its text offset', () => {
    const { editor, onChange, words, status } = setup('<p>abcde</p>', 5);
    const before = firstText(editor);
    select(before, 2);
    beforeInput(editor, { inputType: 'insertReplacementText', cancelable: false });

    before.insertData(2, 'Z');
    select(before, 3);
    fireEvent.input(editor);

    expect(editor.innerHTML).toBe('<p>abcde</p>');
    expect(caret()).toEqual({ node: firstText(editor), offset: 2, collapsed: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(words()?.textContent).toBe(LIMIT_WORDS);
    expect(status.textContent).toBe(LIMIT_WORDS);
  });

  it('then with no beforeinput at all the caret goes back by what the input added', () => {
    const { editor } = setup('<p>abcde</p>', 5);
    const before = firstText(editor);

    before.insertData(1, 'XY');
    select(before, 3);
    fireEvent.input(editor);

    expect(editor.textContent).toBe('abcde');
    expect(caret()).toEqual({ node: firstText(editor), offset: 1, collapsed: true });
  });
});

describe('Given a value already longer than maxLength', () => {
  it('then deleting one character is accepted and emitted', () => {
    const { editor, onChange } = setup('<p>abcdefg</p>', 5);

    backspaceAtEnd(editor);

    expect(editor.textContent).toBe('abcdef');
    expect(onChange).toHaveBeenCalledWith('<p>abcdef</p>');
  });

  it('then Bold on a selection is accepted and emitted', () => {
    const { editor, onChange, getByTestId } = setup('<p>abcdefg</p>', 5);
    select(firstText(editor), 0, 2);

    fireEvent.click(getByTestId('toolbar-bold'));

    expect(onChange).toHaveBeenLastCalledWith('<p><strong>ab</strong>cdefg</p>');
  });

  it('then one more character is still refused', () => {
    const { editor, words } = setup('<p>abcdefg</p>', 5);
    select(firstText(editor), 7);

    expect(beforeInput(editor, { inputType: 'insertText', data: 'Z' }).defaultPrevented).toBe(true);
    expect(words()?.textContent).toBe(LIMIT_WORDS);
  });
});

describe('Given a multi-line paste', () => {
  // The browser makes each line break a `<p>` or a `<br>`, which the counter
  // does not count: neither does the measure of the paste.
  it.each(['12345\n67890', '12345\n\n6789', '12345\r\n67890', '12345\r67890'])(
    'then %j that fits is not prevented and nothing is said',
    (pasted) => {
      const { editor, words } = setup('<p>abcdefghij</p>', 20);
      select(firstText(editor), 10);

      expect(beforeInput(editor, { inputType: 'insertFromPaste', pasted }).defaultPrevented).toBe(false);
      expect(words()).toBeNull();
    },
  );

  it('then a drop of lines that fits is not prevented', () => {
    const { editor } = setup('<p>abcdefghij</p>', 20);
    select(firstText(editor), 10);

    expect(beforeInput(editor, { inputType: 'insertFromDrop', pasted: '12345\n67890' }).defaultPrevented).toBe(false);
  });

  it('then lines whose characters do exceed the limit are refused whole', () => {
    const { editor, words } = setup('<p>abcdefghij</p>', 20);
    select(firstText(editor), 10);

    const event = beforeInput(editor, { inputType: 'insertFromPaste', pasted: '12345\n678901' });

    expect(event.defaultPrevented).toBe(true);
    expect(editor.textContent).toBe('abcdefghij');
    expect(words()?.textContent).toBe(LIMIT_WORDS);
  });
});

describe('Given the limit words on screen', () => {
  it('then a new maxLength clears them and the live region', async () => {
    const onChange = vi.fn();
    const { getByTestId, queryByTestId, getByRole, rerender } = render(
      <RichTextEditor value="<p>abcde</p>" maxLength={5} onChange={onChange} />,
    );
    const editor = getByTestId('editor-content');
    select(firstText(editor), 5);
    beforeInput(editor, { inputType: 'insertText', data: 'Z' });
    expect(queryByTestId('editor-limit-reached')?.textContent).toBe(LIMIT_WORDS);

    rerender(<RichTextEditor value="<p>abcde</p>" maxLength={10} onChange={onChange} />);

    await waitFor(() => expect(queryByTestId('editor-limit-reached')).toBeNull());
    expect(getByRole('status').textContent).toBe('');
  });

  it('then a host pack without limitReached still shows the en-US words', () => {
    const { getByTestId, queryByTestId, getByRole } = render(
      <RichTextEditor value="<p>abcde</p>" maxLength={5} labels={{ bold: 'Negrito' }} />,
    );
    const editor = getByTestId('editor-content');
    select(firstText(editor), 5);
    beforeInput(editor, { inputType: 'insertText', data: 'Z' });

    expect(queryByTestId('editor-limit-reached')?.textContent).toBe(LIMIT_WORDS);
    expect(getByRole('status').textContent).toBe(LIMIT_WORDS);
  });
});

describe('Given the limit words appearing and going', () => {
  it('then at rest the counter group holds the counter alone, with no hidden copy of the words', () => {
    const { getByTestId } = setup('<p>abcde</p>', 5);
    const group = getByTestId('editor-limit-group');

    expect(group.textContent).toBe('5/5');
    expect(group.children).toHaveLength(1);
  });

  it('then they are drawn out of flow on the counter, unhittable, with the live region as the voice', () => {
    const { editor, words, getByTestId } = setup('<p>abcde</p>', 5);
    select(firstText(editor), 5);
    beforeInput(editor, { inputType: 'insertText', data: 'Z' });

    const shown = words();
    expect(getByTestId('editor-limit-group').contains(shown)).toBe(true);
    expect(getComputedStyle(shown as HTMLElement).position).toBe('absolute');
    expect(getComputedStyle(shown as HTMLElement).pointerEvents).toBe('none');
    expect(shown?.getAttribute('aria-hidden')).toBe('true');
    // jsdom lays nothing out, so no row has room: the words are not drawn.
    expect(shown?.getAttribute('data-placement')).toBe('hidden');
    expect(getComputedStyle(shown as HTMLElement).visibility).toBe('hidden');
  });

  it('then with no room for the words the live region still announces the limit', () => {
    const { editor, words, getByRole } = setup('<p>abcde</p>', 5);
    select(firstText(editor), 5);
    beforeInput(editor, { inputType: 'insertText', data: 'Z' });

    expect(words()?.getAttribute('data-placement')).toBe('hidden');
    expect(getByRole('status').textContent).toBe(LIMIT_WORDS);
  });
});

describe('Given a caret recorded by a beforeinput that brought no input', () => {
  it('then a later input with no beforeinput does not restore the caret to it', async () => {
    const { editor } = setup('<p>abcde</p>', 5);
    const before = firstText(editor);
    // A Backspace at the start: the browser fires beforeinput, then no input.
    select(before, 0);
    beforeInput(editor, { inputType: 'deleteContentBackward' });
    // The task ends with no input.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    // An `execCommand` past the limit: no beforeinput, then the input.
    before.insertData(3, 'XY');
    select(before, 5);
    fireEvent.input(editor);

    expect(editor.textContent).toBe('abcde');
    expect(caret()).toEqual({ node: firstText(editor), offset: 3, collapsed: true });
  });
});

describe('Given maxLength 0', () => {
  it('then the toolbar renders no stray 0', async () => {
    const { getByTestId, queryByTestId } = render(<RichTextEditor value="<p>abc</p>" maxLength={0} />);

    expect(getByTestId('editor-toolbar').textContent).not.toContain('0');
    await waitFor(() => expect(queryByTestId('editor-counter')).toBeNull());
  });
});

describe('Given text under maxLength', () => {
  it('then a character that fits is not prevented and nothing is said', () => {
    const { editor, words, status } = setup('<p>abcd</p>', 5);
    select(firstText(editor), 4);

    expect(beforeInput(editor, { inputType: 'insertText', data: 'e' }).defaultPrevented).toBe(false);
    expect(words()).toBeNull();
    expect(status.textContent).toBe('');
  });
});
