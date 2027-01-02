import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon.native';
import type { IconGlyph } from './Icon.types';
import { UiProvider } from '../provider/UiProvider.native';
import { createUiTheme } from '../tokens/theme';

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

describe('Icon, a glyph with circles (native)', () => {
  it('draws them round the middle of the glyph\'s own box, as lines', () => {
    render(<Icon glyph={ringOf(0.25)} size="px(64)" color="rgb(1, 2, 3)" testID="ring" />);
    expect(ring().getAttribute('viewBox')).toBe('0 0 64 64');
    expect(circles()).toHaveLength(2);
    for (const circle of circles()) {
      expect(read(circle, ['cx', 'cy', 'r', 'fill', 'stroke', 'stroke-width'])).toEqual(['32', '32', '29', 'none', 'rgb(1, 2, 3)', '4']);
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
    const theme = createUiTheme({ palette: { primary: '#FACC15' } });
    render(
      <UiProvider theme={theme}>
        <Icon glyph={ringOf(1)} color="primary" ink="onFill" testID="ring" />
      </UiProvider>,
    );
    const { main, contrastText } = theme.palette.primary;
    expect(contrastText).not.toBe(main);
    expect(circles()[0]?.getAttribute('stroke')).toBe(contrastText);
  });

  it.each(['light', 'dark'] as const)('on white, by %s, draws the body ink of the day', (mode) => {
    render(
      <UiProvider theme={createUiTheme({ mode })}>
        <Icon glyph={ringOf(1)} ink="onWhite" testID="ring" />
      </UiProvider>,
    );
    expect(circles()[0]?.getAttribute('stroke')).toBe('rgba(0, 0, 0, 0.87)');
  });
});
