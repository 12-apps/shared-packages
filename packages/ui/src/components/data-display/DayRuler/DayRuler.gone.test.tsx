import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from './DayRuler';
import type { DayRulerProps } from './DayRuler.types';

/** The track starts at 0 and gives an hour 10 px, from 06:00. */
const x = (hour: number): number => (hour - 6) * 10;
/** jsdom has no PointerEvent: a mouse event of that name keeps `clientX`. */
const pointer = (type: string, init: MouseEventInit): MouseEvent => new MouseEvent(type, { bubbles: true, ...init });

const ANA = {
  id: 'ana',
  label: 'Ana',
  blocks: [{ id: 'p1', start: 8, end: 14, label: '08:00–14:00', tone: 'plan', movable: true, resizable: true }],
} as const;
const BIA = { id: 'bia', label: 'Bia', blocks: [] };

describe('a live host that takes away what a mouse drags', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 200 } as DOMRect);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it.each([
    ['a new bar, and its person is gone', 'dr-track-bia', 10, [ANA]],
    ['a bar, and the bar is gone', 'dr-block-p1', 10, [{ ...ANA, blocks: [] }, BIA]],
    ['a bar’s end, and its person is gone', 'dr-handle-r-p1', 14, [BIA]],
  ])('hears nothing of %s', (_what, pressed, hour, left) => {
    const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
    const props: DayRulerProps = { ...on, rows: [ANA, BIA], 'aria-label': 'Day', dataTestId: 'dr' };
    const { rerender } = render(<DayRuler {...props} />);
    fireEvent(screen.getByTestId(pressed), pointer('pointerdown', { button: 0, buttons: 1, clientX: x(hour) }));
    fireEvent(window, pointer('pointermove', { buttons: 1, clientX: x(hour + 2) }));

    rerender(<DayRuler {...props} rows={left} />);
    fireEvent(window, pointer('pointerup', { clientX: x(hour + 2) }));
    for (const report of Object.values(on)) expect(report).not.toHaveBeenCalled();
  });
});
