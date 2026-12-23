import { act, fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useRulerDrag } from './useRulerDrag';

const SCALE = { from: 6, to: 26, snap: 0.25, createHours: 4 };
/** 20 hours over 1000 px: 50 px an hour. */
const BOX = { left: 0, width: 1000 };
const BLOCK = { id: 'b', start: 10, end: 14 };

function held() {
  const onMove = vi.fn();
  const view = renderHook(() => useRulerDrag(SCALE, { onMove }));
  act(() => view.result.current.held.begin({ mode: 'move', rowId: 'r', block: BLOCK }, 250, BOX));
  return { onMove, api: () => view.result.current };
}

describe('a drag that is not the pointer’s', () => {
  it('follows what it is told and reports the hours once, on the drop', () => {
    const { onMove, api } = held();
    act(() => api().held.over(350));
    expect(api().drag).toMatchObject({ start: 12, end: 16, moved: true });
    expect(onMove).not.toHaveBeenCalled();
    act(() => api().held.drop());
    expect(onMove.mock.calls).toEqual([['b', 12, 16]]);
    expect(api().drag).toBeNull();
    expect(api().takeClick()).toBe(false);
  });

  it('reports nothing when it is abandoned', () => {
    const { onMove, api } = held();
    act(() => api().held.over(350));
    act(() => api().held.abort());
    act(() => api().held.drop());
    expect(api().drag).toBeNull();
    expect(onMove).not.toHaveBeenCalled();
  });

  it('does not listen to the window’s pointer', () => {
    const { onMove, api } = held();
    act(() => api().held.over(350));
    fireEvent.pointerMove(window, { clientX: 700, buttons: 0 });
    fireEvent.pointerUp(window, { clientX: 700 });
    expect(api().drag).toMatchObject({ start: 12, end: 16 });
    expect(onMove).not.toHaveBeenCalled();
  });
});
