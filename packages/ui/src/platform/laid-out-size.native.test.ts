import type { View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { laidOutSize } from './laid-out-size.native';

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
