import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Dimensions } from 'react-native';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { fillCount } from './box-grid';

/** `columns={{ min }}`: as many equal columns as fit (FUT-7354, FUT-7355), native half, from the measured width. */

const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
/** jsdom lays nothing out: the box's width is supplied. */
function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 120 });
  act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
}

const draw = (props: Partial<BoxProps>) =>
  render(
    <Box columns={{ min: '11em', atLeast: 2 }} columnGap={2} dataTestId="grid" {...props}>
      {['a', 'b', 'c', 'd', 'e'].map((name) => <div key={name} data-testid={name} />)}
    </Box>,
  );
const cellOf = (id: string): HTMLElement => screen.getByTestId(id).parentElement as HTMLElement;
/** The share of the row each cell may take, to a tenth of a percent. */
const shares = (): number[] => ['a', 'b', 'c', 'd', 'e'].map((id) => Math.round(Number.parseFloat(cellOf(id).style.maxWidth || getComputedStyle(cellOf(id)).maxWidth) * 10) / 10);

describe('fillCount', () => {
  it.each([
    // 11em is 176: a column fits each time 176 more and a gap of 16 do.
    [320, 2], [367, 2], [368, 2], [559, 2], [560, 3], [752, 4], [0, 2],
  ])('a row of %s holds %s', (width, count) => expect(fillCount({ min: '11em', atLeast: 2 }, width, 16, 16)).toBe(count));

  it('keeps one column where nothing asks for two, and reads a px min as it is', () => {
    expect(fillCount({ min: 120 }, 100, 8, 16)).toBe(1);
    expect(fillCount({ min: 120 }, 248, 8, 16)).toBe(2);
  });

  it('adds the px of a min of em and px', () => {
    // 4.25em and 11px are 79: three and two gaps of 8 take 253.
    expect(fillCount({ min: '4.25em + 11px' }, 253, 8, 16)).toBe(3);
    expect(fillCount({ min: '4.25em + 11px' }, 252, 8, 16)).toBe(2);
  });

  it('never counts more than atMost, nor fewer than atLeast', () => {
    const three = { min: '4.25em + 11px', atMost: 3 } as const;
    expect([252, 253, 400, 4000].map((width) => fillCount(three, width, 8, 16))).toEqual([2, 3, 3, 3]);
    expect(fillCount(three, 4000, 0, 16)).toBe(3);
    expect(fillCount({ min: 10, atLeast: 2, atMost: 1 }, 400, 8, 16)).toBe(2);
  });

  it('never counts without end on a min of nothing', () => {
    expect(fillCount({ min: 0 }, 100, 0, 16)).toBe(100);
    expect(fillCount({ min: 120, atLeast: Number.NaN }, 100, 8, 16)).toBe(1);
  });
});

describe('Box columns={{ min }} (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => vi.restoreAllMocks());

  it('stacks until measured, then draws as many equal columns as fit', async () => {
    draw({});
    const grid = screen.getByTestId('grid');
    expect(grid).toHaveStyle({ flexDirection: 'column' });
    layOut(grid, 752);
    await waitFor(() => expect(grid).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap', columnGap: '16px' }));
    // (752 - 3 gaps of 16) / 4 = 176, 23.4% of the row; the fifth child too, on the next line.
    expect(shares()).toEqual([23.4, 23.4, 23.4, 23.4, 23.4]);
  });

  it('keeps atLeast columns in a row too narrow for them', async () => {
    draw({});
    layOut(screen.getByTestId('grid'), 200);
    // (200 - 16) / 2 = 92, 46% of the row.
    await waitFor(() => expect(shares()).toEqual([46, 46, 46, 46, 46]));
  });

  it('an em follows the device\'s font scale', async () => {
    vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 2 });
    draw({});
    layOut(screen.getByTestId('grid'), 752);
    // 11em is 352 there: two columns, (752 - 16) / 2 = 368, 48.9%.
    await waitFor(() => expect(shares()).toEqual([48.9, 48.9, 48.9, 48.9, 48.9]));
  });

  it('recounts when the reader changes the text size, and only an em listens for it', async () => {
    const size = { fontScale: 1 };
    const listeners = new Set<() => void>();
    vi.spyOn(Dimensions, 'get').mockImplementation(() => ({ width: 1280, height: 800, scale: 1, ...size }));
    vi.spyOn(Dimensions, 'addEventListener').mockImplementation(((_type: string, changed: () => void) => {
      listeners.add(changed);
      return { remove: () => void listeners.delete(changed) };
    }) as unknown as typeof Dimensions.addEventListener);
    const px = draw({ columns: { min: 176, atLeast: 2 } });
    const count = draw({ columns: 2 });
    expect(listeners.size).toBe(0);
    px.unmount();
    count.unmount();
    const drawn = draw({});
    expect(listeners.size).toBe(1);
    layOut(screen.getByTestId('grid'), 752);
    await waitFor(() => expect(shares()[0]).toBe(23.4));
    size.fontScale = 2;
    act(() => listeners.forEach((changed) => changed()));
    expect(shares()[0]).toBe(48.9);
    drawn.unmount();
    expect(listeners.size).toBe(0);
  });

  it('works under below', async () => {
    render(
      <Box container="lane" dataTestId="lane">
        <Box columns={1} columnGap={2} below={{ width: 800, container: 'lane', columns: { min: '11em', atLeast: 2 } }} dataTestId="grid">
          {['a', 'b', 'c', 'd', 'e'].map((name) => <div key={name} data-testid={name} />)}
        </Box>
      </Box>,
    );
    layOut(screen.getByTestId('grid'), 752);
    await waitFor(() => expect(shares()[0]).toBe(100));
    layOut(screen.getByTestId('lane'), 752);
    await waitFor(() => expect(shares()[0]).toBe(23.4));
  });
});
