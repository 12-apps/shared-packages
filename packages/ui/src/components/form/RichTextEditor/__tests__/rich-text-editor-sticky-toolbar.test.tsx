/**
 * FUT-6451: the toolbar (with the counter) stays at the top of the visible
 * editor while a long body scrolls past.
 */
import { render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

describe('Given a long body, the toolbar', () => {
  it('sticks to the top of the editor, above the text, with its own background', () => {
    const view = render(<RichTextEditor value="<p>x</p>" maxLength={4000} height="auto" />);
    const toolbar = getComputedStyle(view.getByTestId('editor-toolbar'));

    expect(toolbar.position).toBe('sticky');
    expect(toolbar.top).toBe('0px');
    expect(toolbar.zIndex).toBe('1');
  });

  it('keeps its layers inside the editor, so a host overlay still covers it', () => {
    const view = render(<RichTextEditor value="<p>x</p>" />);
    const shell = view.getByTestId('editor-toolbar').parentElement as HTMLElement;

    expect(getComputedStyle(shell).isolation).toBe('isolate');
    expect(Number(getComputedStyle(view.getByTestId('editor-toolbar')).zIndex)).toBeLessThan(10);
  });

  it('takes its parent\'s width, since its own content gives it none', () => {
    const shell = getComputedStyle(render(<RichTextEditor value="" />).getByTestId('rich-text-editor'));

    expect(shell).toMatchObject({ containerType: 'inline-size', width: '100%', boxSizing: 'border-box' });
  });

  it('holds the counter, so the counter stays reachable with it', () => {
    const view = render(<RichTextEditor value="<p>x</p>" maxLength={4000} />);

    expect(view.getByTestId('editor-toolbar').contains(view.getByTestId('editor-counter'))).toBe(true);
  });
});
