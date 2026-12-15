import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { WidthQuery } from './WidthQuery.native';

/**
 * `onLayout` under react-native-web is read from one ResizeObserver and the
 * element's offset box; jsdom lays nothing out, so both are supplied.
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
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 40 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

describe('WidthQuery (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('draws null until the first layout, then the measured width, and follows a change', async () => {
    render(<WidthQuery testID="q">{(width) => <span data-testid="w">{String(width)}</span>}</WidthQuery>);
    expect(screen.getByTestId('w')).toHaveTextContent('null');
    layOut(screen.getByTestId('q'), 480);
    await waitFor(() => expect(screen.getByTestId('w')).toHaveTextContent('480'));
    layOut(screen.getByTestId('q'), 390);
    await waitFor(() => expect(screen.getByTestId('w')).toHaveTextContent('390'));
  });
});
