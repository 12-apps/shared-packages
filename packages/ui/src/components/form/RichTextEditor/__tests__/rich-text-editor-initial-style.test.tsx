/**
 * A HOST VALUE'S INLINE STYLE (FUT-6581).
 *
 * FUT-6539 strips the inline style the browser leaves after an input, on every
 * element but an image. The first render kept a host value's style, so the
 * first keystroke removed it and the emitted value changed with it. Now the
 * value is sanitised the same way on the first render and on input, and an IME
 * composition gets the same cleanup when it ends.
 */
import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';
import { sanitize } from '../RichTextEditor.sanitize';

const STYLED_VALUE = '<p><span style="color: red">Olá</span> mundo</p>';
const IMAGE_VALUE = '<p>a<img src="https://example.test/a.png" alt="a" style="max-width:100%"></p>';

const setup = (value: string) => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} />);
  const lastEmitted = (): string => onChange.mock.calls.at(-1)?.[0] ?? '';
  return { ...view, editor: view.getByTestId('editor-content'), onChange, lastEmitted };
};

// The text node after the span: where the person types.
const trailingText = (editor: HTMLElement): Text => {
  const node = editor.querySelector('p')?.lastChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) throw new Error('no trailing text node');
  return node as Text;
};

const addAtEnd = (editor: HTMLElement, character: string) => {
  trailingText(editor).appendData(character);
  fireEvent.input(editor);
};

const styledNonImages = (root: HTMLElement): Element[] => Array.from(root.querySelectorAll('[style]:not(img)'));

describe('Given a host value with an inline style', () => {
  it('then the first render shows it with no inline style on the span and emits nothing', () => {
    const { editor, onChange } = setup(STYLED_VALUE);

    expect(styledNonImages(editor)).toEqual([]);
    expect(editor.textContent).toBe('Olá mundo');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('then typing one character changes the DOM and the value only by that character', () => {
    const { editor, lastEmitted } = setup(STYLED_VALUE);
    const domAtMount = editor.innerHTML;

    addAtEnd(editor, '!');

    expect(editor.innerHTML).toBe(domAtMount.replace(' mundo</p>', ' mundo!</p>'));
    expect(lastEmitted()).toBe('<p>Olá mundo!</p>');
  });
});

describe('Given a host value with an image sized by the editor', () => {
  it("then the image keeps its style on the first render and in the value", () => {
    const { editor, lastEmitted } = setup(IMAGE_VALUE);

    expect(editor.querySelector('img')?.getAttribute('style')).toBe('max-width:100%');

    fireEvent.input(editor);
    expect(lastEmitted()).toContain('style="max-width:100%"');
  });
});

describe('Given an IME composition that leaves a styled span', () => {
  it('then the DOM keeps it while composing and loses it when the composition ends', () => {
    const { editor, lastEmitted } = setup('<p>ab</p>');

    fireEvent.compositionStart(editor);
    editor.innerHTML = '<p>ab<span style="color: red">cd</span></p>';
    fireEvent.input(editor, { isComposing: true });

    expect(editor.querySelector('span')?.getAttribute('style')).toBe('color: red');
    expect(lastEmitted()).toBe('<p>abcd</p>');

    fireEvent.compositionEnd(editor);

    expect(styledNonImages(editor)).toEqual([]);
    expect(editor.textContent).toBe('abcd');
  });

  it('then a styled host value is already clean when the composition starts', () => {
    const { editor } = setup(STYLED_VALUE);

    fireEvent.compositionStart(editor);
    trailingText(editor).appendData('é');
    fireEvent.input(editor, { isComposing: true });
    fireEvent.compositionEnd(editor);

    expect(styledNonImages(editor)).toEqual([]);
    expect(editor.textContent).toBe('Olá mundoé');
  });
});

describe("Given the editor's own emitted value given back as the value", () => {
  it('then rendering it does not change it', () => {
    const first = setup(STYLED_VALUE);
    addAtEnd(first.editor, '!');
    const emitted = first.lastEmitted();
    first.unmount();

    const second = setup(emitted);
    const domAtMount = second.editor.innerHTML;
    fireEvent.input(second.editor);

    expect(second.lastEmitted()).toBe(emitted);
    expect(second.editor.innerHTML).toBe(domAtMount);
    expect(styledNonImages(second.editor)).toEqual([]);
  });
});

describe('Given a styled host value at the length limit', () => {
  it('then typing past the limit restores it without the style and emits nothing', () => {
    const onChange = vi.fn();
    const { getByTestId } = render(<RichTextEditor value={STYLED_VALUE} maxLength={9} onChange={onChange} />);
    const editor = getByTestId('editor-content');

    addAtEnd(editor, '!');

    expect(editor.textContent).toBe('Olá mundo');
    expect(styledNonImages(editor)).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });
});

// DOMPurify drops a disallowed `is` attribute by emptying it in string mode,
// but removes the whole element, text included, when asked for a DOM.
describe('Given a host value whose element carries an `is` attribute', () => {
  it('then sanitising it keeps the text', () => {
    expect(sanitize('<p is="x">Hello</p>')).toContain('Hello');
  });

  it('then the editor shows the text', () => {
    const { editor } = setup('<p is="x">Hello</p>');

    expect(editor.textContent).toBe('Hello');
  });
});
