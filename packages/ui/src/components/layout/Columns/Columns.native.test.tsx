import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Columns } from './Columns.native';

/**
 * The native half measures itself: `onLayout`, which react-native-web reads
 * from one ResizeObserver and the element's offset box. jsdom lays nothing
 * out, so both are supplied, as the Dialog keyboard test does.
 */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 200 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const twoColumns = () => (
  <Columns columns={[3, 2]} from={760} gap={2} align="start" dataTestId="cols">
    <div data-testid="a">a</div>
    <div data-testid="b">b</div>
    <div data-testid="c">c</div>
  </Columns>
);

/** The row a column's child sits in: its column view's parent. */
const rowOf = (id: string) => screen.getByTestId(id).parentElement?.parentElement as HTMLElement;

describe('Columns (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('is one column before it has measured itself, the web narrow default', () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    expect(screen.getByTestId('a').parentElement).toBe(box);
    expect(box).toHaveStyle({ gap: '16px' });
  });

  it('stays one column below its threshold (390)', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 390);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByTestId('b').parentElement).toBe(box);
  });

  it('sits side by side in its fractions from the threshold (1280), extra children in a new row', async () => {
    render(twoColumns());
    layOut(screen.getByTestId('cols'), 1280);
    await waitFor(() => expect(screen.getByTestId('a').parentElement).not.toBe(screen.getByTestId('cols')));
    const row = rowOf('a');
    expect(row).toHaveStyle({ flexDirection: 'row', columnGap: '16px', alignItems: 'flex-start' });
    expect(rowOf('b')).toBe(row);
    expect(rowOf('c')).not.toBe(row);
    expect(screen.getByTestId('a').parentElement).toHaveStyle({ flexGrow: '3', flexBasis: '0px', minWidth: '0px' });
    expect(screen.getByTestId('b').parentElement).toHaveStyle({ flexGrow: '2' });
  });

  it('goes back to one column when the box narrows again', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 760);
    await waitFor(() => expect(screen.getByTestId('a').parentElement).not.toBe(box));
    layOut(box, 759);
    await waitFor(() => expect(screen.getByTestId('a').parentElement).toBe(box));
  });
});
