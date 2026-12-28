import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from './DayRuler';
import type { DayRulerProps } from './DayRuler.types';

/** The track starts at 0 and gives an hour 10 px, from 06:00. */
const x = (hour: number): number => (hour - 6) * 10;
/** jsdom has no PointerEvent: a mouse event of that name keeps `clientX`. */
const pointer = (type: string, init: MouseEventInit): MouseEvent => new MouseEvent(type, { bubbles: true, ...init });

const LOCKS = [['read-only', { readOnly: true }], ['loading', { loading: true }], ['in error', { error: 'Failed' }]] as const;

describe('a ruler that stops taking changes while a mouse drags', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 200 } as DOMRect);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe.each([
    ['create', 'dr-track-bia', 10],
    ['move', 'dr-block-p1', 10],
    ['resize', 'dr-handle-r-p1', 14],
  ])('to %s', (_mode, pressed, hour) => {
    it.each(LOCKS)('reports nothing once it is %s, nor when it is back before the release', (_, lock) => {
      const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
      const props: DayRulerProps = {
        ...on,
        rows: [
          { id: 'ana', label: 'Ana', blocks: [{ id: 'p1', start: 8, end: 14, label: '08:00–14:00', tone: 'plan', movable: true, resizable: true }] },
          { id: 'bia', label: 'Bia', blocks: [] },
        ],
        'aria-label': 'Day',
        dataTestId: 'dr',
      };
      const looksLike = (before: Node): boolean => screen.getByTestId('dr').isEqualNode(before);
      const { rerender } = render(<DayRuler {...props} />);
      const before = screen.getByTestId('dr').cloneNode(true);
      fireEvent(screen.getByTestId(pressed), pointer('pointerdown', { button: 0, buttons: 1, clientX: x(hour) }));
      fireEvent(window, pointer('pointermove', { buttons: 1, clientX: x(hour + 2) }));
      expect(looksLike(before)).toBe(false);

      rerender(<DayRuler {...props} {...lock} />);
      rerender(<DayRuler {...props} />);
      expect(looksLike(before)).toBe(true);
      fireEvent(window, pointer('pointerup', { clientX: x(hour + 2) }));
      fireEvent.click(screen.getByTestId('dr-block-p1'));
      for (const report of Object.values(on)) expect(report).not.toHaveBeenCalled();
    });
  });
});
