import { act, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AnchorRect } from './anchor-placement';
import { useFollowedBoxes } from './use-followed-boxes.native';

/** The frames asked for and not drawn yet. The test draws them, so nothing here waits for a clock. */
const frames = new Map<number, FrameRequestCallback>();
let asked = 0;

const drawFrame = (): void => {
  const due = [...frames.values()];
  frames.clear();
  act(() => due.forEach((run) => run(0)));
};

const FIELD: AnchorRect = { x: 16, y: 120, width: 288, height: 56 };
const LAYER: AnchorRect = { x: 0, y: 0, width: 320, height: 640 };
const HIDDEN: AnchorRect = { x: 0, y: 0, width: 0, height: 0 };

type Done = (x: number, y: number, width: number, height: number) => void;
const answer = ({ x, y, width, height }: AnchorRect, done: Done): void => done(x, y, width, height);

/** A field and its layer, followed. `move` changes what the device answers for the field from then on. */
function follow() {
  const measured = vi.fn((done: Done) => answer(FIELD, done));
  const drawn = vi.fn<(boxes: Record<'field' | 'layer', AnchorRect> | null) => void>();
  const views = {
    field: { current: { measureInWindow: measured } },
    layer: { current: { measureInWindow: (done: Done) => answer(LAYER, done) } },
  };
  function Follower(): null {
    drawn(useFollowedBoxes(views));
    return null;
  }
  const view = render(<Follower />);
  return {
    measured,
    drawn,
    close: () => view.rerender(<></>),
    unmount: view.unmount,
    move: (to: AnchorRect) => void measured.mockImplementation((done) => answer(to, done)),
  };
}

beforeEach(() => {
  frames.clear();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    asked += 1;
    frames.set(asked, run);
    return asked;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
});
afterEach(() => vi.unstubAllGlobals());

describe('useFollowedBoxes (native)', () => {
  it('follows a view that moves with no event of its own', () => {
    const { drawn, move } = follow();
    expect(drawn).toHaveBeenLastCalledWith({ field: FIELD, layer: LAYER });
    move({ ...FIELD, y: 40 });
    drawFrame();
    expect(drawn).toHaveBeenLastCalledWith({ field: { ...FIELD, y: 40 }, layer: LAYER });
  });

  it.each(['close', 'unmount'] as const)('asks for no frame and no measure after %s', (end) => {
    const followed = follow();
    drawFrame();
    expect(frames.size).toBe(1);
    const before = followed.measured.mock.calls.length;
    followed[end]();
    drawFrame();
    expect(followed.measured).toHaveBeenCalledTimes(before);
    expect(frames.size).toBe(0);
  });

  it('renders nothing for an answer equal to the last', () => {
    const { measured, drawn } = follow();
    const [reads, renders] = [measured.mock.calls.length, drawn.mock.calls.length];
    drawFrame();
    drawFrame();
    expect(measured).toHaveBeenCalledTimes(reads + 2);
    expect(drawn).toHaveBeenCalledTimes(renders);
  });

  it('keeps the last place of a view the device hid, and takes the next real one', () => {
    const { drawn, move } = follow();
    move(HIDDEN);
    drawFrame();
    expect(drawn).toHaveBeenLastCalledWith({ field: FIELD, layer: LAYER });
    move({ ...FIELD, y: 200 });
    drawFrame();
    expect(drawn).toHaveBeenLastCalledWith({ field: { ...FIELD, y: 200 }, layer: LAYER });
  });
});
