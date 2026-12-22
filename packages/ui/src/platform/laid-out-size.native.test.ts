import type { View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { laidOutSize, watchSize } from './laid-out-size.native';

const node = (offset: [number, number], rect: [number, number]): View =>
  ({
    offsetWidth: offset[0],
    offsetHeight: offset[1],
    getBoundingClientRect: () => ({ width: rect[0], height: rect[1] }),
  }) as unknown as View;

describe('laidOutSize', () => {
  it('keeps the fractions the offsets round away', () => {
    expect(laidOutSize(node([390, 36], [389.6, 36.33]))).toEqual({ width: 389.6, height: 36.33 });
  });

  it('is the view’s own size inside a scaled one', () => {
    expect(laidOutSize(node([390, 36], [351, 32.4]))).toEqual({ width: 390, height: 36 });
  });

  it('says nothing where nothing is laid out', () => {
    expect(laidOutSize(null)).toBeNull();
    expect(laidOutSize(node([0, 0], [0, 0]))).toBeNull();
    expect(laidOutSize({} as View)).toBeNull();
  });
});

describe('watchSize', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('watches the view until it is stopped', () => {
    const [observe, disconnect, listener] = [vi.fn(), vi.fn(), vi.fn()];
    const made = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = disconnect;
        constructor(notify: () => void) {
          made(notify);
        }
      },
    );
    const view = node([390, 0], [390, 0]);
    const stop = watchSize(view, listener);
    expect(made).toHaveBeenCalledWith(listener);
    expect(observe).toHaveBeenCalledWith(view);
    stop();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('is quiet with no observer, as on a device, and with no view', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    expect(() => watchSize(node([390, 0], [390, 0]), vi.fn())()).not.toThrow();
    expect(() => watchSize(null, vi.fn())()).not.toThrow();
  });
});
