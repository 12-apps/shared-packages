/**
 * FUT-6585: the value `onChange` emits goes through the editor's sanitiser.
 *
 * It was a copy of the live DOM with only the inline styles and bare spans
 * removed, so a tag or an attribute the allow-list refuses, put into the
 * contentEditable by the browser, an IME or an extension, reached the host's
 * value until the render-path effect cleaned the screen.
 */
import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const setup = () => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value="<p>a</p>" onChange={onChange} />);
  return { editor: view.getByTestId('editor-content'), onChange };
};

describe('Given markup in the editor that the allow-list refuses', () => {
  it('then a refused tag is emitted as its text only', () => {
    const { editor, onChange } = setup();

    editor.innerHTML = '<p>a<font color="red">b</font><mark>c</mark></p>';
    fireEvent.input(editor);

    expect(onChange).toHaveBeenLastCalledWith('<p>abc</p>');
  });

  it('then an event handler attribute is never emitted', () => {
    const { editor, onChange } = setup();

    editor.innerHTML = '<p>a<img src="x.png" onerror="window.__xss=1"></p>';
    fireEvent.input(editor);

    const emitted = onChange.mock.calls.at(-1)?.[0] as string;
    expect(emitted).toBe('<p>a<img src="x.png"></p>');
    expect(emitted).not.toContain('onerror');
  });

  it('then the browser bold and italic are emitted as the editor strong and em', () => {
    const { editor, onChange } = setup();

    editor.innerHTML = '<p><b>a</b> <i>b</i></p>';
    fireEvent.input(editor);

    expect(onChange).toHaveBeenLastCalledWith('<p><strong>a</strong> <em>b</em></p>');
  });
});

describe('Given markup the allow-list keeps', () => {
  it('then it is emitted unchanged', () => {
    const { editor, onChange } = setup();
    const html = '<p>a <strong>b</strong> <em>c</em> <u>d</u> <a href="https://example.com">e</a></p><ul><li>f</li></ul>';

    editor.innerHTML = html;
    fireEvent.input(editor);

    expect(onChange).toHaveBeenLastCalledWith(html);
  });
});
