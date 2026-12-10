/**
 * FUT-6594: an html paste is the editor's own.
 *
 * Left to the browser, it put `b`/`i` (which the sanitiser dropped) into the
 * live DOM; the render-path effect then rewrote the editor, sending the caret
 * to the start and dropping the pasted bold from the screen while the value
 * kept it. A paste past `maxLength` with only html could not be measured in
 * `beforeinput`, so the restore rewrote the editor, which scrolled the page.
 *
 * jsdom has no default action for a paste, so `paste` below plays the
 * browser's: when the editor does not take the paste, the raw html goes in at
 * the caret after a `beforeinput`, then `input` fires, as in Chromium.
 */
import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const clipboardOf = (data: Record<string, string>) => ({
  types: Object.keys(data),
  getData: (type: string) => data[type] ?? '',
});

const dispatchWith = (target: HTMLElement, event: Event, clipboard: ReturnType<typeof clipboardOf>, key: string) => {
  Object.defineProperty(event, key, { value: clipboard });
  act(() => {
    target.dispatchEvent(event);
  });
  return !event.defaultPrevented;
};

// What the browser's editing does with html: it goes in place of the
// selection and the caret ends after it. Returns the editing host.
const insertAtSelection = (html: string): HTMLElement | null => {
  const range = window.getSelection()!.getRangeAt(0);
  range.deleteContents();
  const template = document.createElement('template');
  template.innerHTML = html;
  const last = template.content.lastChild;
  range.insertNode(template.content);
  if (last) range.setStartAfter(last);
  range.collapse(true);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
  const at = range.startContainer;
  const element = at instanceof HTMLElement ? at : at.parentElement;
  return element?.closest<HTMLElement>('[contenteditable]') ?? null;
};

// Chromium's `insertHTML`: the html in place, then the `input` it fires.
const fakeInsertHtml = (command: string, _ui?: boolean, html?: string): boolean => {
  if (command !== 'insertHTML' || html === undefined) return false;
  const host = insertAtSelection(html);
  host?.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertHTML' }));
  return true;
};

// The browser's paste: the editor's `paste` handler first, then, unless it
// took the paste, `beforeinput`, the raw html at the caret, and `input`.
const paste = (editor: HTMLElement, data: Record<string, string>) => {
  const clipboard = clipboardOf(data);
  const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
  if (!dispatchWith(editor, pasteEvent, clipboard, 'clipboardData')) return pasteEvent;

  const init = { bubbles: true, cancelable: true, inputType: 'insertFromPaste' };
  if (!dispatchWith(editor, new InputEvent('beforeinput', init), clipboard, 'dataTransfer')) return pasteEvent;

  insertAtSelection(data['text/html'] ?? data['text/plain'] ?? '');
  act(() => {
    editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
  });
  return pasteEvent;
};

const firstTextOf = (editor: HTMLElement): ChildNode | null => editor.querySelector('p')?.firstChild ?? null;

const selectText = (node: Node, start: number, end: number) => {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
};

const limitStatus = () => screen.getByTestId('editor-limit-status').textContent;

const placeCaret = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
};

// The caret's place as a count of the editor's text characters before it.
const caretOffset = (editor: HTMLElement): number => {
  const selection = window.getSelection()!;
  const before = document.createRange();
  before.selectNodeContents(editor);
  before.setEnd(selection.focusNode!, selection.focusOffset);
  return before.toString().length;
};

const setup = (value: string, maxLength?: number) => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} maxLength={maxLength} />);
  const editor = view.getByTestId('editor-content');
  const text = editor.querySelector('p')!.firstChild as Text;
  placeCaret(text, text.length);
  return { editor, onChange, text };
};

describe('Given "Início " typed and an html paste', () => {
  const HTML = '<meta charset="utf-8"><b>negrito</b> <i>itálico</i> azul';

  it('then the caret sits at the end of what was pasted, and the text before it is untouched', () => {
    const { editor, text } = setup('<p>Início </p>');

    paste(editor, { 'text/html': HTML, 'text/plain': 'negrito itálico azul' });

    expect(caretOffset(editor)).toBe('Início negrito itálico azul'.length);
    // The render path never rewrote the editor: the typed text is the same node.
    expect(firstTextOf(editor)).toBe(text);
  });

  it('then the pasted bold and italic show as the editor bold and italic, as the value holds them', () => {
    const { editor, onChange } = setup('<p>Início </p>');

    paste(editor, { 'text/html': HTML, 'text/plain': 'negrito itálico azul' });

    const expected = '<p>Início <strong>negrito</strong> <em>itálico</em> azul</p>';
    expect(editor.innerHTML).toBe(expected);
    expect(onChange).toHaveBeenLastCalledWith(expected);
  });

  it('then a selection is replaced by the paste', () => {
    const { editor, text, onChange } = setup('<p>Início velho</p>');
    selectText(text, 7, 12);

    paste(editor, { 'text/html': '<b>novo</b>' });

    expect(onChange).toHaveBeenLastCalledWith('<p>Início <strong>novo</strong></p>');
    expect(caretOffset(editor)).toBe('Início novo'.length);
  });

  it('then markup the allow-list refuses never reaches the editor', () => {
    const { editor, onChange } = setup('<p>a</p>');

    paste(editor, { 'text/html': '<img src="x.png" onerror="window.__xss=1"><script>window.__xss=2</script>b' });

    expect(editor.innerHTML).toBe('<p>a<img src="x.png">b</p>');
    expect(onChange).toHaveBeenLastCalledWith('<p>a<img src="x.png">b</p>');
  });
});

describe('Given a paste copied from Google Docs', () => {
  const DOCS = '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span>Hello</span></p></b>';

  it('then its normal-weight b wrapper is not bold', () => {
    const { editor, onChange } = setup('<p>a</p>');

    paste(editor, { 'text/html': DOCS, 'text/plain': 'Hello' });

    expect(editor.innerHTML).not.toContain('strong');
    expect(onChange.mock.calls.at(-1)?.[0]).not.toContain('strong');
    expect(onChange.mock.calls.at(-1)?.[0]).toContain('Hello');
  });

  it('then a normal-style i wrapper is not italic, while a real b and i still are', () => {
    const { editor, onChange } = setup('<p>a</p>');

    paste(editor, { 'text/html': '<i style="font-style:normal">x</i><b style="font-weight:400">y</b><b>z</b><i>w</i>' });

    expect(onChange).toHaveBeenLastCalledWith('<p>axy<strong>z</strong><em>w</em></p>');
  });

  it.each(['lighter', '100', '300', '500'])('then a b set back to font-weight %s is not bold', (weight) => {
    const { editor, onChange } = setup('<p>a</p>');

    paste(editor, { 'text/html': `<b style="font-weight:${weight}">x</b>` });

    expect(onChange).toHaveBeenLastCalledWith('<p>ax</p>');
  });

  it.each(['600', 'bold', 'bolder'])('then a b at font-weight %s stays bold', (weight) => {
    const { editor, onChange } = setup('<p>a</p>');

    paste(editor, { 'text/html': `<b style="font-weight:${weight}">x</b>` });

    expect(onChange).toHaveBeenLastCalledWith('<p>a<strong>x</strong></p>');
  });

  it('then its bold and italic runs, styled spans, keep their format in the editor and the value', () => {
    const { editor, onChange } = setup('<p>a</p>');
    const runs =
      '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">' +
      '<span style="font-weight:700">bold</span> <span style="font-style:italic">ital</span> plain</b>';

    paste(editor, { 'text/html': runs, 'text/plain': 'bold ital plain' });

    expect(editor.innerHTML).toBe('<p>a<span><strong>bold</strong></span> <span><em>ital</em></span> plain</p>');
    expect(onChange).toHaveBeenLastCalledWith('<p>a<strong>bold</strong> <em>ital</em> plain</p>');
  });

  it('then a host value in that shape renders without bold too', () => {
    render(<RichTextEditor value={DOCS} />);

    expect(screen.getByTestId('editor-content').innerHTML).toBe('<p><span>Hello</span></p>');
  });
});

describe('Given the browser inserts the html itself (execCommand insertHTML)', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'execCommand');
  });

  it('then the caret ends after the paste and the value holds it, from the browser input', () => {
    const { editor, onChange } = setup('<p>Início </p>');
    const insertHtml = vi.fn(fakeInsertHtml);
    Object.defineProperty(document, 'execCommand', { value: insertHtml, configurable: true, writable: true });

    paste(editor, { 'text/html': '<b>negrito</b>' });

    expect(insertHtml).toHaveBeenCalledWith('insertHTML', false, '<strong>negrito</strong>');
    expect(caretOffset(editor)).toBe('Início negrito'.length);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('<p>Início <strong>negrito</strong></p>');
  });
});

describe('Given a read-only or disabled editor', () => {
  it.each([{ readOnly: true }, { disabled: true }])('then an html paste writes nothing (%o)', (lock) => {
    const onChange = vi.fn();
    const view = render(<RichTextEditor value="<p>a</p>" onChange={onChange} {...lock} />);
    const editor = view.getByTestId('editor-content');
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', { value: clipboardOf({ 'text/html': '<b>b</b>' }) });

    act(() => {
      editor.dispatchEvent(pasteEvent);
    });

    expect(editor.innerHTML).toBe('<p>a</p>');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Given a paste with no html', () => {
  it('then the browser pastes the plain text, as before', () => {
    const { editor, onChange } = setup('<p>a</p>');

    const event = paste(editor, { 'text/plain': 'b' });

    expect(event.defaultPrevented).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith('<p>ab</p>');
  });
});

describe('Given an html-only paste that would pass maxLength', () => {
  it('then nothing is written: the text, its nodes and the caret stay, and the limit is said', () => {
    const { editor, onChange, text } = setup('<p>abcdefgh</p>', 10);

    paste(editor, { 'text/html': '<p>far too long</p>' });

    // No restore rewrote the editor (it scrolled the page): the same text node.
    expect(firstTextOf(editor)).toBe(text);
    expect(editor.innerHTML).toBe('<p>abcdefgh</p>');
    expect(caretOffset(editor)).toBe(8);
    expect(onChange).not.toHaveBeenCalled();
    expect(limitStatus()).not.toBe('');
  });

  it('then a paste that fits is accepted and clears the limit message', () => {
    const { editor, onChange } = setup('<p>abcdefgh</p>', 10);

    paste(editor, { 'text/html': '<p>far too long</p>' });
    paste(editor, { 'text/html': '<b>ij</b>' });

    expect(onChange).toHaveBeenLastCalledWith('<p>abcdefgh<strong>ij</strong></p>');
    expect(limitStatus()).toBe('');
  });
});
