import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WidthQuery } from './WidthQuery';

type Callback = (entries: Array<{ contentRect: { width: number } }>) => void;

describe('WidthQuery (web)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('draws the children with the width read before paint, then follows a resize', () => {
    const observed: { notify?: Callback } = {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: Callback) {
          observed.notify = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 480 } as DOMRect);
    const { unmount } = render(<WidthQuery dataTestId="q">{(width) => <span data-testid="w">{String(width)}</span>}</WidthQuery>);
    expect(screen.getByTestId('w')).toHaveTextContent('480');
    act(() => observed.notify?.([{ contentRect: { width: 400 } }]));
    expect(screen.getByTestId('w')).toHaveTextContent('400');
    unmount();
    expect(disconnect).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('still reads the first width where there is no ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 300 } as DOMRect);
    render(<WidthQuery>{(width) => <span data-testid="w">{String(width)}</span>}</WidthQuery>);
    expect(screen.getByTestId('w')).toHaveTextContent('300');
    spy.mockRestore();
  });
});
