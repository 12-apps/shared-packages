import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDragResponder, type DragResponderOptions } from './drag-responder.native';
import { Finger, Hand } from '../__tests__/finger';

let finger: Finger;
let hand: Hand;

/** A pad inside an outer view that would take any touch the pad lets go of. */
const Pad = ({ outer, ...options }: DragResponderOptions & { outer?: () => void }): React.JSX.Element => {
  const handlers = useDragResponder(options);
  return (
    <View onMoveShouldSetResponder={() => outer !== undefined} onResponderGrant={outer}>
      <View testID="pad" {...handlers} />
    </View>
  );
};

const spies = () => ({ onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn(), onCancel: vi.fn() });

const pad = (): HTMLElement => screen.getByTestId('pad');
const down = (x: number, y: number): void => finger.down(pad(), x, y);
const move = (x: number, y: number): void => finger.move(pad(), x, y);
const up = (x: number, y: number): void => finger.up(pad(), x, y);
const taken = (): void => finger.taken(pad());
/** The same by number, for two fingers at once. */
const land = (id: number, x: number, on: Element = pad()): void => hand.down(id, on, x, 100);
const slideTo = (id: number, x: number): void => hand.move(id, x, 100);
/** The finger lifts off a page the pad has left. */
const leave = (): void => finger.lift();
const lift = (id: number): void => hand.up(id);

describe('useDragResponder', () => {
  beforeEach(() => {
    finger = new Finger();
    hand = new Hand();
  });
  afterEach(() => {
    finger.lift();
    hand.lift();
  });

  it('reports the start, every move and the end, counted from where the finger landed', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    down(100, 100);
    move(110, 102);
    expect(on.onStart).toHaveBeenCalledExactlyOnceWith({ dx: 10, dy: 2 });
    move(130, 105);
    expect(on.onMove).toHaveBeenLastCalledWith({ dx: 30, dy: 5 });
    move(70, 90);
    expect(on.onMove).toHaveBeenLastCalledWith({ dx: -30, dy: -10 });
    up(70, 90);
    expect(on.onEnd).toHaveBeenCalledExactlyOnceWith({ dx: -30, dy: -10 });
    expect(on.onCancel).not.toHaveBeenCalled();
  });

  it('leaves an unsteady tap alone', () => {
    const on = spies();
    render(<Pad {...on} />);
    down(100, 100);
    move(103, 101);
    up(103, 101);
    expect(on.onStart).not.toHaveBeenCalled();
    expect(on.onEnd).not.toHaveBeenCalled();
  });

  it('leaves a movement across its axis to the scroll around it', () => {
    const on = spies();
    const outer = vi.fn();
    render(<Pad axis="x" outer={outer} {...on} />);
    down(100, 100);
    move(106, 140);
    expect(on.onStart).not.toHaveBeenCalled();
    expect(outer).toHaveBeenCalledOnce();
  });

  it('stays out of a touch that set off across its axis, until the next touch', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    down(100, 100);
    move(102, 89);
    // The page has scrolled with the finger, so on the page only the drift is left.
    move(120, 100);
    up(120, 100);
    expect(on.onStart).not.toHaveBeenCalled();

    down(100, 100);
    move(120, 100);
    expect(on.onStart).toHaveBeenCalledOnce();
  });

  it('keeps a drag it claimed, whichever way the finger then goes', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    down(100, 100);
    move(120, 100);
    move(121, 200);
    expect(on.onMove).toHaveBeenLastCalledWith({ dx: 21, dy: 100 });
    expect(on.onCancel).not.toHaveBeenCalled();
  });

  it('takes a vertical drag on the y axis, and any on both', () => {
    const vertical = spies();
    const { unmount } = render(<Pad axis="y" {...vertical} />);
    down(100, 100);
    move(120, 101);
    up(120, 101);
    expect(vertical.onStart).not.toHaveBeenCalled();
    down(100, 100);
    move(101, 140);
    expect(vertical.onStart).toHaveBeenCalledOnce();
    up(101, 140);
    unmount();

    const both = spies();
    render(<Pad {...both} />);
    down(100, 100);
    move(100, 110);
    expect(both.onStart).toHaveBeenCalledOnce();
  });

  it('cancels, and does not end, when the system takes the touch', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    down(100, 100);
    move(120, 100);
    taken();
    expect(on.onCancel).toHaveBeenCalledOnce();
    up(140, 100);
    expect(on.onEnd).not.toHaveBeenCalled();
  });

  it('claims nothing while disabled, and cancels when disabled halfway', () => {
    const on = spies();
    const { rerender } = render(<Pad enabled={false} {...on} />);
    down(100, 100);
    move(140, 100);
    up(140, 100);
    expect(on.onStart).not.toHaveBeenCalled();

    rerender(<Pad enabled {...on} />);
    down(100, 100);
    move(120, 100);
    const moves = on.onMove.mock.calls.length;
    rerender(<Pad enabled={false} {...on} />);
    move(140, 100);
    up(140, 100);
    expect(on.onCancel).toHaveBeenCalledOnce();
    expect(on.onMove).toHaveBeenCalledTimes(moves);
    expect(on.onEnd).not.toHaveBeenCalled();
  });
  it('cancels once, at that moment, when disabled halfway with the finger still', () => {
    const on = spies();
    const { rerender, unmount } = render(<Pad axis="x" {...on} />);
    down(100, 100);
    move(120, 100);
    rerender(<Pad axis="x" enabled={false} {...on} />);
    expect(on.onCancel).toHaveBeenCalledOnce();
    rerender(<Pad axis="x" enabled {...on} />);
    move(140, 100);
    up(140, 100);
    unmount();
    expect(on.onCancel).toHaveBeenCalledOnce();
    expect(on.onMove).not.toHaveBeenCalled();
    expect(on.onEnd).not.toHaveBeenCalled();
  });

  it('cancels once, at that moment, when unmounted halfway, and says nothing without a drag', () => {
    const on = spies();
    const idle = spies();
    render(<Pad {...idle} />).unmount();
    expect(idle.onCancel).not.toHaveBeenCalled();

    const { unmount } = render(<Pad axis="x" {...on} />);
    down(100, 100);
    move(120, 100);
    unmount();
    expect(on.onCancel).toHaveBeenCalledOnce();
    leave();
    expect(on.onCancel).toHaveBeenCalledOnce();
    expect(on.onEnd).not.toHaveBeenCalled();
  });

  it('follows the first finger alone, and ends when that one lifts', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    land(0, 100);
    slideTo(0, 120);
    land(1, 200);
    slideTo(1, 260);
    expect(on.onMove).toHaveBeenLastCalledWith({ dx: 20, dy: 0 });
    lift(0);
    expect(on.onEnd).toHaveBeenCalledExactlyOnceWith({ dx: 20, dy: 0 });
    const moves = on.onMove.mock.calls.length;
    slideTo(1, 300);
    lift(1);
    expect(on.onMove).toHaveBeenCalledTimes(moves);
    expect(on.onEnd).toHaveBeenCalledOnce();
    expect(on.onCancel).not.toHaveBeenCalled();
  });

  it('goes on when a second finger lifts first', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    land(0, 100);
    slideTo(0, 120);
    land(1, 200);
    slideTo(1, 260);
    lift(1);
    expect(on.onEnd).not.toHaveBeenCalled();
    slideTo(0, 150);
    expect(on.onMove).toHaveBeenLastCalledWith({ dx: 50, dy: 0 });
    lift(0);
    expect(on.onEnd).toHaveBeenCalledExactlyOnceWith({ dx: 50, dy: 0 });
  });

  it('starts nothing for a second finger while the first is still', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    land(0, 100);
    land(1, 200);
    slideTo(1, 260);
    expect(on.onStart).not.toHaveBeenCalled();
    slideTo(0, 110);
    expect(on.onStart).toHaveBeenCalledExactlyOnceWith({ dx: 10, dy: 0 });
  });

  it('is free for its own finger while another rests elsewhere on the screen', () => {
    const on = spies();
    render(<Pad axis="x" {...on} />);
    // The pad's finger was number 0; then a hand rests on the page as number 0.
    land(0, 100);
    slideTo(0, 101);
    lift(0);
    land(0, 500, document.body);
    land(1, 100);
    slideTo(1, 130);
    expect(on.onStart).toHaveBeenCalledExactlyOnceWith({ dx: 30, dy: 0 });
    lift(1);
    expect(on.onEnd).toHaveBeenCalledExactlyOnceWith({ dx: 30, dy: 0 });
  });
});
