import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { FactList } from './FactList.native';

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

const facts = [
  { key: 'a', label: 'State', value: 'On', dataTestId: 'va' },
  { key: 'b', label: 'Model', value: 'X1', dataTestId: 'vb' },
];

describe('FactList (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('is a list of pairs, stacked before it is measured', () => {
    render(<FactList facts={facts} testID="facts" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByRole('listitem')[0]).not.toHaveStyle({ flexDirection: 'row' });
    expect(screen.getByTestId('vb')).toHaveTextContent('X1');
  });

  it('puts each value beside its label once it is wide enough', async () => {
    render(<FactList facts={facts} testID="facts" stackBelow={444} />);
    layOut(screen.getByTestId('facts'), 520);
    await waitFor(() => expect(screen.getAllByRole('listitem')[0]).toHaveStyle({ flexDirection: 'row', gap: '16px' }));
  });
});
