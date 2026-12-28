import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DRAGS, heardOf, LIVE_WEEK, LOST, NEW_HOURS, type Drag } from './__tests__/gone.fixture';
import { ScheduleGrid } from './ScheduleGrid';
import type { ScheduleGridProps } from './ScheduleGrid.types';

const at = (id: string): HTMLElement => screen.getByTestId(`sg-${id}`);

/** A live week whose drag is under way: `again` is the host's next answer. */
function dragging([, from, [rowId, day]]: Drag) {
  const on = { onCreate: vi.fn(), onCopy: vi.fn(), onMove: vi.fn(), onBlockClick: vi.fn() };
  const columns = ['Seg', 'Ter', 'Qua', 'Qui'].map((label) => ({ label }));
  const grid = (next: Partial<ScheduleGridProps>) => <ScheduleGrid columns={columns} {...LIVE_WEEK} {...on} aria-label="Escala" dataTestId="sg" {...next} />;
  const { rerender } = render(grid({}));
  fireEvent.pointerDown(at(from).querySelector('button') ?? at(from), { button: 0 });
  fireEvent.pointerMove(at(`cell-${rowId}-${day}`), new MouseEvent('pointermove', { buttons: 1 }));
  return { heard: () => heardOf(on), again: (next: Partial<ScheduleGridProps>) => rerender(grid(next)) };
}

describe('a live host that takes away what a mouse drags', () => {
  afterEach(cleanup);

  it.each(LOST)('hears nothing of a %s that lost %s, there or back again', (_drag, _what, drag, next) => {
    for (const isBack of [false, true]) {
      const { heard, again } = dragging(drag);
      again(next);
      if (isBack) again({});
      fireEvent.pointerUp(document.body);
      expect(heard()).toEqual({});
      cleanup();
    }
  });

  it('does not take the release for a click on the block that came back', () => {
    const { heard, again } = dragging(DRAGS[2]);
    again({ groups: [] });
    again({});
    fireEvent.pointerUp(at('block-s1'));
    fireEvent.click(at('block-s1'));
    expect(heard()).toEqual({});
  });

  it.each(DRAGS)('hears of a %s whose block changed its hours under it', (...drag) => {
    const { heard, again } = dragging(drag as unknown as Drag);
    again(NEW_HOURS);
    fireEvent.pointerUp(document.body);
    expect(heard()).toEqual(drag[3]);
  });
});
