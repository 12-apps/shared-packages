import { renderHook } from '@testing-library/react';
import type { LayoutChangeEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { useLayoutWidth } from './Box.width.native';

const layoutAt = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } }) as LayoutChangeEvent;

describe('Box onWidthChange (native)', () => {
  it("reports the layout width once known and on each change, never the same width twice, after the caller's own onLayout", () => {
    const order: string[] = [];
    const onWidthChange = vi.fn((width: number) => order.push(`width ${width}`));
    const onLayout = vi.fn(() => order.push('onLayout'));
    const { result } = renderHook(() => useLayoutWidth(onWidthChange, onLayout));
    result.current!(layoutAt(480));
    result.current!(layoutAt(480));
    result.current!(layoutAt(390));
    expect(onWidthChange.mock.calls).toEqual([[480], [390]]);
    expect(onLayout).toHaveBeenCalledTimes(3);
    expect(order.slice(0, 2)).toEqual(['onLayout', 'width 480']);
  });

  it("with no callback, hands back the caller's onLayout untouched", () => {
    const onLayout = vi.fn();
    expect(renderHook(() => useLayoutWidth(undefined, onLayout)).result.current).toBe(onLayout);
    expect(renderHook(() => useLayoutWidth(undefined, undefined)).result.current).toBeUndefined();
  });
});
