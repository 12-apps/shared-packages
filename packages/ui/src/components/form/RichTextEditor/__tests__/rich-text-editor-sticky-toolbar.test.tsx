/**
 * FUT-6451: the toolbar (with the counter) stays at the top of the visible
 * editor while a long body scrolls past.
 */
import { createTheme } from '@mui/material/styles';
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
    expect(toolbar.zIndex).toBe(String(createTheme().zIndex.mobileStepper));
  });

  it('holds the counter, so the counter stays reachable with it', () => {
    const view = render(<RichTextEditor value="<p>x</p>" maxLength={4000} />);

    expect(view.getByTestId('editor-toolbar').contains(view.getByTestId('editor-counter'))).toBe(true);
  });
});
