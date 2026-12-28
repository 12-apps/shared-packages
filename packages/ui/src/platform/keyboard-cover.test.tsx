import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useKeyboardCover } from './keyboard-cover';

/** The visual viewport of a phone whose window is 800 px tall. */
class Viewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  scale = 1;
  change(over: Partial<Pick<Viewport, 'height' | 'offsetTop' | 'scale'>>, event = 'resize'): void {
    Object.assign(this, over);
    act(() => void this.dispatchEvent(new Event(event)));
  }
}

describe('useKeyboardCover', () => {
  let view: Viewport;
  beforeEach(() => {
    view = new Viewport();
    vi.stubGlobal('visualViewport', view);
    vi.stubGlobal('innerHeight', 800);
  });
  afterEach(() => vi.unstubAllGlobals());
  const cover = () => renderHook(() => useKeyboardCover()).result;

  it('is what an open keyboard hides, and 0 again once it closes', () => {
    const covered = cover();
    expect(covered.current).toBe(0);
    view.change({ height: 500 });
    expect(covered.current).toBe(300);
    view.change({ height: 800 });
    expect(covered.current).toBe(0);
  });

  it('counts only the bottom of a page the keyboard has pushed up', () => {
    const covered = cover();
    view.change({ height: 500, offsetTop: 120 }, 'scroll');
    expect(covered.current).toBe(180);
  });

  it.each([
    ['a browser bar', { height: 701 }],
    ['a pinch', { height: 400, scale: 2 }],
  ])('is 0 for %s', (_, over) => {
    const covered = cover();
    view.change(over);
    expect(covered.current).toBe(0);
  });

  it('is 0 where there is no visual viewport, and on a server', () => {
    vi.stubGlobal('visualViewport', undefined);
    expect(cover().current).toBe(0);
    const Shown = () => <i>{useKeyboardCover()}</i>;
    expect(renderToString(<Shown />)).toBe('<i>0</i>');
  });

  it('stops listening on unmount', () => {
    const off = vi.spyOn(view, 'removeEventListener');
    renderHook(() => useKeyboardCover()).unmount();
    expect(off.mock.calls.map(([event]) => event)).toEqual(['resize', 'scroll']);
  });
});
