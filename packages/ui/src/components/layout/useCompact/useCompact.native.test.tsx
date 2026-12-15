import { renderHook } from '@testing-library/react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCompact } from './useCompact.native';

afterEach(() => vi.restoreAllMocks());

const windowOf = (width: number) =>
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });

describe('useCompact (native)', () => {
  it('is true under the width and false from it up', () => {
    windowOf(390);
    expect(renderHook(() => useCompact(600)).result.current).toBe(true);
    windowOf(599);
    expect(renderHook(() => useCompact(600)).result.current).toBe(true);
    windowOf(600);
    expect(renderHook(() => useCompact(600)).result.current).toBe(false);
    windowOf(1280);
    expect(renderHook(() => useCompact(600)).result.current).toBe(false);
  });
});
