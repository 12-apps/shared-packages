import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PRODUCT_CODE_FORMATS } from './QrCamera.base';
import { AIM, belowAimTop } from './QrCamera.metrics';
import { QrCamera } from './QrCamera.native';

/**
 * THE NATIVE `belowAim` SLOT (FUT-7636): where it sits, from the pane's and
 * the slot's measured sizes. Its own file because `onLayout` under
 * react-native-web is read from ONE shared ResizeObserver, created on the first
 * `onLayout` rendered, and this file stubs it before that.
 */
/** What the device holds for the camera permission: none asked yet, unless a case sets it. */
const device = vi.hoisted(() => ({ permission: null as { granted: boolean; canAskAgain: boolean } | null }));

vi.mock('expo-camera', () => ({
  useCameraPermissions: () => [device.permission, async () => ({ granted: false, canAskAgain: false })],
  CameraView: () => null,
}));

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: Element, width: number, height: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
beforeEach(() => {
  device.permission = null;
});
afterAll(() => vi.unstubAllGlobals());

const slot = (): HTMLElement => {
  const found = screen.getByTestId('cam-below-aim').firstElementChild;
  if (!(found instanceof HTMLElement)) throw new Error('no belowAim slot');
  return found;
};

/** The /tables phone pane: wide and short, with a square frame at half the shorter side. */
function shortWidePane(): void {
  render(
    <QrCamera active={false} aimRatio={0.5} onRead={() => undefined} dataTestId="cam" belowAim={<span>Long verdict</span>} />,
  );
  layOut(screen.getByTestId('cam'), 390, 318);
}

describe('belowAimTop', () => {
  const pane = { height: 318 };
  const aim = { height: 159 };

  it('sits on the frame’s lower edge while the slot fits under it', () => {
    expect(belowAimTop(pane, aim, 40)).toBe(238.5);
  });

  it('rides up over the frame, ending the gap above the bottom, when it does not', () => {
    expect(belowAimTop(pane, aim, 120)).toBe(318 - 120 - AIM.belowGap);
  });

  it('never goes above the pane', () => {
    expect(belowAimTop(pane, aim, 400)).toBe(0);
  });
});

describe('QrCamera (native): belowAim', () => {
  it('draws the slot in its own layer, outside the frame, once the pane is measured', async () => {
    shortWidePane();
    await waitFor(() => expect(screen.getByText('Long verdict')).toBeTruthy());
    expect(slot().contains(screen.getByText('Long verdict'))).toBe(true);
    expect(screen.getByTestId('cam-reticle').contains(screen.getByText('Long verdict'))).toBe(false);
    expect(screen.getByTestId('cam-reticle').getAttribute('aria-hidden')).toBe('true');
  });

  it('starts on the frame’s lower edge, and stays there for a slot that fits', async () => {
    shortWidePane();
    await waitFor(() => expect(slot().style.top).toBe('238.5px'));
    layOut(slot(), 390, 40);
    await waitFor(() => expect(slot().style.top).toBe('238.5px'));
  });

  it('rides up over the frame for a slot taller than the room under it', async () => {
    shortWidePane();
    await waitFor(() => expect(slot().style.top).toBe('238.5px'));
    layOut(slot(), 390, 120);
    await waitFor(() => expect(slot().style.top).toBe(`${318 - 120 - AIM.belowGap}px`));
  });

  it('reads the band’s height for a 1D ask', async () => {
    render(
      <QrCamera active={false} formats={PRODUCT_CODE_FORMATS} onRead={() => undefined} dataTestId="cam" belowAim="x" />,
    );
    layOut(screen.getByTestId('cam'), 390, 318);
    // 88% of 390 is 343.2 across, 137.28 high: (318 + 137.28) / 2.
    await waitFor(() => expect(Number.parseFloat(slot().style.top)).toBeCloseTo(227.64, 5));
  });

  it('goes with the frame on a fault', async () => {
    Object.assign(device, { permission: { granted: false, canAskAgain: false } });
    const onFault = vi.fn();
    const { rerender } = render(
      <QrCamera active={false} onRead={() => undefined} onFault={onFault} dataTestId="cam" belowAim="x" />,
    );
    layOut(screen.getByTestId('cam'), 390, 318);
    await waitFor(() => expect(screen.getByTestId('cam-below-aim')).toBeTruthy());
    rerender(<QrCamera active onRead={() => undefined} onFault={onFault} dataTestId="cam" belowAim="x" />);
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('denied'));
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- the layer was drawn above, and the fault is reported after the render that drops it.
    expect(screen.queryByTestId('cam-below-aim')).toBeNull();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- same render as the layer.
    expect(screen.queryByTestId('cam-reticle')).toBeNull();
  });

  it('draws no layer without belowAim', async () => {
    render(<QrCamera active={false} onRead={() => undefined} dataTestId="cam" />);
    layOut(screen.getByTestId('cam'), 390, 318);
    await waitFor(() => expect(screen.getByTestId('cam-reticle')).toBeTruthy());
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- the frame is drawn above, in the same render.
    expect(screen.queryByTestId('cam-below-aim')).toBeNull();
  });
});
