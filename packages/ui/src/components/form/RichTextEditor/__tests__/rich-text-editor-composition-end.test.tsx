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

describe('Given a composition whose input came after its end (Firefox)', () => {
  it('then the end handles nothing twice and the value is the composed text', () => {
    const onValue = vi.fn();
    const view = render(<Controlled onValue={onValue} />);
    const editor = view.getByTestId('editor-content');

    fireEvent.compositionStart(editor);
    fireEvent.compositionEnd(editor);
    editor.innerHTML = '<p>Olá か</p>';
    fireEvent.input(editor, { isComposing: false });

    expect(onValue).toHaveBeenCalledTimes(1);
    expect(onValue).toHaveBeenLastCalledWith('<p>Olá か</p>');
  });
});
