import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScheduleGrid } from '../ScheduleGrid';
import type { ScheduleGridCell, ScheduleGridProps } from '../ScheduleGrid.types';

const SHIFT: ScheduleGridCell = { blocks: [{ id: 's1', label: '08:00–14:00', tone: 'plan', movable: true, copyable: true }] };
const PREVIEW = '11:00–19:00';

/** jsdom has no PointerEvent: without one, `pointerType` never reaches the handler. */
class Pointer extends MouseEvent {
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? 'mouse';
  }
}

const cell = (day: number): HTMLElement => screen.getByTestId(`sg-cell-ana-${day}`);
const block = (): HTMLElement => screen.getByTestId('sg-block-s1');

function week() {
  const on = { onCreate: vi.fn(), onCopy: vi.fn(), onMove: vi.fn(), onBlockClick: vi.fn() };
  const grid = (closed: Partial<ScheduleGridProps>) => (
    <ScheduleGrid
      columns={['Seg', 'Ter', 'Qua', 'Qui'].map((label) => ({ label }))}
      groups={[{ rows: [{ id: 'ana', label: 'Ana Lima' }] }]}
      cell={(_rowId, day) => (day === 1 ? SHIFT : { blocks: [] })}
      createPreview={() => PREVIEW}
      aria-label="Escala da semana"
      dataTestId="sg"
      {...on}
      {...closed}
    />
  );
  const { rerender } = render(grid({}));
  return { on, again: (closed: Partial<ScheduleGridProps>) => rerender(grid(closed)) };
}

/** Each drag of the grid: what the pointer is pressed on, and the open day it goes over. */
const DRAGS: readonly (readonly [name: string, on: () => Element, day: number])[] = [
  ['create', () => cell(2).querySelector('button') ?? cell(2), 3],
  ['copy', () => screen.getByTestId('sg-grip-r-s1'), 2],
  ['move', block, 3],
];

function carry(from: Element, day: number, pointerType = 'mouse'): void {
  fireEvent.pointerDown(from, { pointerType, button: 0 });
  fireEvent.pointerMove(cell(day), { pointerType, buttons: 1 });
}

describe('a drag under way when the week closes', () => {
  beforeEach(() => void vi.stubGlobal('PointerEvent', Pointer));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  describe.each([
    ['read-only', { readOnly: true }],
    ['loading', { loading: true }],
  ])('%s', (_name, closed) => {
    it.each(DRAGS.flatMap(([name, ...drag]) => (['mouse', 'pen'] as const).map((pointer) => [`${name} by a ${pointer}`, ...drag, pointer] as const)))(
      'reports no %s on release',
      (_drag, on, day, pointer) => {
        const { on: host, again } = week();
        carry(on(), day, pointer);
        again(closed);
        fireEvent.pointerUp(document.body, { pointerType: pointer });
        for (const call of Object.values(host)) expect(call).not.toHaveBeenCalled();
      },
    );
  });

  it('shows no ghost of it once read-only', () => {
    const { again } = week();
    carry(cell(2).querySelector('button') ?? cell(2), 3);
    expect(screen.getAllByText(PREVIEW)).toHaveLength(2);
    again({ readOnly: true });
    expect(screen.queryAllByText(PREVIEW)).toHaveLength(0);
  });

  it('does not take its release on the block for a click', () => {
    const { on, again } = week();
    carry(block(), 3);
    fireEvent.pointerMove(block(), { pointerType: 'mouse', buttons: 1 });
    again({ readOnly: true });
    fireEvent.pointerUp(block(), { pointerType: 'mouse' });
    fireEvent.click(block());
    expect(on.onBlockClick).not.toHaveBeenCalled();
  });

  it('reports the drag of a week that stayed open', () => {
    const { on, again } = week();
    carry(block(), 3);
    again({});
    fireEvent.pointerUp(cell(3), { pointerType: 'mouse' });
    expect(on.onMove).toHaveBeenCalledExactlyOnceWith('s1', 'ana', 3);
  });
});
