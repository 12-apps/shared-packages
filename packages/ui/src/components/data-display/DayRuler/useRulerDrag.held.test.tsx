import { act, fireEvent, renderHook } from '@testing-library/react';
import type { PointerEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { DayRulerBlock } from './DayRuler.types';
import { useRulerDrag } from './useRulerDrag';

const SCALE = { from: 6, to: 26, snap: 0.25, createHours: 4 };
/** 20 hours over 1000 px: 50 px an hour. */
const BOX = { left: 0, width: 1000 };
const BLOCK: DayRulerBlock = { id: 'b', start: 10, end: 14, label: '10h–14h', tone: 'late' };

function held() {
  const onMove = vi.fn();
  const view = renderHook(() => useRulerDrag(SCALE, { onMove }, () => true));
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

  it('does not listen to the window’s pointer after a mouse drag either', () => {
    const onMove = vi.fn();
    const view = renderHook(() => useRulerDrag(SCALE, { onMove }, () => true));
    const api = () => view.result.current;
    const track = { closest: () => ({ getBoundingClientRect: () => BOX }) };
    const press = { pointerType: 'mouse', button: 0, clientX: 250, currentTarget: track, stopPropagation: vi.fn() };
    act(() => api().startBlock(press as unknown as PointerEvent<Element>, 'r', BLOCK, 'move'));
    // jsdom has no PointerEvent: a mouse event of that name keeps `clientX`.
    fireEvent(window, new MouseEvent('pointermove', { clientX: 300, buttons: 1 }));
    fireEvent.pointerUp(window);
    expect(onMove.mock.calls).toEqual([['b', 11, 15]]);
    expect(api().drag).toBeNull();

    act(() => api().held.begin({ mode: 'move', rowId: 'r', block: BLOCK }, 250, BOX));
    act(() => api().held.over(350));
    fireEvent.pointerUp(window);
    expect(api().drag).toMatchObject({ start: 12, end: 16, moved: true });
    expect(onMove).toHaveBeenCalledTimes(1);
  });
});
