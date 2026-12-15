import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { useMeasure } from './useMeasure.native';

/**
 * `onLayout` under react-native-web is read from one shared ResizeObserver and
 * the element's offset box; jsdom lays nothing out, so both are supplied, and
 * the stub records what it is told to stop watching.
 */
const layout: { notify?: ResizeObserverCallback; unobserved: Element[] } = { unobserved: [] };

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(element: Element): void {
    layout.unobserved.push(element);
  }
  disconnect(): void {}
}

function layOut(element: HTMLElement, width: number, height: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

function Probe() {
  const { ref, width, height, onLayout } = useMeasure<View>();
  return (
    <View ref={ref} onLayout={onLayout} testID="box">
      <span data-testid="size">{`${String(width)}x${String(height)}`}</span>
    </View>
  );
}

describe('useMeasure (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('is null until the first layout, then the measured size, and follows a change', async () => {
    render(<Probe />);
    expect(screen.getByTestId('size')).toHaveTextContent('nullxnull');
    layOut(screen.getByTestId('box'), 480, 120);
    await waitFor(() => expect(screen.getByTestId('size')).toHaveTextContent('480x120'));
    layOut(screen.getByTestId('box'), 390, 200);
    await waitFor(() => expect(screen.getByTestId('size')).toHaveTextContent('390x200'));
  });

  it('hands the ref to the measured view', () => {
    const onRef = vi.fn<(view: View | null) => void>();
    function RefProbe({ report }: { report: (view: View | null) => void }) {
      const { ref, onLayout } = useMeasure<View>();
      React.useLayoutEffect(() => report(ref.current));
      return <View ref={ref} onLayout={onLayout} testID="ref-box" />;
    }
    render(<RefProbe report={onRef} />);
    expect(onRef).toHaveBeenLastCalledWith(screen.getByTestId('ref-box'));
  });

  it('stops observing the view on unmount', () => {
    const { unmount } = render(<Probe />);
    const box = screen.getByTestId('box');
    unmount();
    expect(layout.unobserved).toContain(box);
  });
});
