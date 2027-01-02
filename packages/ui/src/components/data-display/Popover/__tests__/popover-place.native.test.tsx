import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PHONE, phone } from '../../../../__tests__/soft-keyboard';
import { anchorAt, drawnAt, layOut, type LaidOut } from '../../../../platform/__tests__/laid-out';
import { Popover, type PopoverProps } from '../index.native';

/** `edgeGap`, `flip`, `fit` and `anchorX` on a device (FUT-9324). */
const PAPER = { width: 200, height: 100 };
const WINDOW = { width: 400, height: 600 };

const paper = (): HTMLElement => screen.getByTestId('popover-content-paper');
const landsAt = (left: number, top: number): Promise<void> =>
  waitFor(() => expect(drawnAt(paper())).toMatchObject({ left, top }));
const maxHeight = (): string => getComputedStyle(paper()).maxHeight;

const draw = (given: Partial<PopoverProps>): void => {
  const props = {
    open: true,
    anchorEl: anchorAt(50, 100),
    anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
    transformOrigin: { vertical: 'top', horizontal: 'left' },
    paperStyle: { marginTop: 10 },
    ...given,
  } as PopoverProps;
  render(<Popover {...props}>content</Popover>);
};

describe('Popover placing (native)', () => {
  let layout: LaidOut;
  beforeEach(() => {
    layout = layOut(WINDOW, PAPER);
  });
  afterEach(() => layout.undo());

  it('stands as its corners say with none of the four, 16 from the edges', async () => {
    draw({ anchorEl: anchorAt(50, 560) });
    await landsAt(50, 600 - 16 - PAPER.height);
    expect(maxHeight()).toBe('568px');
  });

  it('keeps edgeGap from every edge', async () => {
    draw({ anchorEl: anchorAt(390, 560), edgeGap: 8 });
    await landsAt(400 - 8 - PAPER.width, 600 - 8 - PAPER.height);
    expect(maxHeight()).toBe('568px');
  });

  it('a gap over 16 lowers the cap with it', () => {
    draw({ edgeGap: 24 });
    expect(maxHeight()).toBe('552px');
  });

  it('flip: under an anchor in the upper half, over one in the lower half', async () => {
    draw({ flip: true });
    await landsAt(50, 130);
  });

  it('flip: over an anchor in the lower half, the gap mirrored', async () => {
    draw({ flip: true, anchorEl: anchorAt(50, 300) });
    await landsAt(50, 300 - 10 - PAPER.height);
  });

  it('fit: the content no taller than the room on its side', async () => {
    draw({ fit: true, edgeGap: 8 });
    await waitFor(() => expect(maxHeight()).toBe(`${600 - 8 - 130 + 2}px`));
  });

  it('fit from: the window alone caps it when the room is less', async () => {
    draw({ fit: { from: 463 }, edgeGap: 8 });
    await landsAt(50, 130);
    expect(maxHeight()).toBe('568px');
  });

  it('anchorX: holds the corner to the x it answers', async () => {
    draw({ anchorX: () => 90 });
    await landsAt(90, 130);
  });

  it('anchorX: the edge of the anchor on null', async () => {
    draw({ anchorX: () => null, anchorOrigin: { vertical: 'bottom', horizontal: 'right' } });
    await landsAt(90, 130);
  });

  it('nonModal reads none of them', async () => {
    const anchorX = vi.fn(() => 90);
    draw({ nonModal: true, anchorX, flip: true, fit: true, edgeGap: 8 } as Partial<PopoverProps>);
    await landsAt(50, 130);
    expect(anchorX).not.toHaveBeenCalled();
    expect(maxHeight()).toBe('568px');
  });
});

describe('Popover fit under the keyboard (native)', () => {
  it('reopened under the keyboard, waits for a new size where its side is too short for the old one', async () => {
    // 420 fits the window over the keyboard (504 - 16), not what is left under the anchor there (504 - 8 - 130).
    const phoneLayout = layOut(PHONE, { width: 200, height: 420 }, { quiet: true });
    const device = phone();
    const drawn = (open: boolean): React.JSX.Element => (
      <Popover
        open={open}
        anchorEl={anchorAt(50, 100)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        paperStyle={{ marginTop: 10 }}
        edgeGap={8}
        fit
      >
        content
      </Popover>
    );
    try {
      const { rerender } = render(drawn(true));
      await phoneLayout.settle();
      await landsAt(50, 130);
      rerender(drawn(false));
      await waitFor(() => expect(screen.queryByTestId('popover-content-paper')).toBeNull());
      device.keyboardAlreadyUp();
      rerender(drawn(true));
      await waitFor(() => expect(maxHeight()).toBe('368px'));
      expect(drawnAt(paper()).top).toBeLessThan(-1000);
      phoneLayout.grow({ width: 200, height: 366 });
      await phoneLayout.settle();
      await landsAt(50, 130);
    } finally {
      device.undo();
      phoneLayout.undo();
    }
  });

  // The keyboard leaves 504: the paper is laid out at its cap there, closed, and opened again with no keyboard.
  it.each([
    { name: 'no edgeGap', given: {}, capped: 472, grown: 700, top: 844 - 16 - 700 },
    { name: 'an edgeGap under 16', given: { edgeGap: 8 }, capped: 472, grown: 700, top: 844 - 8 - 700 },
    { name: 'an edgeGap over 16', given: { edgeGap: 24 }, capped: 456, grown: 700, top: 844 - 24 - 700 },
    { name: 'fit', given: { edgeGap: 8, fit: true }, capped: 178, grown: 500, top: 320 },
  ])('last open at its cap under the keyboard, waits for a new size on the next open: $name', async ({ given, capped, grown, top }) => {
    const phoneLayout = layOut(PHONE, { width: 200, height: capped }, { quiet: true });
    const device = phone();
    const drawn = (open: boolean): React.JSX.Element => (
      <Popover
        open={open}
        anchorEl={anchorAt(50, 300)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        {...given}
      >
        content
      </Popover>
    );
    try {
      device.keyboardAlreadyUp();
      const { rerender } = render(drawn(true));
      await waitFor(() => expect(maxHeight()).toBe(`${capped}px`));
      await phoneLayout.settle();
      expect(drawnAt(paper()).top).toBeGreaterThanOrEqual(0);
      rerender(drawn(false));
      await waitFor(() => expect(screen.queryByTestId('popover-content-paper')).toBeNull());
      device.keyboardAlreadyDown();
      rerender(drawn(true));
      await waitFor(() => expect(Number.parseFloat(maxHeight())).toBeGreaterThan(capped));
      expect(drawnAt(paper()).top).toBeLessThan(-1000);
      phoneLayout.grow({ width: 200, height: grown });
      await phoneLayout.settle();
      await landsAt(50, top);
    } finally {
      device.undo();
      phoneLayout.undo();
    }
  });
});
