import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { vi } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { ScheduleGrid } from '../ScheduleGrid.native';
import { SCHEDULE_GRID_LABELS } from '../schedule-grid-words.native';
import type { ScheduleGridCell, ScheduleGridColumn, ScheduleGridProps } from '../ScheduleGrid.types.native';

type Notify = (entries: readonly { target: Element }[]) => void;

/** What each live observer watches. */
const watched = new Map<Notify, Set<Element>>();

/** jsdom lays nothing out: `layOut` says what a device's layout pass would. */
export class LayoutObserver {
  constructor(private readonly notify: Notify) {
    watched.set(notify, new Set());
  }
  observe(element: Element): void {
    watched.get(this.notify)?.add(element);
  }
  unobserve(element: Element): void {
    watched.get(this.notify)?.delete(element);
  }
  disconnect(): void {
    watched.get(this.notify)?.clear();
  }
}

/** Tells every observer of `element` that its size changed. */
export const resized = (element: Element): void => watched.forEach((elements, notify) => elements.has(element) && notify([{ target: element }]));

/** Gives `element` a box and reports it; react-native-web reads the box a tick later. */
export async function layOut(element: Element, box: { width?: number; height?: number }): Promise<void> {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: box.width ?? 0 });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: box.height ?? 0 });
  await act(async () => {
    resized(element);
    // eslint-disable-next-line test-flakiness/no-unconditional-wait -- react-native-web measures in a timer, with no signal to wait on
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
}

export const windowOf = (width: number, fontScale = 1) =>
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale });

export const WEEK: ScheduleGridColumn[] = ['Seg 19/10', 'Ter 20/10', 'Qua 21/10', 'Qui 22/10', 'Sex 23/10', 'Sáb 24/10', 'Dom 25/10'].map((label, day) => ({
  label,
  sublabel: `${day} turnos`,
  today: day === 2,
  past: day < 2,
}));

export const CELLS: Record<string, ScheduleGridCell> = {
  'ana:0': { blocks: [{ id: 'p1', label: '08:00–14:00', tone: 'plan' }], closed: true, closedLabel: 'Já passou' },
  'ana:1': { blocks: [], closed: true, closedLabel: 'Já passou' },
  'ana:2': {
    blocks: [
      { id: 'k1', label: '11:00–15:00', note: 'pausa 13:00–14:00', tone: 'plan', breakSpan: { start: 0.5, end: 0.75 } },
      { id: 'k2', label: '18:00–23:00', tone: 'late', selected: true, title: '18:00 às 23:00, atrasada' },
    ],
  },
  'bia:3': { blocks: [], blocked: true, blockedLabel: 'Afastamento' },
  'bia:4': { blocks: [], blocked: true },
};

export const BASE: ScheduleGridProps = {
  columns: WEEK,
  groups: [
    {
      title: 'Cozinha',
      rows: [
        { id: 'ana', label: 'Ana Lima', total: '8h' },
        { id: 'bia', label: 'Bia Souza', meta: 'Afastamento · licença' },
      ],
    },
  ],
  cell: (rowId, day) => CELLS[`${rowId}:${day}`] ?? { blocks: [] },
  totalLabel: 'horas',
  labels: SCHEDULE_GRID_LABELS['pt-BR'],
  'aria-label': 'Escala da semana',
  dataTestId: 'sg',
};

const tree = (props: Partial<ScheduleGridProps>, theme: React.ComponentProps<typeof UiProvider>['theme']) => (
  <UiProvider theme={theme}>
    <ScheduleGrid {...BASE} {...props} />
  </UiProvider>
);

/** Draws the grid; `again` draws it with other props, as its host would. */
export function draw(
  props: Partial<ScheduleGridProps> = {},
  theme: React.ComponentProps<typeof UiProvider>['theme'] = { mode: 'light' },
): { container: HTMLElement; again: (next: Partial<ScheduleGridProps>) => void } {
  const { container, rerender } = render(tree(props, theme));
  return { container, again: (next) => rerender(tree(next, theme)) };
}

export const at = (suffix: string): HTMLElement => screen.getByTestId(`sg${suffix ? `-${suffix}` : ''}`);
