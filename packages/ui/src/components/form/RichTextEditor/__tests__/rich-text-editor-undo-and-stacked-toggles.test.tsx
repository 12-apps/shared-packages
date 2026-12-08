/**
 * FUT-6420, round 2 of the review: what the caret placeholder may and may not
 * touch. jsdom has no undo stack, so the undo bug is asserted at its cause: a
 * key never rewrites a text node the person typed into, it only moves the
 * caret. Then two formats switched on before typing, and a format pressed twice
 * on a selection.
 */
import { act, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const ZERO_WIDTH_SPACE = '​';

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

const setup = (value = '', extra: { readOnly?: boolean } = {}) => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} toolbar={FULL_TOOLBAR} {...extra} />);
  const editor = view.getByTestId('editor-content');
  const lastEmitted = (): string => onChange.mock.calls.at(-1)?.[0] ?? '';
  const pressed = (key: string) => view.getByTestId(`toolbar-${key}`).getAttribute('aria-pressed');
  return { ...view, editor, onChange, lastEmitted, pressed };
};

const placeCaret = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

const queryIn = (root: ParentNode, selector: string) => root.querySelector(selector);
const queryAllIn = (root: ParentNode, selector: string) => root.querySelectorAll(selector);

const selectBetween = (start: Node, startOffset: number, end: Node, endOffset: number) => {
  const range = document.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

const selectAllOf = (node: Node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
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

// The browser's typing: into the text node at the caret, or a new one there.
const keystroke = (editor: HTMLElement, text: string) => {
  const { startContainer, startOffset } = window.getSelection()!.getRangeAt(0);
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

const selectionChanged = () => act(() => void document.dispatchEvent(new Event('selectionchange')));

const textNodesOf = (root: Node): Text[] => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  return nodes;
};

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
});

describe('Given text typed after a toggle, a key that moves or deletes', () => {
  it.each(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Backspace', 'Delete', 'ArrowUp'])(
    'then %s leaves the typed text node as it is, so undo keeps its offsets',
    (key) => {
      const { editor, getByTestId } = setup();
      placeCaret(editor, 0);
      fireEvent.click(getByTestId('toolbar-bold'));
      keystroke(editor, 'abc');
      const typed = textNodesOf(editor).find((node) => node.data.includes('abc'))!;
      const before = typed.data;

      fireEvent.keyDown(editor, { key });
      selectionChanged();

      expect(typed.isConnected).toBe(true);
      expect(typed.data).toBe(before);
    },
  );

  it('then in a list item it leaves the typed text alone too', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);
    fireEvent.click(getByTestId('toolbar-unorderedList'));
    keystroke(editor, 'xyz');
    const typed = queryIn(editor, 'li')!.firstChild as Text;
    const before = typed.data;

    fireEvent.keyDown(editor, { key: 'ArrowLeft' });
    selectionChanged();

    expect(typed.data).toBe(before);
    expect(lastEmitted()).toBe('<ul><li>xyz</li></ul>');
  });

  it('then the caret is moved across the placeholder instead, to the same visible spot', () => {
    const { editor, getByTestId } = setup('ab');
    placeCaret(editor.firstChild!, 2);
    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'cd');
    const typed = queryIn(editor, 'strong')!.firstChild as Text;
    expect(typed.data).toBe(`${ZERO_WIDTH_SPACE}cd`);

    // Between the placeholder and `c`: going left, the caret first crosses it.
    placeCaret(typed, 1);
    fireEvent.keyDown(editor, { key: 'ArrowLeft' });
    const left = window.getSelection()!.getRangeAt(0);
    expect([left.startContainer, left.startOffset]).toEqual([typed, 0]);

    // Before the placeholder: going right, the caret first crosses it.
    placeCaret(editor.firstChild!, 2);
    fireEvent.keyDown(editor, { key: 'ArrowRight' });
    const right = window.getSelection()!.getRangeAt(0);
    expect([right.startContainer, right.startOffset]).toEqual([typed, 1]);
    expect(typed.data).toBe(`${ZERO_WIDTH_SPACE}cd`);
  });

  it('then ArrowLeft onto the start of the typed text stops where it would without the placeholder', () => {
    const { editor, getByTestId } = setup('ab');
    placeCaret(editor.firstChild!, 2);
    fireEvent.click(getByTestId('toolbar-bold'));
    keystroke(editor, 'cd');
    const typed = queryIn(editor, 'strong')!.firstChild as Text;
    placeCaret(typed, 2);

    const notCancelled = fireEvent.keyDown(editor, { key: 'ArrowLeft' });

    const caret = window.getSelection()!.getRangeAt(0);
    expect(notCancelled).toBe(false);
    expect([caret.startContainer, caret.startOffset]).toEqual([editor.firstChild, 2]);
    expect(typed.data).toBe(`${ZERO_WIDTH_SPACE}cd`);
  });

  it('then Backspace still removes a lone placeholder and leaves the key to the browser', () => {
    const { editor, getByTestId } = setup('ab ');
    placeCaret(editor.firstChild!, 3);
    fireEvent.click(getByTestId('toolbar-bold'));

    const notCancelled = fireEvent.keyDown(editor, { key: 'Backspace' });

    expect(notCancelled).toBe(true);
    expect(editor.innerHTML).toBe('ab ');
  });

  it('then an IME composing owns the key and nothing is touched', () => {
    const { editor, getByTestId } = setup('ab');
    placeCaret(editor.firstChild!, 2);
    fireEvent.click(getByTestId('toolbar-bold'));
    const html = editor.innerHTML;

    fireEvent.keyDown(editor, { key: 'ArrowLeft', isComposing: true });

    expect(editor.innerHTML).toBe(html);
  });

  it('then a read-only editor is not touched by the key or by a selection change', () => {
    const { editor } = setup(`a<strong>${ZERO_WIDTH_SPACE}</strong>b`, { readOnly: true });
    const html = editor.innerHTML;
    placeCaret(editor.lastChild!, 1);

    fireEvent.keyDown(editor, { key: 'ArrowLeft' });
    selectionChanged();

    expect(editor.innerHTML).toBe(html);
  });
});

describe('Given two formats switched on before anything is typed', () => {
  const cases: Array<[string, (editor: HTMLElement, button: (key: string) => HTMLElement) => void]> = [
    ['toolbar bold, toolbar italic', (_editor, button) => {
      fireEvent.click(button('bold'));
      fireEvent.click(button('italic'));
    }],
    ['toolbar bold, Ctrl+I', (editor, button) => {
      fireEvent.click(button('bold'));
      fireEvent.keyDown(editor, { key: 'i', ctrlKey: true });
    }],
    ['Ctrl+B, toolbar italic', (editor, button) => {
      fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });
      fireEvent.click(button('italic'));
    }],
  ];

  it.each(cases)('then %s nest around one placeholder and both take the typing', (_name, switchOn) => {
    const { editor, getByTestId, lastEmitted, pressed } = setup();
    placeCaret(editor, 0);

    switchOn(editor, (key) => getByTestId(`toolbar-${key}`));
    selectionChanged();

    expect(editor.innerHTML).toBe(`<strong><em>${ZERO_WIDTH_SPACE}</em></strong>`);
    expect(pressed('bold')).toBe('true');
    expect(pressed('italic')).toBe('true');

    keystroke(editor, 'bi');
    expect(lastEmitted()).toBe('<strong><em>bi</em></strong>');
  });

  it('then toolbar italic, toolbar bold nest the other way round', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-italic'));
    fireEvent.click(getByTestId('toolbar-bold'));
    selectionChanged();
    keystroke(editor, 'x');

    expect(lastEmitted()).toBe('<em><strong>x</strong></em>');
  });

  it('then underline and strikethrough stack the same way', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);

    fireEvent.click(getByTestId('toolbar-underline'));
    fireEvent.click(getByTestId('toolbar-strikethrough'));
    selectionChanged();
    keystroke(editor, 'x');

    expect(lastEmitted()).toBe('<u><s>x</s></u>');
  });

  it('then the second format stacks when the caret is reported beside the placeholder', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);
    fireEvent.click(getByTestId('toolbar-bold'));
    placeCaret(queryIn(editor, 'strong')!, 1);

    fireEvent.click(getByTestId('toolbar-italic'));
    selectionChanged();
    keystroke(editor, 'bi');

    expect(lastEmitted()).toBe('<strong><em>bi</em></strong>');
  });

  it('then a selection change keeps an outer wrapper that holds the caret', () => {
    const { editor } = setup(`<strong>${ZERO_WIDTH_SPACE}<em>${ZERO_WIDTH_SPACE}</em></strong>`);
    placeCaret(queryIn(editor, 'em')!.firstChild!, 1);

    selectionChanged();

    expect(queryIn(editor, 'strong em')).not.toBeNull();
  });

  it('then switching the inner one off keeps the outer running', () => {
    const { editor, getByTestId, lastEmitted } = setup();
    placeCaret(editor, 0);
    fireEvent.click(getByTestId('toolbar-bold'));
    fireEvent.click(getByTestId('toolbar-italic'));
    selectionChanged();
    keystroke(editor, 'bi');

    fireEvent.click(getByTestId('toolbar-italic'));
    selectionChanged();
    keystroke(editor, 'b');

    expect(lastEmitted()).toBe('<strong><em>bi</em>b</strong>');
  });
});

describe('Given a selection, a format pressed twice', () => {
  it.each([
    ['Ctrl+B', 'bold'],
    ['Ctrl+I', 'italic'],
  ])('then %s keeps the selection and the second press switches it off', (_name, format) => {
    const { editor, lastEmitted } = setup('<p>um dois</p>');
    selectText(queryIn(editor, 'p')!.firstChild!, 3, 7);
    const key = format === 'bold' ? 'b' : 'i';

    fireEvent.keyDown(editor, { key, ctrlKey: true });
    expect(window.getSelection()!.toString()).toBe('dois');

    fireEvent.keyDown(editor, { key, ctrlKey: true });
    expect(lastEmitted()).toBe('<p>um dois</p>');
    expect(window.getSelection()!.toString()).toBe('dois');
  });

  it.each(['bold', 'italic', 'underline', 'strikethrough'])(
    'then the toolbar %s keeps the selection and the second press switches it off',
    (format) => {
      const { editor, getByTestId, lastEmitted, pressed } = setup('<p>um dois</p>');
      selectText(queryIn(editor, 'p')!.firstChild!, 3, 7);

      fireEvent.click(getByTestId(`toolbar-${format}`));
      expect(window.getSelection()!.toString()).toBe('dois');
      expect(pressed(format)).toBe('true');

      fireEvent.click(getByTestId(`toolbar-${format}`));
      expect(lastEmitted()).toBe('<p>um dois</p>');
      expect(window.getSelection()!.toString()).toBe('dois');
      expect(pressed(format)).toBe('false');
    },
  );
});

describe('Given the toolbar, aria-pressed', () => {
  it('then is set only on the buttons that switch a format on and off', () => {
    const { editor, getByTestId } = setup('<blockquote><a href="https://x.com">x</a></blockquote>');
    placeCaret(queryIn(editor, 'a')!.firstChild!, 1);
    selectionChanged();

    ['bold', 'italic', 'underline', 'strikethrough', 'orderedList', 'unorderedList'].forEach((key) => {
      expect(getByTestId(`toolbar-${key}`).getAttribute('aria-pressed')).toBe('false');
    });
    ['link', 'image', 'codeBlock', 'quote'].forEach((key) => {
      expect(getByTestId(`toolbar-${key}`).hasAttribute('aria-pressed')).toBe(false);
    });
  });
});

describe('Given a selection with formats inside it, a new format', () => {
  it.each([
    ['Ctrl+B', (editor: HTMLElement) => fireEvent.keyDown(editor, { key: 'b', ctrlKey: true }), '<p><strong>a<em>b</em>c</strong></p>'],
    ['Ctrl+I', (editor: HTMLElement) => fireEvent.keyDown(editor, { key: 'i', ctrlKey: true }), '<p><em>a<u>b</u>c</em></p>'],
  ])('then %s keeps the formats of the selected text', (_name, press, expected) => {
    const inner = expected.includes('<u>') ? '<p>a<u>b</u>c</p>' : '<p>a<em>b</em>c</p>';
    const { editor, lastEmitted } = setup(inner);
    const p = queryIn(editor, 'p')!;
    selectBetween(p.firstChild!, 0, p.lastChild!, 1);

    press(editor);

    expect(lastEmitted()).toBe(expected);
  });

  it('then the toolbar underline keeps them too, also when Select all reports the paragraph', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p>a<strong>b</strong>c</p>');
    selectAllOf(editor);

    fireEvent.click(getByTestId('toolbar-underline'));

    expect(lastEmitted()).toBe('<p><u>a<strong>b</strong>c</u></p>');
  });

  it('then the same format inside is merged, not nested', () => {
    const { editor, getByTestId, lastEmitted } = setup('<p>a<b>b</b><em>c</em></p>');
    const p = queryIn(editor, 'p')!;
    selectBetween(p.firstChild!, 0, p.lastChild!.firstChild!, 1);

    fireEvent.click(getByTestId('toolbar-bold'));

    expect(lastEmitted()).toBe('<p><strong>ab<em>c</em></strong></p>');
  });
});

describe('Given a list in a paragraph document, the list button pressed again', () => {
  it.each(['unorderedList', 'orderedList'])(
    'then %s off gives the item back as a paragraph in place, with the typing after it',
    (list) => {
      const { editor, getByTestId, lastEmitted } = setup('<p>Um</p>');
      placeCaret(queryIn(editor, 'p')!.firstChild!, 2);
      fireEvent.click(getByTestId(`toolbar-${list}`));
      keystroke(editor, 'a');

      fireEvent.click(getByTestId(`toolbar-${list}`));
      keystroke(editor, 'b');

      expect(lastEmitted()).toBe('<p>Um</p><p>ab</p>');
    },
  );

  it('then an item between others splits the list around the paragraph', () => {
    const { editor, getByTestId, lastEmitted } = setup('<ul><li>um</li><li>dois</li><li>tres</li></ul>');
    placeCaret(queryAllIn(editor, 'li')[1]!.firstChild!, 4);

    fireEvent.click(getByTestId('toolbar-unorderedList'));

    expect(lastEmitted()).toBe('<ul><li>um</li></ul><p>dois</p><ul><li>tres</li></ul>');
  });

  it('then the formats inside the item are kept', () => {
    const { editor, getByTestId, lastEmitted } = setup('<ol><li><strong>x</strong>y</li></ol>');
    placeCaret(queryIn(editor, 'li')!.lastChild!, 1);

    fireEvent.click(getByTestId('toolbar-orderedList'));

    expect(lastEmitted()).toBe('<p><strong>x</strong>y</p>');
  });
});
