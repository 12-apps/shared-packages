/**
 * Regression-sweep finding on #1259: composingRef reset.
 *
 * In Chrome a composition's last `input` fires BEFORE `compositionend`, with
 * `isComposing: true`. The editor's composing flag was reset only by the next
 * `input`, so after the composition ended the render-path effect kept skipping:
 * what the composition left that the allow-list refuses stayed on screen until
 * the next keystroke. The composition's end now clears the flag and handles the
 * deferred input, with no keystroke.
 *
 * (The editor reads the host's `value` once, at mount, so a later `value` is
 * not what the stale flag held back: it was the render-path reconcile.)
 */
import { fireEvent, render } from '@testing-library/react';
import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const Controlled = ({ onValue }: { onValue: (value: string) => void }) => {
  const [value, setValue] = useState('<p>Olá</p>');
  return (
    <RichTextEditor
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
};

// Chrome's order: start, the composing input, then the end; no keystroke after.
const composeLeaving = (editor: HTMLElement, html: string) => {
  fireEvent.compositionStart(editor);
  editor.innerHTML = html;
  fireEvent.input(editor, { isComposing: true });
  fireEvent.compositionEnd(editor);
};

describe('Given a controlled editor and a composition that leaves a tag the allow-list refuses', () => {
  it('then the editor shows the clean content once the composition ends, with no keystroke', () => {
    const onValue = vi.fn();
    const view = render(<Controlled onValue={onValue} />);
    const editor = view.getByTestId('editor-content');

    composeLeaving(editor, '<p>Olá か<mark>marcado</mark></p>');

    expect(editor.innerHTML).toBe('<p>Olá かmarcado</p>');
    expect(onValue).toHaveBeenLastCalledWith('<p>Olá かmarcado</p>');
  });

  it('then the editor keeps the composed markup untouched while the composition runs', () => {
    const view = render(<Controlled onValue={vi.fn()} />);
    const editor = view.getByTestId('editor-content');

    fireEvent.compositionStart(editor);
    editor.innerHTML = '<p>Olá <mark>か</mark></p>';
    fireEvent.input(editor, { isComposing: true });

    expect(editor.innerHTML).toBe('<p>Olá <mark>か</mark></p>');
  });
});

describe('Given Firefox order: the composing input, compositionend, then a final input', () => {
  it('then each distinct value reaches the host once', () => {
    const onValue = vi.fn();
    const view = render(<Controlled onValue={onValue} />);
    const editor = view.getByTestId('editor-content');

    fireEvent.compositionStart(editor);
    editor.innerHTML = '<p>Olá か</p>';
    fireEvent.input(editor, { isComposing: true });
    fireEvent.compositionEnd(editor);
    fireEvent.input(editor, { isComposing: false });

    expect(onValue).toHaveBeenCalledTimes(1);
    expect(onValue).toHaveBeenLastCalledWith('<p>Olá か</p>');
  });
});

describe('Given a composing input refused past maxLength (Chrome order)', () => {
  it('then compositionend keeps the refusal: the text, no change emitted, the limit message stays', () => {
    const onChange = vi.fn();
    const view = render(<RichTextEditor value="<p>abcd</p>" maxLength={5} onChange={onChange} />);
    const editor = view.getByTestId('editor-content');

    fireEvent.compositionStart(editor);
    editor.innerHTML = '<p>abcdかな</p>';
    fireEvent.input(editor, { isComposing: true });
    const message = view.getByTestId('editor-limit-status').textContent;
    fireEvent.compositionEnd(editor);

    expect(message).not.toBe('');
    expect(view.getByTestId('editor-limit-status').textContent).toBe(message);
    expect(editor.innerHTML).toBe('<p>abcd</p>');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Given a composing input refused past maxLength (Firefox order)', () => {
  it('then the input after compositionend keeps the refusal: the message stays and no change is emitted', () => {
    const onChange = vi.fn();
    const view = render(<RichTextEditor value="<p>abcd</p>" maxLength={5} onChange={onChange} />);
    const editor = view.getByTestId('editor-content');

    fireEvent.compositionStart(editor);
    editor.innerHTML = '<p>abcdかな</p>';
    fireEvent.input(editor, { isComposing: true });
    fireEvent.compositionEnd(editor);
    fireEvent.input(editor, { isComposing: false });

    expect(view.getByTestId('editor-limit-status').textContent).toBe('Character limit reached');
    expect(editor.innerHTML).toBe('<p>abcd</p>');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Given a composition that leaves a bold span (round 3 of #1260)', () => {
  it('then the value reaches the host once', () => {
    const onChange = vi.fn();
    const view = render(<RichTextEditor value="<p>ab</p>" onChange={onChange} />);

    composeLeaving(view.getByTestId('editor-content'), '<p>ab<span style="font-weight:700">cd</span></p>');

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('<p>abcd</p>');
  });
});

const caretAtEndOf = (text: Text) => {
  const range = document.createRange();
  range.setStart(text, text.length);
  range.collapse(true);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
};

describe('Given Bold toggled at the caret right after a composition, then a keystroke past the limit', () => {
  it('then the restore keeps the toggle', () => {
    const view = render(<RichTextEditor value="<p>ab</p>" maxLength={4} onChange={vi.fn()} />);
    const editor = view.getByTestId('editor-content');
    composeLeaving(editor, '<p>abか</p>');
    caretAtEndOf(editor.querySelector('p')?.firstChild as Text);

    fireEvent.click(view.getByTestId('toolbar-bold'));
    const toggled = editor.innerHTML;
    editor.querySelector('strong')?.append('xy');
    fireEvent.input(editor);

    expect(toggled).toContain('<strong>');
    expect(editor.innerHTML).toBe(toggled);
  });
});
