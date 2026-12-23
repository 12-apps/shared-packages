import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon';

describe('Icon size="text" (web)', () => {
  it('follows the text it is written in, and sits on its line', () => {
    render(<Icon name="Home" size="text" testID="glyph" />);
    const style = window.getComputedStyle(screen.getByTestId('glyph'));
    expect(style.fontSize).toBe('1.1em');
    expect(style.verticalAlign).toBe('-0.15em');
  });

  it('sets no vertical alignment at any other size', () => {
    render(<Icon name="Home" size="sm" testID="glyph" />);
    expect(window.getComputedStyle(screen.getByTestId('glyph')).verticalAlign).toBe('');
  });
});
