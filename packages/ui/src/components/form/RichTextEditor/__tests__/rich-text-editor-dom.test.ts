/**
 * THE SELECTION HELPERS ON A COLLAPSED CARET (FUT-6420).
 */
import { afterEach, describe, expect, it } from 'vitest';

import { toggleList, wrapSelection, wrapSelectionWithLink } from '../RichTextEditor.dom';

const queryIn = (root: ParentNode, selector: string) => root.querySelector(selector);
const queryAllIn = (root: ParentNode, selector: string) => root.querySelectorAll(selector);

const ZERO_WIDTH_SPACE = '​';

const mounted: HTMLElement[] = [];

const editorWith = (html: string) => {
  const editor = document.createElement('div');
  editor.contentEditable = 'true';
  editor.innerHTML = html;
  document.body.appendChild(editor);
  mounted.push(editor);
  return editor;
};

const rangeAround = (node: Node): Range => {
  const range = document.createRange();
  range.selectNodeContents(node);
  return range;
};

const caretAt = (node: Node, offset: number): Range => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  return range;
};

afterEach(() => {
  mounted.splice(0).forEach((element) => element.remove());
  window.getSelection()?.removeAllRanges();
});

describe('wrapSelection on a collapsed caret', () => {
  it('opens an empty wrapper and leaves the caret inside it', () => {
    const editor = editorWith('ab');
    wrapSelection(caretAt(editor.firstChild as Text, 1), 'strong');

    expect(editor.innerHTML).toBe(`a<strong>${ZERO_WIDTH_SPACE}</strong>b`);
    const anchor = window.getSelection()?.anchorNode;
    expect(queryIn(editor, 'strong')?.contains(anchor ?? null)).toBe(true);
  });

  it('closes the wrapper when the caret is already inside one', () => {
    const editor = editorWith('<strong>ab</strong>');
    wrapSelection(caretAt(queryIn(editor, 'strong')?.firstChild as Text, 2), 'strong');

    expect(queryIn(editor, 'strong')?.textContent).toBe('ab');
    const anchor = window.getSelection()?.anchorNode;
    expect(queryIn(editor, 'strong')?.contains(anchor ?? null)).toBe(false);
    expect(editor.innerHTML).toBe('<strong>ab</strong>\u200B');
  });

  it('still wraps a real selection in place', () => {
    const editor = editorWith('abc');
    wrapSelection(rangeAround(editor), 'strong');

    expect(editor.innerHTML).toBe('<strong>abc</strong>');
  });
});

describe('wrapSelectionWithLink on a collapsed caret', () => {
  it('inserts the address as the text of a link', () => {
    const editor = editorWith('');
    wrapSelectionWithLink(caretAt(editor, 0), 'example.com');

    const link = queryIn(editor, 'a');
    expect(link?.getAttribute('href')).toBe('https://example.com');
    expect(link?.textContent).toBe('example.com');
  });
});

describe('toggleList on a collapsed caret', () => {
  it('inserts an empty item instead of the placeholder text', () => {
    const editor = editorWith('');
    toggleList(caretAt(editor, 0), 'ul', editor);

    expect(queryIn(editor, 'li')?.textContent?.replace(ZERO_WIDTH_SPACE, '')).toBe('');
  });

  it('keeps the selected text as the item when there is one', () => {
    const editor = editorWith('abc');
    toggleList(rangeAround(editor), 'ul', editor);

    expect(queryIn(editor, 'li')?.textContent).toBe('abc');
  });

  it('never puts the list inside an inline element', () => {
    const editor = editorWith('<em><strong>ab</strong></em>');
    toggleList(caretAt(queryIn(editor, 'strong')?.firstChild as Text, 1), 'ol', editor);

    expect(queryAllIn(editor, 'em ol, strong ol')).toHaveLength(0);
    expect(queryIn(editor, 'ol')?.parentElement).toBe(editor);
  });
});
