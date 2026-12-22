import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text, View } from 'react-native';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { splitToFit, useMeasuredWidth } from './index.native';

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

const PARTS = 'Itens Serviço Gorjeta Desconto Entrega Taxa';

function Row({ spread }: { spread: boolean }) {
  const { width, onLayout, measureProps } = useMeasuredWidth();
  const split = splitToFit(PARTS.split(' '), {
    widthOf: () => 70,
    keyOf: (part) => part,
    gap: 8,
    available: width || Number.POSITIVE_INFINITY,
    overflowCost: 40,
  });
  return (
    <View testID="row" {...(spread ? measureProps : { onLayout })}>
      <Text testID="width">{String(width)}</Text>
      <Text testID="inline">{split.inline.join(' ')}</Text>
      <Text testID="overflow">{split.overflow.join(' ')}</Text>
    </View>
  );
}

describe('Overflow (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('is 0 wide until the first layout, so nothing is degraded', () => {
    render(<Row spread={false} />);
    expect(screen.getByTestId('width')).toHaveTextContent('0');
    expect(screen.getByTestId('inline')).toHaveTextContent(PARTS);
  });

  it.each([
    [320, 'Itens Serviço Gorjeta', 'Desconto Entrega Taxa'],
    [390, 'Itens Serviço Gorjeta Desconto', 'Entrega Taxa'],
  ])('at %i keeps what fits and folds the rest', async (width, inline, overflow) => {
    render(<Row spread={false} />);
    layOut(screen.getByTestId('row'), width);
    await waitFor(() => expect(screen.getByTestId('width')).toHaveTextContent(String(width)));
    expect(screen.getByTestId('inline').textContent).toBe(inline);
    expect(screen.getByTestId('overflow').textContent).toBe(overflow);
  });

  it("reports the laid-out width as it is, the view's horizontal padding included", async () => {
    const seen: { ref?: React.RefObject<View | null> } = {};
    function Padded() {
      const { ref, width, measureProps } = useMeasuredWidth();
      seen.ref = ref;
      return (
        <View testID="row" {...measureProps} style={{ paddingHorizontal: 24 }}>
          <Text testID="width">{String(width)}</Text>
        </View>
      );
    }
    render(<Padded />);
    expect(seen.ref?.current).toBe(screen.getByTestId('row'));
    layOut(screen.getByTestId('row'), 390);
    await waitFor(() => expect(screen.getByTestId('width').textContent).toBe('390'));
  });

  it('follows a resize through measureProps', async () => {
    render(<Row spread />);
    layOut(screen.getByTestId('row'), 390);
    await waitFor(() => expect(screen.getByTestId('width')).toHaveTextContent('390'));
    layOut(screen.getByTestId('row'), 320);
    await waitFor(() => expect(screen.getByTestId('width')).toHaveTextContent('320'));
    expect(screen.getByTestId('overflow').textContent).toBe('Desconto Entrega Taxa');
  });
});
