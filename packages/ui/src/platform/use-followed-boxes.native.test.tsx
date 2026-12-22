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

/** What the device answers for the field; each measure reads it. */
let field = FIELD;
const measureField = vi.fn((done: (x: number, y: number, width: number, height: number) => void) =>
  done(field.x, field.y, field.width, field.height),
);
const views = {
  field: { current: { measureInWindow: measureField } },
  layer: {
    current: {
      measureInWindow: (done: (x: number, y: number, width: number, height: number) => void) =>
        done(LAYER.x, LAYER.y, LAYER.width, LAYER.height),
    },
  },
};

const rendered = vi.fn<(boxes: Record<'field' | 'layer', AnchorRect> | null) => void>();

function Follower(): null {
  rendered(useFollowedBoxes(views));
  return null;
}

beforeEach(() => {
  frames.clear();
  field = FIELD;
  measureField.mockClear();
  rendered.mockClear();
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
    render(<Follower />);
    expect(rendered).toHaveBeenLastCalledWith({ field: FIELD, layer: LAYER });
    field = { ...FIELD, y: 40 };
    drawFrame();
    expect(rendered).toHaveBeenLastCalledWith({ field: { ...FIELD, y: 40 }, layer: LAYER });
  });

  it.each([
    ['closed', ({ rerender }: ReturnType<typeof render>) => rerender(<></>)],
    ['unmounted', ({ unmount }: ReturnType<typeof render>) => unmount()],
  ])('asks for no frame and no measure once %s', (_how, end) => {
    const view = render(<Follower />);
    drawFrame();
    expect(frames.size).toBe(1);
    end(view);
    measureField.mockClear();
    drawFrame();
    expect(measureField).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it('renders nothing for an answer equal to the last', () => {
    render(<Follower />);
    rendered.mockClear();
    measureField.mockClear();
    drawFrame();
    drawFrame();
    expect(measureField).toHaveBeenCalledTimes(2);
    expect(rendered).not.toHaveBeenCalled();
  });

  it('keeps the last place of a view the device hid, and takes the next real one', () => {
    render(<Follower />);
    field = HIDDEN;
    drawFrame();
    expect(rendered).toHaveBeenLastCalledWith({ field: FIELD, layer: LAYER });
    field = { ...FIELD, y: 200 };
    drawFrame();
    expect(rendered).toHaveBeenLastCalledWith({ field: { ...FIELD, y: 200 }, layer: LAYER });
  });
});
