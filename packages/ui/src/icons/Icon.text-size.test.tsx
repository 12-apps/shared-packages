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

describe('Icon inline (web)', () => {
  it.each([
    ['px(24)', '24px'],
    [24, '1.5rem'],
    ['sm', '1.25rem'],
  ] as const)('size %s keeps its size and drops by the size of the text, not by its own', (size, drawn) => {
    render(<Icon name="Home" size={size} inline testID="glyph" />);
    const { width, height, fontSize, verticalAlign } = window.getComputedStyle(screen.getByTestId('glyph'));
    expect({ width, height, fontSize, verticalAlign }).toEqual({
      width: drawn, height: drawn, fontSize: 'inherit', verticalAlign: '-0.15em',
    });
  });

  it('adds nothing to size="text"', () => {
    render(<Icon name="Home" size="text" inline testID="glyph" />);
    const style = window.getComputedStyle(screen.getByTestId('glyph'));
    expect([style.fontSize, style.verticalAlign]).toEqual(['1.1em', '-0.15em']);
  });
});

describe('Icon size="px(N)" (web)', () => {
  it('is that very px, where the same number is a rem that grows with the text', () => {
    render(
      <>
        <Icon name="Home" size="px(20)" testID="fixed" />
        <Icon name="Home" size={20} testID="number" />
      </>,
    );
    expect(window.getComputedStyle(screen.getByTestId('fixed')).fontSize).toBe('20px');
    expect(window.getComputedStyle(screen.getByTestId('number')).fontSize).toBe('1.25rem');
  });
});
