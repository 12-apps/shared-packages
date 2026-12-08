/**
 * FUT-6420, round 1 of the review: a list inside a `<p>` document, and the
 * invisible caret character getting in the way of Backspace, the arrows and the
 * empty hint. jsdom has no keyboard, so a key is modelled as the browser does it:
 * keydown first (the handler may change the DOM), then, unless the handler
 * cancelled it, the native effect on the caret as it stands afterwards.
 */
import { act, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const ZERO_WIDTH_SPACE = '​';

const queryIn = (root: ParentNode, selector: string) => root.querySelector(selector);
const queryAllIn = (root: ParentNode, selector: string) => root.querySelectorAll(selector);
const emptyHint = (element: HTMLElement) => element.getAttribute('data-empty');
const selectText = (node: Node, start: number, end: number) => {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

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

// The browser's Backspace: one character before the caret, whichever text node
// holds it.
const nativeBackspace = (editor: HTMLElement) => {
  const range = window.getSelection()?.getRangeAt(0);
  if (!range) return;
  const { startContainer, startOffset } = range;
  const beforeCaret = startContainer.nodeType === Node.TEXT_NODE ? startContainer : startContainer.childNodes[startOffset - 1];
  if (beforeCaret?.nodeType !== Node.TEXT_NODE) return;
  const text = beforeCaret as Text;
  const offset = startContainer === text ? startOffset : text.length;
  if (offset === 0) return;
  text.deleteData(offset - 1, 1);
  placeCaret(text, offset - 1);
  fireEvent.input(editor);
};

const backspace = (editor: HTMLElement) => {
  if (fireEvent.keyDown(editor, { key: 'Backspace' })) nativeBackspace(editor);
};

// The caret's place among the characters a person sees.
const visibleOffset = (editor: HTMLElement): number => {
  const range = window.getSelection()!.getRangeAt(0);
  const before = document.createRange();
  before.selectNodeContents(editor);
  before.setEnd(range.startContainer, range.startOffset);
  return before.toString().split(ZERO_WIDTH_SPACE).join('').length;
};

const selectionChanged = () => act(() => void document.dispatchEvent(new Event('selectionchange')));

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
});

describe('Given a document of <p> paragraphs, when the list button is used', () => {
  it('then after a bold paragraph the list is a block of its own and the item takes the typing', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p><strong>Linha</strong></p>');
    placeCaret(queryIn(editor, 'strong')!.firstChild!, 5);

    fireEvent.click(getByTestId('toolbar-unorderedList'));

    expect(queryAllIn(editor, 'p ul, p ol')).toHaveLength(0);
    expect(lastEmitted()).toBe('<p><strong>Linha</strong></p><ul><li></li></ul>');
    expect(queryIn(editor, 'li')?.contains(window.getSelection()!.anchorNode ?? null)).toBe(true);

    keystroke(editor, 'item');

    expect(lastEmitted()).toBe('<p><strong>Linha</strong></p><ul><li><strong>item</strong></li></ul>');
    expect(queryIn(editor, 'li')?.contains(window.getSelection()!.anchorNode ?? null)).toBe(true);
  });

  it('then after a plain paragraph the item is typed in the list, not at the document start', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p>Linha</p>');
    placeCaret(queryIn(editor, 'p')!.firstChild!, 5);

    fireEvent.click(getByTestId('toolbar-unorderedList'));
    keystroke(editor, 'item');

    expect(lastEmitted()).toBe('<p>Linha</p><ul><li>item</li></ul>');
  });

  it('then the second of two paragraphs keeps the first and the numbered list follows it', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p>Um</p><p>Dois</p>');
    placeCaret(queryAllIn(editor, 'p')[1]!.firstChild!, 4);

    fireEvent.click(getByTestId('toolbar-orderedList'));
    keystroke(editor, 'x');

    expect(lastEmitted()).toBe('<p>Um</p><p>Dois</p><ol><li>x</li></ol>');
  });

  it('then in the middle of a paragraph the text after the caret goes in a paragraph after the list', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p>abcd</p>');
    placeCaret(queryIn(editor, 'p')!.firstChild!, 2);

    fireEvent.click(getByTestId('toolbar-unorderedList'));

    expect(lastEmitted()).toBe('<p>ab</p><ul><li></li></ul><p>cd</p>');
  });

  it('then on an empty line the line becomes the list, with the caret in the item', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p>A</p><p><br></p>');
    placeCaret(queryAllIn(editor, 'p')[1]!, 0);

    fireEvent.click(getByTestId('toolbar-unorderedList'));
    expect(lastEmitted()).toBe('<p>A</p><ul><li></li></ul>');
    keystroke(editor, 'item');

    expect(lastEmitted()).toBe('<p>A</p><ul><li>item</li></ul>');
  });

  it('then on a lone empty line the list stands alone', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p><br></p>');
    placeCaret(queryIn(editor, 'p')!, 0);

    fireEvent.click(getByTestId('toolbar-orderedList'));
    keystroke(editor, 'um');

    expect(lastEmitted()).toBe('<ol><li>um</li></ol>');
  });
});

describe('Given a placeholder after a toggle, Backspace', () => {
  it('then deletes the character before it, as without the toggle', () => {
    const { editor, getByTestId, lastEmitted } = setup('ab ');
    placeCaret(editor.firstChild!, 3);

    fireEvent.click(getByTestId('toolbar-bold'));
    backspace(editor);

    expect(editor.textContent).toBe('ab');
    expect(lastEmitted()).toBe('ab');
  });

  it('then twice removes two characters and the next typing starts clean', () => {
    const { editor, getByTestId, lastEmitted } = setup('ab');
    placeCaret(editor.firstChild!, 2);

    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });
    backspace(editor);
    backspace(editor);
    keystroke(editor, 'xy');

    expect(lastEmitted()).toBe('xy');
    expect(queryAllIn(getByTestId('editor-content'), 'strong')).toHaveLength(0);
  });

  it('then Delete drops the placeholder too and leaves the key to the browser', () => {
    const { editor, getByTestId } = setup('ab');
    placeCaret(editor.firstChild!, 1);

    fireEvent.click(getByTestId('toolbar-italic'));
    const notCancelled = fireEvent.keyDown(editor, { key: 'Delete' });

    expect(notCancelled).toBe(true);
    expect(editor.innerHTML).toBe('ab');
  });
});

describe('Given a placeholder, the arrow keys', () => {
  it('then leave from the same visible spot with the placeholder gone', () => {
    const { editor, getByTestId } = setup('ab');
    placeCaret(editor.firstChild!, 2);

    fireEvent.click(getByTestId('toolbar-bold'));
    expect(editor.textContent).toContain(ZERO_WIDTH_SPACE);
    const notCancelled = fireEvent.keyDown(editor, { key: 'ArrowLeft' });

    expect(notCancelled).toBe(true);
    expect(editor.textContent).toBe('ab');
    expect(visibleOffset(editor)).toBe(2);
  });

  it('then cost no extra press over bold text typed after a toggle', () => {
    const { editor, getByTestId } = setup('ab');
    placeCaret(editor.firstChild!, 2);

    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'cd');
    const typed = queryIn(editor, 'strong')!.firstChild as Text;
    placeCaret(typed, 1);
    fireEvent.keyDown(editor, { key: 'ArrowLeft' });

    // The caret crosses the placeholder; the typed text is never rewritten.
    expect(editor.innerHTML).toBe(`ab<strong>${ZERO_WIDTH_SPACE}cd</strong>`);
    expect(window.getSelection()!.getRangeAt(0).startOffset).toBe(0);
    expect(visibleOffset(editor)).toBe(2);
  });

  it('then a switched-on format the caret has left is dropped', () => {
    const { editor, getByTestId } = setup('ab');
    placeCaret(editor.firstChild!, 2);

    fireEvent.click(getByTestId('toolbar-bold'));
    selectionChanged();
    expect(queryAllIn(editor, 'strong')).toHaveLength(1);

    placeCaret(editor.firstChild!, 0);
    selectionChanged();

    expect(editor.innerHTML).toBe('ab');
  });
});

describe('Given the empty hint', () => {
  it('then it shows on an empty editor and goes once there is text', () => {
    const { editor } = setup();
    expect(emptyHint(editor)).toBe('true');

    placeCaret(editor, 0);
    keystroke(editor, 'a');

    expect(emptyHint(editor)).toBe('false');
  });

  it('then it stays when bold is switched on and nothing is typed, also after blur', () => {
    const { editor, getByTestId } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-bold'));
    fireEvent.blur(editor);

    expect(editor.textContent).toBe(ZERO_WIDTH_SPACE);
    expect(emptyHint(editor)).toBe('true');
  });

  it('then it is off for a document that already has text', () => {
    const { editor } = setup('<p>x</p>');

    expect(emptyHint(editor)).toBe('false');
  });
});

const selectContents = (node: Node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

describe('Given a selection that already has the format, the format button and Ctrl+key', () => {
  it('then Ctrl+B on all-bold text removes the bold instead of nesting it', () => {
    const { editor, lastEmitted } = setup('<strong>abc</strong>');
    selectContents(queryIn(editor, 'strong')!);

    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });

    expect(lastEmitted()).toBe('abc');
  });

  it('then the toolbar bold on a selection of the whole editor removes it too', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p><strong>abc</strong></p>');
    selectContents(editor);

    fireEvent.click(getByTestId('toolbar-bold'));

    expect(lastEmitted()).toBe('<p>abc</p>');
  });

  it('then it takes the format off the selected part only', () => {
    const { editor, getByTestId, lastEmitted } = setup('<strong>abcde</strong>');
    const text = queryIn(editor, 'strong')!.firstChild!;
    selectText(text, 1, 4);

    fireEvent.click(getByTestId('toolbar-bold'));

    expect(lastEmitted()).toBe('<strong>a</strong>bcd<strong>e</strong>');
  });

  it('then italic and underline come off the same way', () => {
    const { editor, getByTestId, lastEmitted } = setup('<em><u>abc</u></em>');
    selectContents(editor);

    fireEvent.click(getByTestId('toolbar-italic'));

    expect(lastEmitted()).toBe('<u>abc</u>');
  });

  it('then a mixed selection gets the format on all of it, in one element', () => {
    const { editor, getByTestId, lastEmitted } = setup('a<strong>b</strong>c');
    selectContents(editor);

    fireEvent.click(getByTestId('toolbar-bold'));

    expect(lastEmitted()).toBe('<strong>abc</strong>');
  });

  it('then plain text still gets wrapped', () => {
    const { editor, lastEmitted } = setup('abc');
    selectContents(editor);

    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });

    expect(lastEmitted()).toBe('<strong>abc</strong>');
  });
});

describe('Given the toolbar buttons, their on/off state', () => {
  it('then follows the caret into and out of a format', () => {
    const { editor, getByTestId } = setup('a<strong>b</strong>c');
    const pressed = (key: string) => getByTestId(`toolbar-${key}`).getAttribute('aria-pressed');

    expect(pressed('bold')).toBe('false');

    placeCaret(queryIn(editor, 'strong')!.firstChild!, 1);
    selectionChanged();
    expect(pressed('bold')).toBe('true');
    expect(pressed('italic')).toBe('false');

    placeCaret(editor.lastChild!, 1);
    selectionChanged();
    expect(pressed('bold')).toBe('false');
  });

  it('then shows a toggle opened at an empty caret', () => {
    const { editor, getByTestId } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-bold'));
    expect(getByTestId('toolbar-bold').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(getByTestId('toolbar-bold'));
    expect(getByTestId('toolbar-bold').getAttribute('aria-pressed')).toBe('false');
  });

  it('then reads a selection as on only when all of it has the format', () => {
    const { editor, getByTestId } = setup('a<strong>b</strong>');
    const pressed = () => getByTestId('toolbar-bold').getAttribute('aria-pressed');

    selectContents(editor);
    selectionChanged();
    expect(pressed()).toBe('false');

    selectContents(queryIn(editor, 'strong')!);
    selectionChanged();
    expect(pressed()).toBe('true');
  });

  it('then marks a list when the caret is in one', () => {
    const { editor, getByTestId } = setup('<ul><li>x</li></ul>');
    placeCaret(queryIn(editor, 'li')!.firstChild!, 1);
    selectionChanged();

    expect(getByTestId('toolbar-unorderedList').getAttribute('aria-pressed')).toBe('true');
    expect(getByTestId('toolbar-orderedList').getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Given a narrow editor, the toolbar buttons', () => {
  it('then are 40 px under a container query on the editor, never a media query', () => {
    setup();
    const css = Array.from(document.querySelectorAll('style'))
      .map((tag) => tag.textContent ?? '')
      .join('');

    expect(css).toMatch(/@container \(max-width:[^)]*\)\{[^}]*width:2\.5rem;height:2\.5rem/);
    expect(css).toContain('container-type:inline-size');
  });
});
