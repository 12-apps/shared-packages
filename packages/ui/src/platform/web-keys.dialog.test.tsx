import Dialog from '@mui/material/Dialog';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from '../components/data-display/DayRuler/DayRuler';
import { DAY_RULER_LABELS } from '../components/data-display/DayRuler/DayRuler.labels';
import { ScheduleGrid } from '../components/data-display/ScheduleGrid/ScheduleGrid';
import { SCHEDULE_GRID_LABELS } from '../components/data-display/ScheduleGrid/ScheduleGrid.labels';

/** jsdom has no PointerEvent: without one, `pointerType` never reaches the handler. */
class Pointer extends MouseEvent {
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? 'mouse';
  }
}

const onCreate = vi.fn();
const rows = [{ id: 'bia', label: 'Bia', blocks: [] }];

const ruler = <DayRuler rows={rows} labels={DAY_RULER_LABELS['pt-BR']} aria-label="Day" dataTestId="dr" onCreate={onCreate} />;
const grid = (
  <ScheduleGrid
    columns={['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((label) => ({ label }))}
    groups={[{ rows: [{ id: 'bia', label: 'Bia' }] }]}
    cell={() => ({ blocks: [] })}
    createPreview={() => '08:00–14:00'}
    labels={SCHEDULE_GRID_LABELS['pt-BR']}
    aria-label="Week"
    dataTestId="sg"
    onCreate={onCreate}
  />
);

const track = (): Element => screen.getByTestId('dr-track-bia');
const day = (index: number): Element => screen.getByTestId(`sg-cell-bia-${index}`);
const plus = (index: number): Element => day(index).querySelector('[data-sg-focus]') ?? day(index);

const DRAGS = [
  ['DayRuler', ruler, track, track],
  ['ScheduleGrid', grid, () => plus(1), () => day(3)],
] as const;

const press = (repeat = false): boolean => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', repeat });
const release = (): boolean => fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape' });

describe('Escape in a drag inside a dialog, on the web', () => {
  beforeEach(() => {
    vi.stubGlobal('PointerEvent', Pointer);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, x: 0, width: 1000, right: 1000, top: 0, y: 0, height: 40, bottom: 40 } as DOMRect);
  });
  afterEach(() => {
    cleanup();
    onCreate.mockClear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** `ui` in an open dialog, with a drag of it running; the answer is what the dialog reports to. */
  function dragInDialog(ui: React.JSX.Element, from: () => Element, to: () => Element) {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose}>
        {ui}
      </Dialog>,
    );
    const before = screen.getByRole('dialog').innerHTML;
    fireEvent.pointerDown(from(), { button: 0, buttons: 1, clientX: 200, pointerType: 'mouse' });
    fireEvent.pointerMove(to(), { buttons: 1, clientX: 400, pointerType: 'mouse' });
    expect(screen.getByRole('dialog').innerHTML).not.toBe(before);
    return onClose;
  }

  it.each(DRAGS)('drops the drag of a %s and keeps the dialog open, and the next Escape closes it', (_name, ui, from, to) => {
    const onClose = dragInDialog(ui, from, to);
    press();
    release();
    fireEvent.pointerUp(to(), { clientX: 400, pointerType: 'mouse' });
    expect(onCreate).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    press();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(DRAGS)('keeps the dialog of a %s open for as long as the key is held', (_name, ui, from, to) => {
    const onClose = dragInDialog(ui, from, to);
    press();
    press(true);
    press(true);
    release();
    expect(onClose).not.toHaveBeenCalled();
    press();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
