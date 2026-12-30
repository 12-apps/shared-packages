/** Where `revealKey` brings a box on the web: `align`, and the room under it (`scrollMarginBottom`). */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockReset();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
});
afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

describe('Box revealKey with a place', () => {
  it.each([
    ['start', { block: 'start' }],
    ['nearest', { block: 'nearest' }],
    [undefined, { block: 'nearest' }],
  ] as const)('align %s', (align, asked) => {
    render(<Box revealKey={{ key: 1, align }}>Loja</Box>);
    expect(scrollIntoView.mock.calls).toEqual([[asked]]);
  });

  it('moves for a new key only: not for a new object, nor another align', () => {
    const { rerender } = render(<Box revealKey={{ key: 1, align: 'start' }}>Loja</Box>);
    rerender(<Box revealKey={{ key: 1, align: 'start' }}>Loja</Box>);
    rerender(<Box revealKey={{ key: 1, align: 'nearest' }}>Loja</Box>);
    rerender(<Box revealKey={1}>Loja</Box>);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    rerender(<Box revealKey={{ key: 2, align: 'start' }}>Loja</Box>);
    expect(scrollIntoView.mock.calls).toEqual([[{ block: 'start' }], [{ block: 'start' }]]);
    rerender(<Box revealKey={{ key: 3, align: 'nearest' }}>Loja</Box>);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' });
  });
});

describe('Box scrollMarginBottom', () => {
  it('keeps that many spacing units under the box, and is no attribute', () => {
    render(<Box scrollMarginBottom={7} dataTestId="box" />);
    const box = screen.getByTestId('box');
    expect(getComputedStyle(box).scrollMarginBottom).toBe('56px');
    expect(box).not.toHaveAttribute('scrollmarginbottom');
    expect(BOX_BASE_KEYS).toContain('scrollMarginBottom');
  });

  it('writes nothing unset', () => {
    render(<Box dataTestId="box" />);
    expect(getComputedStyle(screen.getByTestId('box')).scrollMarginBottom).toBe('');
  });
});
