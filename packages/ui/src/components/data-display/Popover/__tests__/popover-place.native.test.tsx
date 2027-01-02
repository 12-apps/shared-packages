import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { anchorAt, drawnAt, layOut, type LaidOut } from '../../../../platform/__tests__/laid-out';
import { Popover, type PopoverProps } from '../index.native';

/** `edgeGap`, `flip`, `fit` and `anchorX` on a device (FUT-9324). */
const PAPER = { width: 200, height: 100 };
const WINDOW = { width: 400, height: 600 };

let layout: LaidOut;
beforeEach(() => {
  layout = layOut(WINDOW, PAPER);
});
afterEach(() => layout.undo());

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
