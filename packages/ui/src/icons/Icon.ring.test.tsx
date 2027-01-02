import { ThemeProvider, createTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon';
import type { IconGlyph } from './Icon.types';

const ringOf = (share: number): IconGlyph => ({
  name: 'Ring',
  box: 64,
  paths: [],
  strokeWidth: 4,
  circles: [{ r: 29, strength: 0.32 }, { r: 29, share }],
});

const ring = (): Element => screen.getByTestId('ring');
const circles = (): Element[] => Array.from(ring().querySelectorAll('circle'));
const read = (circle: Element | undefined, names: string[]) => names.map((name) => circle?.getAttribute(name) ?? null);

describe('Icon, a glyph with circles (web)', () => {
  it('draws them round the middle of the glyph\'s own box, as lines', () => {
    render(<Icon glyph={ringOf(0.25)} size="px(64)" color="rgb(1, 2, 3)" testID="ring" />);
    expect(ring().getAttribute('viewBox')).toBe('0 0 64 64');
    expect(circles()).toHaveLength(2);
    for (const circle of circles()) {
      expect(read(circle, ['cx', 'cy', 'r', 'fill', 'stroke', 'stroke-width'])).toEqual(['32', '32', '29', 'none', 'currentColor', '4']);
    }
    expect(read(circles()[0], ['stroke-opacity', 'stroke-dasharray'])).toEqual(['0.32', null]);
  });

  it('draws a share of the lap, clockwise from the top', () => {
    render(<Icon glyph={ringOf(0.25)} testID="ring" />);
    const [drawn = 0, gap = 0] = (circles()[1]?.getAttribute('stroke-dasharray') ?? '').split(' ').map(Number);
    expect(drawn / gap).toBeCloseTo(0.25, 6);
    expect(gap).toBeCloseTo(2 * Math.PI * 29, 6);
    expect(circles()[1]?.getAttribute('transform')).toBe('rotate(-90 32 32)');
  });

  it('lets a press through to the control under it, unless it has a name of its own', () => {
    const { rerender } = render(<Icon glyph={ringOf(1)} testID="ring" />);
    expect(getComputedStyle(ring()).pointerEvents).toBe('none');
    rerender(<Icon glyph={ringOf(1)} label="Metade do tempo" testID="ring" />);
    expect(getComputedStyle(ring()).pointerEvents).not.toBe('none');
  });

  it('leaves a glyph of paths in the 24 box, taking a press as before', () => {
    render(<Icon name="Close" testID="ring" />);
    expect(ring().getAttribute('viewBox')).toBe('0 0 24 24');
    expect(getComputedStyle(ring()).pointerEvents).not.toBe('none');
  });

  it('draws in the ink that reads on a fill of its role', () => {
    const theme = createTheme({ palette: { success: { main: '#065F46', contrastText: 'rgb(250, 240, 230)' } } });
    render(
      <ThemeProvider theme={theme}>
        <Icon glyph={ringOf(1)} color="success" ink="onFill" testID="ring" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(ring()).color).toBe('rgb(250, 240, 230)');
  });

  it.each([
    ['light', undefined, 'rgba(0, 0, 0, 0.87)'],
    ['dark', undefined, 'rgba(0, 0, 0, 0.87)'],
    ['light', 'success', 'rgb(100, 200, 40)'],
    ['dark', 'success', 'rgb(65, 130, 26)'],
  ] as const)('on white, by %s, draws %s in an ink that reads there', (mode, color, ink) => {
    const theme = createTheme({ palette: { mode, success: { main: 'rgb(100, 200, 40)' } } });
    render(
      <ThemeProvider theme={theme}>
        <Icon name="Close" color={color} ink="onWhite" testID="ring" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(ring()).color).toBe(ink);
  });
});
