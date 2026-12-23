import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { drag, touch } from './__tests__/touch.fixture';
import { useSwipe, type SwipeInput } from './use-swipe.native';

const onSwipe = vi.fn();
const onPress = vi.fn();

interface SurfaceProps extends Partial<SwipeInput> {
  hidden?: boolean;
  /** Without it the element under the finger is gone. */
  hasTap?: boolean;
}

function Surface({ hidden = false, hasTap = true, ...input }: SurfaceProps) {
  const swipe = useSwipe({ enabled: true, onSwipe, axis: 'x', slop: 8, distance: 50, ...input });
  if (hidden) return null;
  return (
    <View testID="surface" {...swipe.swipeProps} style={swipe.swipeStyle}>
      {hasTap && <Pressable testID="tap" onPress={onPress} />}
    </View>
  );
}

const tap = () => screen.getByTestId('tap');

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe('useSwipe', () => {
  it('reports a swipe once, when the finger lifts', () => {
    render(<Surface />);
    touch(tap(), 'touchstart', [300, 100], 1000);
    touch(tap(), 'touchmove', [200, 100], 1200);
    touch(tap(), 'touchmove', [100, 100], 1400);
    expect(onSwipe).not.toHaveBeenCalled();
    touch(tap(), 'touchend', [100, 100], 1500);
    expect(onSwipe).toHaveBeenCalledTimes(1);
    expect(onSwipe).toHaveBeenCalledWith('left');
  });

  it('counts the travel from the first touch, a short fast flick too, and not a nudge', () => {
    render(<Surface />);
    drag(tap(), [100, 100], [151, 100], { ms: 1000 });
    expect(onSwipe).toHaveBeenLastCalledWith('right');
    drag(tap(), [100, 100], [70, 100], { ms: 40 });
    expect(onSwipe).toHaveBeenLastCalledWith('left');
    drag(tap(), [100, 100], [70, 100], { ms: 1000 });
    expect(onSwipe).toHaveBeenCalledTimes(2);
  });

  it('leaves a drag that starts vertical to the page, even when it then goes sideways', () => {
    render(<Surface />);
    touch(tap(), 'touchstart', [300, 100], 1000);
    touch(tap(), 'touchmove', [300, 140], 1100);
    touch(tap(), 'touchmove', [100, 140], 1300);
    touch(tap(), 'touchend', [100, 140], 1400);
    drag(tap(), [100, 300], [100, 100]);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('takes the vertical swipe as well with `axis: both`', () => {
    render(<Surface axis="both" />);
    drag(tap(), [100, 300], [100, 100]);
    expect(onSwipe).toHaveBeenLastCalledWith('up');
    drag(tap(), [100, 100], [300, 100]);
    expect(onSwipe).toHaveBeenLastCalledWith('right');
  });

  it('ignores a sideways drag that ends further up or down', () => {
    render(<Surface />);
    touch(tap(), 'touchstart', [100, 100], 1000);
    touch(tap(), 'touchmove', [120, 100], 1100);
    touch(tap(), 'touchmove', [130, 300], 1300);
    touch(tap(), 'touchend', [130, 300], 1400);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('drops the gesture when a second finger lands, before or after it took it', () => {
    render(<Surface />);
    touch(tap(), 'touchstart', [300, 100], 1000);
    touch(tap(), 'touchstart', [200, 100], 1010, [[300, 100], [200, 100]]);
    touch(tap(), 'touchmove', [100, 100], 1200, [[100, 100], [50, 100]]);
    touch(tap(), 'touchend', [100, 100], 1300);

    touch(tap(), 'touchstart', [300, 100], 2000);
    touch(tap(), 'touchmove', [200, 100], 2100);
    touch(tap(), 'touchstart', [50, 100], 2150, [[200, 100], [50, 100]]);
    touch(tap(), 'touchend', [50, 100], 2160, [[200, 100]]);
    touch(tap(), 'touchmove', [100, 100], 2200);
    touch(tap(), 'touchend', [100, 100], 2300);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('reports nothing when the system takes the touch away', () => {
    render(<Surface />);
    touch(tap(), 'touchstart', [300, 100], 1000);
    touch(tap(), 'touchmove', [100, 100], 1200);
    touch(tap(), 'touchcancel', [100, 100], 1300);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('calls the callback of the last render, not the one the drag started with', () => {
    const later = vi.fn();
    const { rerender } = render(<Surface />);
    touch(tap(), 'touchstart', [300, 100], 1000);
    touch(tap(), 'touchmove', [200, 100], 1100);
    rerender(<Surface onSwipe={later} />);
    touch(tap(), 'touchmove', [100, 100], 1200);
    touch(tap(), 'touchend', [100, 100], 1300);
    expect(onSwipe).not.toHaveBeenCalled();
    expect(later).toHaveBeenCalledWith('left');
  });

  it('drops the drag it was reading when it is turned off under the finger, and reads the next one', () => {
    const { rerender } = render(<Surface />);
    touch(tap(), 'touchstart', [300, 100], 1000);
    touch(tap(), 'touchmove', [200, 100], 1100);
    rerender(<Surface enabled={false} />);
    touch(tap(), 'touchmove', [100, 100], 1200);
    touch(tap(), 'touchend', [100, 100], 1300);
    fireEvent.click(tap());
    expect(onSwipe).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
    rerender(<Surface />);
    drag(tap(), [300, 100], [100, 100]);
    expect(onSwipe).toHaveBeenCalledExactlyOnceWith('left');
  });

  it('never presses at the end of a drag, on either axis, and presses on the next tap', () => {
    render(<Surface />);
    drag(tap(), [300, 100], [100, 100]);
    drag(tap(), [100, 300], [100, 100]);
    expect(onPress).not.toHaveBeenCalled();
    drag(tap(), [100, 100], [103, 100]);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('forgets a drag that sent no click after a moment', () => {
    vi.useFakeTimers();
    render(<Surface />);
    drag(tap(), [300, 100], [100, 100], { click: false });
    vi.advanceTimersByTime(301);
    fireEvent.click(tap());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('forgets a drag the browser cancelled, as when the page scrolls', () => {
    vi.useFakeTimers();
    render(<Surface />);
    touch(tap(), 'touchstart', [100, 300], 1000);
    touch(tap(), 'touchmove', [100, 200], 1100);
    touch(tap(), 'touchcancel', [100, 200], 1200);
    vi.advanceTimersByTime(301);
    fireEvent.click(tap());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('leaves the vertical pan to the browser while it is on', () => {
    const input = { onSwipe, axis: 'x', slop: 8, distance: 50 } as const;
    const { result, rerender } = renderHook((enabled: boolean) => useSwipe({ ...input, enabled }), { initialProps: true });
    expect(result.current.swipeStyle).toMatchObject({ touchAction: 'pan-y pinch-zoom' });
    rerender(false);
    expect(result.current.swipeStyle).toBeUndefined();
  });

  it('guards the press of a view that mounted after the hook', () => {
    const { rerender } = render(<Surface hidden />);
    rerender(<Surface />);
    drag(tap(), [300, 100], [100, 100]);
    expect(onPress).not.toHaveBeenCalled();
  });

  describe('when the element under the finger is removed mid-drag', () => {
    /** Starts a drag on the pressable, removes it, and hands back the detached node: a browser keeps sending it the touch. */
    const dragAndRemove = (rerender: (ui: React.ReactElement) => void, after: Partial<SwipeInput> = {}) => {
      const gone = tap();
      touch(gone, 'touchstart', [300, 100], 1000);
      touch(gone, 'touchmove', [200, 100], 1100);
      rerender(<Surface hasTap={false} {...after} />);
      expect(gone.isConnected).toBe(false);
      return gone;
    };

    it('still ends that drag, once, where the finger lifted', () => {
      const { rerender } = render(<Surface />);
      const gone = dragAndRemove(rerender);
      expect(onSwipe).not.toHaveBeenCalled();
      touch(gone, 'touchend', [100, 100], 1300);
      expect(onSwipe).toHaveBeenCalledExactlyOnceWith('left');
    });

    it('reads the next drag, and from its own start', () => {
      const { rerender } = render(<Surface />);
      const gone = dragAndRemove(rerender, { enabled: false });
      touch(gone, 'touchend', [100, 100], 1300);
      expect(onSwipe).not.toHaveBeenCalled();
      rerender(<Surface />);
      drag(tap(), [100, 100], [200, 100]);
      expect(onSwipe).toHaveBeenCalledExactlyOnceWith('right');
    });

    it('reports nothing when the system takes that touch away, and reads the next drag', () => {
      const { rerender } = render(<Surface />);
      const gone = dragAndRemove(rerender);
      touch(gone, 'touchcancel', [100, 100], 1300);
      expect(onSwipe).not.toHaveBeenCalled();
      drag(screen.getByTestId('surface'), [100, 100], [200, 100]);
      expect(onSwipe).toHaveBeenCalledExactlyOnceWith('right');
    });
  });

  describe.each([
    ['dragging', true],
    ['only pressing', false],
  ])('when the swiped view itself leaves under a finger %s', (_state, isDragging) => {
    const surface = () => screen.getByTestId('surface');
    const tapOn = (target: HTMLElement) => {
      touch(target, 'touchstart', [300, 100], 100);
      touch(target, 'touchend', [300, 100], 150);
    };

    it.each<[string, boolean, () => HTMLElement, { hidden?: boolean; hasTap?: boolean }]>([
      ['the finger on the view', false, surface, { hidden: true }],
      ['the finger on a child', false, tap, { hidden: true }],
      ['the finger on a child, the view touched before', true, tap, { hidden: true }],
      ['only the child gone, the view touched before', true, tap, { hasTap: false }],
    ])('hears one touch end, and reads the next drag: %s', (_name, touchedBefore, target, without) => {
      const { rerender } = render(<Surface />);
      const view = surface();
      if (touchedBefore) tapOn(view);
      const gone = target();
      touch(gone, 'touchstart', [300, 100], 1000);
      if (isDragging) touch(gone, 'touchmove', [200, 100], 1100);
      rerender(<Surface {...without} />);
      expect(gone.isConnected).toBe(false);
      // Counted, because an error thrown inside a listener reaches no `expect`.
      const ends = vi.fn();
      view.addEventListener('touchend', ends);
      touch(gone, 'touchend', [200, 100], 1200);
      expect(ends).toHaveBeenCalledOnce();

      rerender(<Surface />);
      onSwipe.mockClear();
      drag(surface(), [100, 100], [200, 100]);
      expect(onSwipe).toHaveBeenCalledExactlyOnceWith('right');
    });
  });

  it('hears the last of two fingers lift from an element that left between them', () => {
    const { rerender } = render(<Surface />);
    const gone = tap();
    touch(gone, 'touchstart', [300, 100], 1000);
    touch(gone, 'touchstart', [300, 200], 1050, [[300, 100], [300, 200]]);
    touch(gone, 'touchend', [300, 100], 1100, [[300, 200]]);
    rerender(<Surface hasTap={false} />);
    const ends = vi.fn();
    screen.getByTestId('surface').addEventListener('touchend', ends);
    touch(gone, 'touchend', [300, 200], 1200);
    expect(ends).toHaveBeenCalledOnce();
  });

  it('sends nothing again when the element is still there', () => {
    render(<Surface />);
    const ends = vi.fn();
    screen.getByTestId('surface').addEventListener('touchend', ends);
    drag(tap(), [300, 100], [100, 100]);
    expect(ends).toHaveBeenCalledOnce();
  });

  it('leaves no listener on the element once its touch is over', () => {
    render(<Surface />);
    const added = vi.spyOn(tap(), 'addEventListener');
    const removed = vi.spyOn(tap(), 'removeEventListener');
    touch(tap(), 'touchstart', [300, 100], 1000);
    expect(added.mock.calls.map(([type]) => type)).toEqual(['touchend', 'touchcancel']);
    expect(removed).not.toHaveBeenCalled();
    touch(tap(), 'touchend', [300, 100], 1100);
    expect(removed.mock.calls).toEqual(added.mock.calls);
  });

  it('takes a press that no touch began, after the view left under a vertical drag', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Surface />);
    const gone = tap();
    touch(gone, 'touchstart', [300, 100], 1000);
    touch(gone, 'touchmove', [300, 200], 1100);
    rerender(<Surface hidden />);
    touch(gone, 'touchend', [300, 200], 1200);
    rerender(<Surface />);
    vi.advanceTimersByTime(1000);
    fireEvent.click(tap());
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('does nothing when disabled', () => {
    render(<Surface enabled={false} />);
    drag(tap(), [300, 100], [100, 100]);
    expect(onSwipe).not.toHaveBeenCalled();
  });
});
