import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import { ScheduleGrid } from './ScheduleGrid';
import { SCHEDULE_GRID_LABELS } from './ScheduleGrid.labels';
import type { ScheduleGridCell } from './ScheduleGrid.types';

/**
 * The week grid's gestures in a real browser (FUT-3825): real layout, real
 * pointer events. The jsdom suite (`__tests__/ScheduleGrid.test.tsx`) holds
 * the full matrix; these prove the same paths where boxes and hit-testing are
 * the browser's own.
 */
const COLUMNS = ['Seg 19/10', 'Ter 20/10', 'Qua 21/10', 'Qui 22/10', 'Sex 23/10', 'Sáb 24/10', 'Dom 25/10'].map((label, day) => ({
  label,
  today: day === 0,
}));

const CELLS: Record<string, ScheduleGridCell> = {
  'ana:2': {
    blocks: [
      {
        id: 'k1',
        label: '11:00–19:00',
        note: 'pausa 14:00–15:00',
        tone: 'plan',
        movable: true,
        copyable: true,
        breakSpan: { start: 0.375, end: 0.5 },
      },
    ],
  },
  'bia:1': { blocks: [], blocked: true, blockedLabel: 'Afastamento' },
};
const cell = (rowId: string, day: number): ScheduleGridCell => CELLS[`${rowId}:${day}`] ?? { blocks: [] };

const meta: Meta<typeof ScheduleGrid> = {
  title: 'Data Display/ScheduleGrid/Tests',
  component: ScheduleGrid,
  parameters: { layout: 'fullscreen', chromatic: { disableSnapshot: false } },
  tags: ['autodocs', 'test', 'component:ScheduleGrid'],
  args: {
    columns: COLUMNS,
    groups: [
      {
        title: 'Entregas',
        rows: [
          { id: 'ana', label: 'Ana Lima', total: '8h', nameAdornment: <span>Freela</span> },
          { id: 'bia', label: 'Bia Souza', meta: 'Afastamento · licença', total: '—' },
        ],
      },
    ],
    cell,
    totalLabel: 'horas',
    createPreview: () => '08:00–14:00',
    labels: SCHEDULE_GRID_LABELS['pt-BR'],
    'aria-label': 'Escala da semana',
    dataTestId: 'sg',
    onCreate: fn(),
    onCopy: fn(),
    onMove: fn(),
    onBlockClick: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A real gesture's events arrive in separate tasks, so React has committed the
 * press (and attached its window listeners) before the first move. A synthetic
 * gesture fired in one task must yield to React's microtask the same way.
 */
const settle = async (): Promise<void> => {
  await Promise.resolve();
};

const press = (el: Element): void => {
  fireEvent.pointerDown(el, { pointerType: 'mouse', button: 0, isPrimary: true });
};
const over = (el: Element): void => {
  fireEvent.pointerMove(el, { pointerType: 'mouse', isPrimary: true, buttons: 1 });
};
const lift = (el: Element): void => {
  fireEvent.pointerUp(el, { pointerType: 'mouse', isPrimary: true });
  fireEvent.click(el);
};

/** G-C2 + G-R1: a drag across Ana's row creates on each crossed open day, never on her taken Wednesday. */
export const DragCreatesAlongTheRow: Story = {
  // Drag, copy, move and their grips are FUT-7828's on native.
  tags: ['native-skip'],
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const plus = (day: number) => within(canvas.getByTestId(`sg-cell-ana-${day}`)).getByRole('button');
    press(plus(1));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-2'));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-3'));
    await settle();
    await waitFor(() => expect(canvas.getByTestId('sg-cell-ana-3')).toHaveTextContent('08:00–14:00'));
    lift(canvas.getByTestId('sg-cell-ana-3'));
    await waitFor(() => expect(args.onCreate).toHaveBeenCalledWith('ana', [1, 3]));
  },
};

/** G-C3 + G-R2: the right grip dragged to Friday copies to Thursday and Friday. */
export const GripCopies: Story = {
  // Drag, copy, move and their grips are FUT-7828's on native.
  tags: ['native-skip'],
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    press(canvas.getByTestId('sg-grip-r-k1'));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-3'));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-4'));
    await settle();
    lift(canvas.getByTestId('sg-cell-ana-4'));
    await waitFor(() => expect(args.onCopy).toHaveBeenCalledWith('k1', [3, 4]));
    await expect(args.onBlockClick).not.toHaveBeenCalled();
  },
};

/** G-C4 + G-R3: the middle dropped on Bia's afastamento does nothing; on an open day it moves. */
export const MoveRefusesABlockedDay: Story = {
  // Drag, copy, move and their grips are FUT-7828's on native.
  tags: ['native-skip'],
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    press(canvas.getByTestId('sg-block-k1'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-1'));
    await settle();
    lift(canvas.getByTestId('sg-cell-bia-1'));
    await waitFor(() => expect(args.onMove).not.toHaveBeenCalled());
    press(canvas.getByTestId('sg-block-k1'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-4'));
    await settle();
    lift(canvas.getByTestId('sg-cell-bia-4'));
    await waitFor(() => expect(args.onMove).toHaveBeenCalledWith('k1', 'bia', 4));
  },
};

/** G-C8: Shift+→ copies one day, read aloud. */
export const KeyboardCopy: Story = {
  // The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
  tags: ['native-skip'],
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const block = canvas.getByTestId('sg-block-k1');
    await fireEvent.keyDown(block, { key: 'ArrowRight', shiftKey: true });
    await waitFor(() => expect(args.onCopy).toHaveBeenCalledWith('k1', [3]));
    await waitFor(() => expect(canvas.getByTestId('sg-live')).toHaveTextContent('11:00–19:00 copiado para Qui 22/10'));
  },
};

/** G-E14 + G-E15: the break band lies inside its block at its share; the adornment sits beside the name. */
export const BreakAndAdornment: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const block = canvas.getByTestId('sg-block-k1').getBoundingClientRect();
    const band = canvas.getByTestId('sg-break-k1').getBoundingClientRect();
    await expect(band.left).toBeGreaterThan(block.left);
    await expect(band.right).toBeLessThan(block.right);
    await expect(Math.abs(band.left - block.left - block.width * 0.375)).toBeLessThan(2);
    const name = canvas.getByText('Ana Lima').getBoundingClientRect();
    const tag = canvas.getByText('Freela').getBoundingClientRect();
    // Beside the name while the column has room; under it in a narrow one — never over it.
    await expect(tag.left >= name.right - 0.5 || tag.top >= name.bottom - 0.5).toBe(true);
  },
};

/** G-C10: touch never drags. */
export const TouchDoesNotDrag: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const plus = within(canvas.getByTestId('sg-cell-ana-0')).getByRole('button');
    fireEvent.pointerDown(plus, { pointerType: 'touch', button: 0, isPrimary: true });
    await settle();
    fireEvent.pointerMove(canvas.getByTestId('sg-cell-ana-1'), { pointerType: 'touch', isPrimary: true, buttons: 1 });
    await settle();
    fireEvent.pointerUp(canvas.getByTestId('sg-cell-ana-1'), { pointerType: 'touch', isPrimary: true, buttons: 1 });
    await waitFor(() => expect(args.onCreate).not.toHaveBeenCalled());
  },
};

/** The text laid out wider than its box: cut (an ellipsis or a clip). */
const cut = (el: Element): boolean => {
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width > el.getBoundingClientRect().width + 0.5;
};

/**
 * B4 (G-E3): in a pane a phone gives it, the days keep a width where a block
 * says its hours — no coloured sliver — and scroll sideways under the pinned
 * names, inside the grid's own region (the page does not scroll sideways).
 */
async function phonePane(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const scroll = canvas.getByTestId('sg-scroll');
  await waitFor(() => expect(getComputedStyle(scroll).overflowX).toBe('auto'));
  await expect(canvas.getByTestId('sg-row-ana').getBoundingClientRect().width).toBeGreaterThan(scroll.getBoundingClientRect().width);
  for (const block of canvas.getAllByRole('button').filter((el) => el.hasAttribute('data-sg-block'))) {
    await expect(block.getBoundingClientRect().width).toBeGreaterThanOrEqual(80);
  }
  const label = canvas.getByTestId('sg-block-k1').querySelector('[data-sg-line="label"]');
  if (!label) throw new Error('no label line');
  await expect(cut(label)).toBe(false);
  await expect(getComputedStyle(canvas.getAllByRole('rowheader')[0] as HTMLElement).position).toBe('sticky');
  const page = canvasElement.ownerDocument.documentElement;
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
}

const pane = (width: number) => [
  (Story: () => React.JSX.Element) => (
    <div style={{ width, maxWidth: '100%' }}>
      <Story />
    </div>
  ),
];

/** A 390px pane: no sliver, the words show, the days scroll. */
// Reads the names pinned by CSS `sticky` inside the scroller. The native names stand beside it; `harness/native/tests/schedule-grid.spec.ts` checks them at every scroll and at 390 and 320.
export const PhonePane390: Story = { tags: ['native-skip'], decorators: pane(390), play: async ({ canvasElement }) => phonePane(canvasElement) };

/** A 320px pane: the same. */
// Reads the names pinned by CSS `sticky` inside the scroller. The native names stand beside it; `harness/native/tests/schedule-grid.spec.ts` checks them at every scroll and at 390 and 320.
export const PhonePane320: Story = { tags: ['native-skip'], decorators: pane(320), play: async ({ canvasElement }) => phonePane(canvasElement) };

/** Every note a turno carries in the prototype and the FUT-3881 slots, the longest included. */
const TABLET_CELLS: Record<string, ScheduleGridCell> = {
  'ana:0': { blocks: [{ id: 't1', label: '20:39–00:00', note: 'Atrasado', tone: 'late', movable: true, copyable: true }] },
  'ana:1': { blocks: [{ id: 't2', label: '17:00–23:00', note: '↻ toda semana', tone: 'plan', movable: true, copyable: true }] },
  'ana:2': { blocks: [{ id: 't3', label: '11:00–17:00', note: '↻ a cada 2 semanas', tone: 'plan', movable: true, copyable: true }] },
  'ana:3': { blocks: [{ id: 't4', label: '11:00–19:00', note: 'pausa 14:00–15:00', tone: 'plan', movable: true, copyable: true }] },
  'bia:0': { blocks: [{ id: 't5', label: '21:00–23:30', note: 'Sem ninguém', tone: 'uncovered', movable: true }] },
  'bia:2': { blocks: [{ id: 't6', label: 'Em turno', note: 'desde 08:26', tone: 'onduty' }] },
  'bia:4': { blocks: [{ id: 't7', label: '18:00–22:00', note: 'Ausente', tone: 'away', movable: true }] },
};

/**
 * R2-1 (G-E3): on a tablet's container (a 768px and a 900px window less the
 * page's padding) every block's hours and note are whole — the state stays in
 * words — and the days scroll sideways when they do not fit.
 */
async function tabletPane(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const lines = Array.from(canvasElement.querySelectorAll('[data-sg-line]'));
  await expect(lines).toHaveLength(14);
  for (const line of lines) await expect({ text: line.textContent, cut: cut(line) }).toEqual({ text: line.textContent, cut: false });
  await expect(getComputedStyle(canvas.getByTestId('sg-scroll')).overflowX).toBe('auto');
}

const tabletArgs = { cell: (rowId: string, day: number): ScheduleGridCell => TABLET_CELLS[`${rowId}:${day}`] ?? { blocks: [] } };

/** A 768px window: the grid's container is 704px. */
// Reads boxes in the first frame. React Native reports a box only after it is drawn (`onLayout`), so the pane is settled one frame later; `harness/native/tests/schedule-grid.spec.ts` checks the settled boxes.
export const TabletPane768: Story = { tags: ['native-skip'], args: tabletArgs, decorators: pane(704), play: async ({ canvasElement }) => tabletPane(canvasElement) };

/** A 900px window: the grid's container is 836px. */
// Reads boxes in the first frame. React Native reports a box only after it is drawn (`onLayout`), so the pane is settled one frame later; `harness/native/tests/schedule-grid.spec.ts` checks the settled boxes.
export const TabletPane900: Story = { tags: ['native-skip'], args: tabletArgs, decorators: pane(836), play: async ({ canvasElement }) => tabletPane(canvasElement) };

/** A pane `width` wide with room under it, so the page itself can scroll. */
const laptop = (width: number) => [
  (Story: () => React.JSX.Element) => (
    <div style={{ width, maxWidth: '100%', paddingBottom: 2000 }}>
      <Story />
    </div>
  ),
];

/** Grips that are drawn: a copyable block's edge copy is there. */
const visibleGrips = (root: HTMLElement): number =>
  Array.from(root.querySelectorAll('[data-sg-grip]')).filter((el) => getComputedStyle(el).display !== 'none').length;

/**
 * R3-1 (G-C3, G-E4, G-L2): a laptop's grid beside the admin's rail and panel
 * (a 930–1030px container) is the computer frame: from 940 up it does not
 * scroll sideways, keeps its edge grips and its header sticks to the page;
 * every hours line is whole. Just below (930) the days scroll, grips kept.
 */
async function laptopPane(canvasElement: HTMLElement, scrolls: boolean): Promise<void> {
  const canvas = within(canvasElement);
  const scroll = canvas.getByTestId('sg-scroll');
  const table = canvas.getByRole('table');
  await waitFor(() => expect(getComputedStyle(scroll).overflowX).toBe(scrolls ? 'auto' : 'visible'));
  const row = canvas.getByTestId('sg-row-ana');
  if (!scrolls) await expect(row.getBoundingClientRect().width).toBeLessThanOrEqual(scroll.getBoundingClientRect().width + 0.5);
  await expect(visibleGrips(canvasElement)).toBeGreaterThan(0);
  for (const line of Array.from(canvasElement.querySelectorAll('[data-sg-line="label"]'))) {
    await expect({ text: line.textContent, cut: cut(line) }).toEqual({ text: line.textContent, cut: false });
  }
  const header = canvas.getByTestId('sg-header');
  const view = canvasElement.ownerDocument.defaultView;
  if (!view) throw new Error('no window');
  const before = header.getBoundingClientRect().top;
  view.scrollTo(0, before + 40);
  await waitFor(() => expect(Math.abs(header.getBoundingClientRect().top)).toBeLessThanOrEqual(1));
  await expect(table.getBoundingClientRect().top).toBeLessThan(-30);
  view.scrollTo(0, 0);
}

/** R4-1: the real 1280 admin with an always-visible 17px scrollbar on <main> leaves 923px. */
// Counts the drag grips and sticks the header to the page: grips are FUT-7828's, and React Native has no `position: sticky`.
export const LaptopPane923: Story = { tags: ['native-skip'], args: tabletArgs, decorators: laptop(923), play: async ({ canvasElement }) => laptopPane(canvasElement, false) };
// Counts the drag grips and sticks the header to the page: grips are FUT-7828's, and React Native has no `position: sticky`.
export const LaptopPane930: Story = { tags: ['native-skip'], args: tabletArgs, decorators: laptop(930), play: async ({ canvasElement }) => laptopPane(canvasElement, false) };
// Counts the drag grips and sticks the header to the page: grips are FUT-7828's, and React Native has no `position: sticky`.
export const LaptopPane960: Story = { tags: ['native-skip'], args: tabletArgs, decorators: laptop(960), play: async ({ canvasElement }) => laptopPane(canvasElement, false) };
// Counts the drag grips and sticks the header to the page: grips are FUT-7828's, and React Native has no `position: sticky`.
export const LaptopPane990: Story = { tags: ['native-skip'], args: tabletArgs, decorators: laptop(990), play: async ({ canvasElement }) => laptopPane(canvasElement, false) };
// Counts the drag grips and sticks the header to the page: grips are FUT-7828's, and React Native has no `position: sticky`.
export const LaptopPane1030: Story = { tags: ['native-skip'], args: tabletArgs, decorators: laptop(1030), play: async ({ canvasElement }) => laptopPane(canvasElement, false) };

/** In the scrolled range (a 900px pane) edge copy is still there. */
export const ScrolledPaneKeepsGrips: Story = {
  // Drag, copy, move and their grips are FUT-7828's on native.
  tags: ['native-skip'],
  args: tabletArgs,
  decorators: pane(836),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(getComputedStyle(within(canvasElement).getByTestId('sg-scroll')).overflowX).toBe('auto'));
    await expect(visibleGrips(canvasElement)).toBeGreaterThan(0);
  },
};

/** A page scroll of `by` px: the header row stays at the top while the table goes past. */
async function headerSticksToThePage(canvasElement: HTMLElement, by = 40): Promise<void> {
  const canvas = within(canvasElement);
  const header = canvas.getByTestId('sg-header');
  const table = canvas.getByRole('table');
  const view = canvasElement.ownerDocument.defaultView;
  if (!view) throw new Error('no window');
  view.scrollTo(0, header.getBoundingClientRect().top + view.scrollY + by);
  await waitFor(() => expect(Math.abs(header.getBoundingClientRect().top)).toBeLessThanOrEqual(1));
  await expect(table.getBoundingClientRect().top).toBeLessThan(-(by - 10));
  view.scrollTo(0, 0);
}

/**
 * B1 (ADR 0173, G-L2): while the days scroll sideways (a 900px and a 768px
 * window's container) the header row still sticks to the PAGE, and it follows
 * the days sideways — each day's header over its own column.
 */
async function scrolledHeader(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const scroll = canvas.getByTestId('sg-scroll');
  const row = canvas.getByTestId('sg-row-ana');
  await waitFor(() => expect(getComputedStyle(scroll).overflowX).toBe('auto'));
  await expect(row.getBoundingClientRect().width).toBeGreaterThan(scroll.getBoundingClientRect().width + 1);
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  scroll.scrollLeft = 120;
  scroll.dispatchEvent(new Event('scroll'));
  const day = canvas.getAllByRole('columnheader')[2] as HTMLElement;
  const cellOfDay = canvas.getByTestId('sg-cell-ana-2');
  await waitFor(() => expect(Math.abs(day.getBoundingClientRect().left - cellOfDay.getBoundingClientRect().left)).toBeLessThanOrEqual(1));
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  scroll.scrollLeft = 0;
  scroll.dispatchEvent(new Event('scroll'));
  await headerSticksToThePage(canvasElement);
}

// Needs a header stuck to the page while it scrolls: React Native has no `position: sticky`, and `stickyTop` is not a native prop (NATIVE-NOTES.md).
export const StickyHeaderWhileScrolling836: Story = { tags: ['native-skip'], args: tabletArgs, decorators: laptop(836), play: async ({ canvasElement }) => scrolledHeader(canvasElement) };
// Needs a header stuck to the page while it scrolls: React Native has no `position: sticky`, and `stickyTop` is not a native prop (NATIVE-NOTES.md).
export const StickyHeaderWhileScrolling704: Story = { tags: ['native-skip'], args: tabletArgs, decorators: laptop(704), play: async ({ canvasElement }) => scrolledHeader(canvasElement) };

const FORTNIGHT = Array.from({ length: 14 }, (_, day) => ({ label: `Dia ${day + 1}`, today: day === 0 }));

/** B2: fourteen days in a 1216px container scroll inside the grid; the page never scrolls sideways. */
export const FourteenDays: Story = {
  // Needs a header stuck to the page while it scrolls: React Native has no `position: sticky`, and `stickyTop` is not a native prop (NATIVE-NOTES.md).
  tags: ['native-skip'],
  args: { columns: FORTNIGHT, ...tabletArgs },
  decorators: laptop(1216),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = canvasElement.ownerDocument.documentElement;
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth));
    await expect(getComputedStyle(canvas.getByTestId('sg-scroll')).overflowX).toBe('auto');
    await headerSticksToThePage(canvasElement);
  },
};

/**
 * K1 (WCAG 2.4.11): while the days scroll, a cell reached by the keyboard is
 * never hidden under the pinned names — the scroller brings it out beside
 * them — and the header row keeps the body's sideways scroll.
 */
async function keyboardWalksLeft(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const body = canvas.getByTestId('sg-scroll');
  const head = canvas.getByTestId('sg-head');
  const names = canvas.getAllByRole('rowheader')[0] as HTMLElement;
  await waitFor(() => expect(getComputedStyle(body).overflowX).toBe('auto'));
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  body.scrollLeft = body.scrollWidth;
  const last = canvasElement.querySelector<HTMLElement>('[data-sg-focus][data-sg-row="ana"][data-sg-day="6"]');
  if (!last) throw new Error('no day 6');
  // The last day's "+": a press focuses it (its create is the story's mock).
  await userEvent.click(last);
  await waitFor(() => expect(last).toHaveFocus());
  for (let day = 5; day >= 0; day -= 1) {
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect((canvasElement.ownerDocument.activeElement as HTMLElement).dataset.sgDay).toBe(String(day)));
    const focused = canvasElement.ownerDocument.activeElement as HTMLElement;
    await waitFor(() => expect(focused.getBoundingClientRect().left).toBeGreaterThanOrEqual(names.getBoundingClientRect().right - 0.5));
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(head.scrollLeft).toBe(body.scrollLeft));
  }
}

// The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
export const KeyboardClearsTheNames704: Story = { tags: ['native-skip'], args: tabletArgs, decorators: pane(704), play: async ({ canvasElement }) => keyboardWalksLeft(canvasElement) };
// The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
export const KeyboardClearsTheNames836: Story = { tags: ['native-skip'], args: tabletArgs, decorators: pane(836), play: async ({ canvasElement }) => keyboardWalksLeft(canvasElement) };

/** Scrolls `element` sideways by a write and resolves once its scroll event has been handled. */
const scrollTo = async (element: HTMLElement, left: number): Promise<void> => {
  const arrived = new Promise((resolve) => element.addEventListener('scroll', resolve, { once: true }));
  element.scrollLeft = left;
  await arrived;
};

/** A press on a day half under the pinned names lands where it was aimed: no scroll mid-press. */
export const PressOnHalfHiddenDayKeepsTheScroll: Story = {
  // Finds the pressed day through a `rowheader` inside its row. The native name is in the pane beside; `harness/native/tests/schedule-grid.spec.ts` presses a half-hidden day.
  tags: ['native-skip'],
  args: { ...tabletArgs, onCreate: fn() },
  decorators: pane(704),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const body = canvas.getByTestId('sg-scroll');
    await waitFor(() => expect(getComputedStyle(body).overflowX).toBe('auto'));
    // The earliest empty day past the first: far enough to scroll under the names, near enough to reach.
    const target = [...canvasElement.querySelectorAll<HTMLElement>('button[data-sg-focus][aria-label^="Agendar"]')]
      .filter((button) => Number(button.dataset.sgDay) >= 1)
      .sort((a, b) => Number(a.dataset.sgDay) - Number(b.dataset.sgDay))[0];
    if (!target) throw new Error('no empty day to press');
    const names = target.closest('[role="row"]')?.querySelector('[role="rowheader"]');
    if (!names) throw new Error('no names');
    // Leave only 20px of the day out from under the names.
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await scrollTo(body, body.scrollLeft + target.getBoundingClientRect().left + 20 - names.getBoundingClientRect().right);
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    const before = body.scrollLeft;
    await waitFor(() => expect(names.getBoundingClientRect().right - target.getBoundingClientRect().left).toBeGreaterThan(0));
    await userEvent.click(target);
    await waitFor(() => expect(args.onCreate).toHaveBeenCalledWith(target.dataset.sgRow, [Number(target.dataset.sgDay)]));
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(body.scrollLeft).toBe(before));
  },
};

/** The header and the days stay in step when their sideways reach differs (a host's vertical scrollbar on one of them). */
export const MismatchedReachStaysInStep: Story = {
  // Reads `sg-head`, the web header's own scroller. The native header scrolls inside the days' one scroller; `harness/native/tests/schedule-grid.spec.ts` checks that both move together and where `scrollToDay` opens.
  tags: ['native-skip'],
  args: tabletArgs,
  decorators: pane(736),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = canvas.getByTestId('sg-scroll');
    const head = canvas.getByTestId('sg-head');
    await waitFor(() => expect(getComputedStyle(body).overflowX).toBe('auto'));
    head.style.boxSizing = 'border-box';
    head.style.borderRight = '15px solid transparent';
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(head.scrollWidth - head.clientWidth).toBeGreaterThan(body.scrollWidth - body.clientWidth));
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    body.scrollLeft = body.scrollWidth;
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(head.scrollLeft).toBe(body.scrollLeft));
    // The header reaches further than the days can follow: the write to the days clamps, no event.
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await scrollTo(head, head.scrollWidth);
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    body.scrollLeft = 200;
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(head.scrollLeft).toBe(200));
  },
};

/** U1: today's header label as the admin writes it. */
const TODAY_COLUMNS = COLUMNS.map((column, day) => (day === 0 ? { ...column, label: 'Hoje · Seg 19/10' } : column));

/** U1: at the admin's real widths every note and every day header is whole: a long one wraps. */
async function nothingCut(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  await waitFor(() => expect(canvas.getAllByRole('columnheader').length).toBeGreaterThan(0));
  const lines = [...canvasElement.querySelectorAll<HTMLElement>('[data-sg-line="note"], [data-sg-col="full"]')];
  await waitFor(() => expect(lines.length).toBeGreaterThan(7));
  for (const line of lines) {
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the layout at the pane's pinned width
    await waitFor(() => expect({ text: line.textContent, cut: line.scrollWidth > line.clientWidth + 0.5 }).toEqual({ text: line.textContent, cut: false }));
  }
  const hours = [...canvasElement.querySelectorAll<HTMLElement>('[data-sg-line="label"]')];
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the layout at the pane's pinned width
  for (const line of hours) await waitFor(() => expect(line.getClientRects().length).toBe(1));
}
const u1Args = { ...tabletArgs, columns: TODAY_COLUMNS };
export const NothingCutAt923: Story = { args: u1Args, decorators: laptop(923), play: async ({ canvasElement }) => nothingCut(canvasElement) };
export const NothingCutAt940: Story = { args: u1Args, decorators: laptop(940), play: async ({ canvasElement }) => nothingCut(canvasElement) };
export const NothingCutAt1216: Story = { args: u1Args, decorators: laptop(1216), play: async ({ canvasElement }) => nothingCut(canvasElement) };

/** U2: the header only follows; it is no scroller (so no tab stop), and a sideways wheel over it scrolls the days. */
export const HeaderIsNoScrollerOfItsOwn: Story = {
  // Reads `sg-head`, the web header's own scroller. The native header scrolls inside the days' one scroller; `harness/native/tests/schedule-grid.spec.ts` checks that both move together and where `scrollToDay` opens.
  tags: ['native-skip'],
  args: tabletArgs,
  decorators: pane(704),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = canvas.getByTestId('sg-scroll');
    const head = canvas.getByTestId('sg-head');
    await waitFor(() => expect(getComputedStyle(body).overflowX).toBe('auto'));
    await expect(getComputedStyle(head).overflowX).toBe('hidden');
    fireEvent.wheel(head, { deltaX: 120 });
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(body.scrollLeft).toBe(120));
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    await waitFor(() => expect(head.scrollLeft).toBe(120));
  },
};

/** U3: walking right, each day the keyboard reaches is whole inside the days, its ring too. */
async function keyboardWalksRight(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const body = canvas.getByTestId('sg-scroll');
  await waitFor(() => expect(getComputedStyle(body).overflowX).toBe('auto'));
  const first = canvasElement.querySelector<HTMLElement>('[data-sg-focus][data-sg-row="bia"][data-sg-day="1"]');
  if (!first) throw new Error('no day 1');
  await userEvent.click(first);
  await waitFor(() => expect(first).toHaveFocus());
  for (let day = 2; day <= 6; day += 1) {
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect((canvasElement.ownerDocument.activeElement as HTMLElement).dataset.sgDay).toBe(String(day)));
    const focused = canvasElement.ownerDocument.activeElement as HTMLElement;
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    const edge = (): number => body.getBoundingClientRect().left + body.clientWidth;
    const style = getComputedStyle(focused);
    const ring = Number.parseFloat(style.outlineWidth) + Math.max(0, Number.parseFloat(style.outlineOffset));
    await waitFor(() => expect(ring).toBeGreaterThan(0));
    await waitFor(() => expect(focused.getBoundingClientRect().right + ring).toBeLessThanOrEqual(edge() + 0.5));
  }
}
// The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
export const KeyboardReachesTheRightEdge704: Story = { tags: ['native-skip'], args: tabletArgs, decorators: pane(704), play: async ({ canvasElement }) => keyboardWalksRight(canvasElement) };
// The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
export const KeyboardReachesTheRightEdge836: Story = { tags: ['native-skip'], args: tabletArgs, decorators: pane(836), play: async ({ canvasElement }) => keyboardWalksRight(canvasElement) };

/** U4: six people, so a row can sit under the sticky header while the page scrolls. */
const SIX = ['Ana Lima', 'Bia Souza', 'Carla Mendes', 'Diego Reis', 'Eva Prado', 'Fábio Dias'];
const sixArgs = {
  groups: [{ title: 'Entregas', rows: SIX.map((label) => ({ id: (label.split(' ')[0] ?? label).toLowerCase(), label, total: '—' })) }],
  cell: (): ScheduleGridCell => ({ blocks: [] }),
};

/** U4: ArrowUp into a row the sticky header covers brings it out below the header. */
async function keyboardClearsTheHeader(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const head = canvas.getByTestId('sg-head');
  const start = canvasElement.querySelector<HTMLElement>('[data-sg-focus][data-sg-row="diego"][data-sg-day="1"]');
  if (!start) throw new Error('no diego');
  await userEvent.click(start);
  await waitFor(() => expect(start).toHaveFocus());
  // Diego just below the header, Carla's row under it.
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the page scrolling under a sticky header
  window.scrollBy(0, start.getBoundingClientRect().top - head.getBoundingClientRect().height - 8);
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the page scrolling under a sticky header
  await waitFor(() => expect(head.getBoundingClientRect().top).toBe(0));
  await userEvent.keyboard('{ArrowUp}');
  await waitFor(() => expect((canvasElement.ownerDocument.activeElement as HTMLElement).dataset.sgRow).toBe('carla'));
  const focused = canvasElement.ownerDocument.activeElement as HTMLElement;
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the page scrolling under a sticky header
  await waitFor(() => expect(focused.getBoundingClientRect().top).toBeGreaterThanOrEqual(head.getBoundingClientRect().bottom - 0.5));
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the page scrolling under a sticky header
  window.scrollTo(0, 0);
}
// The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
export const KeyboardClearsTheStickyHeader704: Story = { tags: ['native-skip'], args: sixArgs, decorators: laptop(704), play: async ({ canvasElement }) => keyboardClearsTheHeader(canvasElement) };
// The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
export const KeyboardClearsTheStickyHeader1216: Story = { tags: ['native-skip'], args: sixArgs, decorators: laptop(1216), play: async ({ canvasElement }) => keyboardClearsTheHeader(canvasElement) };

/** A host that places a turno where the grid asks for one. */
function CreatingHost(props: React.ComponentProps<typeof ScheduleGrid>): React.JSX.Element {
  const [made, setMade] = useState<Record<string, ScheduleGridCell>>({});
  return (
    <ScheduleGrid
      {...props}
      cell={(rowId, day) => made[`${rowId}:${day}`] ?? props.cell(rowId, day)}
      onCreate={(rowId, days) => {
        props.onCreate?.(rowId, days);
        setMade((before) => ({
          ...before,
          ...Object.fromEntries(days.map((day) => [`${rowId}:${day}`, { blocks: [{ id: `new-${rowId}-${day}`, label: '08:00–14:00', tone: 'plan' as const }] }])),
        }));
      }}
    />
  );
}

/** Enter on an empty day's "+" creates there, and focus moves to the new block (the "+" is gone). */
export const KeyboardCreateFocusesTheNewBlock: Story = {
  // The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
  tags: ['native-skip'],
  render: (args) => <CreatingHost {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // Ana's Wednesday turno, then the arrow to her empty Thursday's "+".
    await userEvent.click(canvas.getByTestId('sg-block-k1'));
    await userEvent.keyboard('{ArrowRight}');
    const plus = canvasElement.querySelector<HTMLElement>('button[data-sg-focus][data-sg-row="ana"][data-sg-day="3"]');
    if (!plus) throw new Error('no empty day');
    await waitFor(() => expect(plus).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(args.onCreate).toHaveBeenCalledWith('ana', [3]));
    await waitFor(() => expect(canvas.getByTestId('sg-block-new-ana-3')).toHaveFocus());
  },
};

/**
 * FUT-3831: a week that started before today. Monday and Tuesday have gone
 * (`closed`): Ana's Monday turno is still there, everything else on them is
 * empty and takes no new turno. Wednesday is today.
 */
const CLOSED_COLUMNS = COLUMNS.map((column, day) => ({ label: column.label, sublabel: 'ninguém', today: day === 2, past: day < 2 }));
const CLOSED_CELLS: Record<string, ScheduleGridCell> = {
  'ana:0': { blocks: [{ id: 'p1', label: '08:00–14:00', tone: 'plan', movable: true, copyable: true }], closed: true },
  'ana:1': { blocks: [], closed: true },
  'ana:3': { blocks: [{ id: 'k1', label: '11:00–19:00', tone: 'plan', movable: true, copyable: true }] },
  'bia:0': { blocks: [], closed: true, closedLabel: 'Já passou' },
  'bia:1': { blocks: [], closed: true, closedLabel: 'Já passou' },
};
const closedArgs = {
  columns: CLOSED_COLUMNS,
  cell: (rowId: string, day: number): ScheduleGridCell => CLOSED_CELLS[`${rowId}:${day}`] ?? { blocks: [] },
};

/** A closed day draws no "+", no hatch and no label, and Tab and the arrows pass over it. */
export const ClosedDayHasNoPlusAndNoTabStop: Story = {
  // Tab order and arrows are FUT-7828's on native; `ScheduleGrid.native.test.tsx` checks the closed day without "+", hatch or label.
  tags: ['native-skip'],
  args: closedArgs,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const closed = canvas.getByTestId('sg-cell-ana-1');
    await waitFor(() => expect(within(closed).queryByRole('button')).toBeNull());
    await expect(closed.textContent).toBe('');
    await expect(closed).not.toHaveAttribute('aria-label');
    await expect(getComputedStyle(closed).backgroundImage).toBe('none');
    await expect(within(canvas.getByTestId('sg-cell-ana-2')).getByRole('button')).toBeInTheDocument();
    await userEvent.click(canvas.getByTestId('sg-block-p1'));
    await waitFor(() => expect(canvas.getByTestId('sg-block-p1')).toHaveFocus());
    await userEvent.tab();
    const afterTab = canvasElement.ownerDocument.activeElement as HTMLElement;
    await expect(afterTab.dataset.sgRow).toBe('ana');
    await expect(afterTab.dataset.sgDay).toBe('2');
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(canvas.getByTestId('sg-block-p1')).toHaveFocus());
  },
};

/** A create drag across the gone days lands only on the open ones, and draws no ghost on a closed day. */
export const DragSkipsAClosedDay: Story = {
  // Drag, copy, move and their grips are FUT-7828's on native.
  tags: ['native-skip'],
  args: closedArgs,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    press(within(canvas.getByTestId('sg-cell-bia-3')).getByRole('button'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-2'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-1'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-0'));
    await settle();
    await waitFor(() => expect(canvas.getByTestId('sg-cell-bia-2')).toHaveTextContent('08:00–14:00'));
    await expect(canvas.getByTestId('sg-cell-bia-1')).not.toHaveTextContent('08:00–14:00');
    lift(canvas.getByTestId('sg-cell-bia-0'));
    await waitFor(() => expect(args.onCreate).toHaveBeenCalledWith('bia', [2, 3]));
    await expect(args.onCreate).toHaveBeenCalledTimes(1);
  },
};

/** A move dropped on a closed day does nothing; a copy dragged across one skips it; an open day still takes both. */
export const MoveAndCopyRefuseAClosedDay: Story = {
  // Drag, copy, move and their grips are FUT-7828's on native.
  tags: ['native-skip'],
  args: closedArgs,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    press(canvas.getByTestId('sg-block-k1'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-1'));
    await settle();
    lift(canvas.getByTestId('sg-cell-bia-1'));
    await waitFor(() => expect(args.onMove).not.toHaveBeenCalled());
    press(canvas.getByTestId('sg-grip-l-k1'));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-2'));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-1'));
    await settle();
    lift(canvas.getByTestId('sg-cell-ana-1'));
    await waitFor(() => expect(args.onCopy).toHaveBeenCalledWith('k1', [2]));
    press(canvas.getByTestId('sg-block-k1'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-2'));
    await settle();
    lift(canvas.getByTestId('sg-cell-bia-2'));
    await waitFor(() => expect(args.onMove).toHaveBeenCalledWith('k1', 'bia', 2));
    await expect(args.onMove).toHaveBeenCalledTimes(1);
  },
};

/** A turno on a gone day still shows and still opens. */
export const BlockOnAClosedDayStillOpens: Story = {
  args: closedArgs,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('sg-block-p1')).toHaveTextContent('08:00–14:00');
    await userEvent.click(canvas.getByTestId('sg-block-p1'));
    await waitFor(() => expect(args.onBlockClick).toHaveBeenCalledWith('p1'));
  },
};

/** A block on a gone day still copies and moves OUT of it: only the days it lands on must be open. */
export const MoveAndCopyOutOfAClosedDay: Story = {
  // Drag, copy, move and their grips are FUT-7828's on native.
  tags: ['native-skip'],
  args: closedArgs,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    press(canvas.getByTestId('sg-grip-r-p1'));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-1'));
    await settle();
    over(canvas.getByTestId('sg-cell-ana-2'));
    await settle();
    lift(canvas.getByTestId('sg-cell-ana-2'));
    await waitFor(() => expect(args.onCopy).toHaveBeenCalledWith('p1', [2]));
    press(canvas.getByTestId('sg-block-p1'));
    await settle();
    over(canvas.getByTestId('sg-cell-bia-2'));
    await settle();
    lift(canvas.getByTestId('sg-cell-bia-2'));
    await waitFor(() => expect(args.onMove).toHaveBeenCalledWith('p1', 'bia', 2));
    await expect(args.onBlockClick).not.toHaveBeenCalled();
  },
};

/** A gone day draws no fill (only the divider border), its header reads in the secondary ink, and its words are for a screen reader only. */
export const ClosedDayLooksQuietAndIsNamedForScreenReaders: Story = {
  // Reads a header's ink off its box and the hidden words' CSS `clip`. Native ink is on the `Text`; `ScheduleGrid.native.test.tsx` checks both inks, the empty fill and the hidden words.
  tags: ['native-skip'],
  args: closedArgs,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const closed = canvas.getByTestId('sg-cell-bia-1');
    const open = canvas.getByTestId('sg-cell-bia-3');
    await expect(getComputedStyle(closed).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    await expect(getComputedStyle(open).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    await expect(getComputedStyle(closed).borderTopColor).toBe(getComputedStyle(open).borderTopColor);
    const headers = canvas.getAllByRole('columnheader');
    const ink = (el: Element): string => getComputedStyle(el).color;
    const sublabel = within(headers[0] as HTMLElement).getByText('ninguém');
    await expect(ink(headers[0] as HTMLElement)).toBe(ink(sublabel));
    await expect(ink(headers[3] as HTMLElement)).not.toBe(ink(headers[0] as HTMLElement));
    await expect(ink(headers[2] as HTMLElement)).not.toBe(ink(headers[3] as HTMLElement));
    const words = within(closed).getByText('Já passou');
    const box = words.getBoundingClientRect();
    await expect(box.width * box.height).toBeLessThanOrEqual(1);
    await expect(getComputedStyle(words).clip).toBe('rect(0px, 0px, 0px, 0px)');
    await expect(canvas.getByTestId('sg-cell-ana-1').textContent).toBe('');
  },
};

/**
 * Day `day`'s left edge sits right after the pinned names (and the gap), and its header is over it —
 * or, when the days cannot scroll that far, they are at the end of their reach with the day whole.
 */
async function opensOn(canvasElement: HTMLElement, day: number): Promise<void> {
  const canvas = within(canvasElement);
  const body = canvas.getByTestId('sg-scroll');
  const names = canvas.getAllByRole('rowheader')[0] as HTMLElement;
  const gap = Number.parseFloat(getComputedStyle(canvas.getByTestId('sg-row-ana')).columnGap) || 0;
  const target = canvas.getByTestId(`sg-cell-ana-${day}`);
  const header = canvas.getAllByRole('columnheader')[day] as HTMLElement;
  const firstAfterNames = (): number => target.getBoundingClientRect().left - (names.getBoundingClientRect().right + gap);
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  const atTheEnd = (): boolean => body.scrollLeft >= body.scrollWidth - body.clientWidth - 1;
  await waitFor(() => expect(Math.abs(firstAfterNames()) <= 1 || (atTheEnd() && firstAfterNames() > 0)).toBe(true));
  await expect(target.getBoundingClientRect().right).toBeLessThanOrEqual(body.getBoundingClientRect().right + 0.5);
  await expect(Math.abs(header.getBoundingClientRect().left - target.getBoundingClientRect().left)).toBeLessThanOrEqual(1);
}

/** A host that re-renders with the same day, and moves to another one. */
function ScrollToDayHost(args: React.ComponentProps<typeof ScheduleGrid>): React.JSX.Element {
  const [day, setDay] = useState(3);
  const [renders, setRenders] = useState(0);
  return (
    <div>
      <button type="button" onClick={() => setRenders(renders + 1)}>
        Redesenhar ({renders})
      </button>
      <button type="button" onClick={() => setDay(1)}>
        Ir para terça
      </button>
      <ScheduleGrid {...args} totalLabel={renders % 2 ? 'horas' : 'h'} scrollToDay={day} />
    </div>
  );
}

/**
 * The Turnos review (FUT-3831): at a 900px and a 768px window the days scroll
 * sideways and a week opened on a Thursday showed three gone days and today as
 * a sliver. `scrollToDay` opens it on Thursday, first after the names, at
 * once, without taking focus or moving the page; the person's own scroll then
 * survives a re-render with the same day, and a new day scrolls again.
 */
async function scrollToDay(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const body = canvas.getByTestId('sg-scroll');
  const head = canvas.getByTestId('sg-head');
  const page = canvasElement.ownerDocument.defaultView;
  if (!page) throw new Error('no window');
  await waitFor(() => expect(getComputedStyle(body).overflowX).toBe('auto'));
  await opensOn(canvasElement, 3);
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  await expect(head.scrollLeft).toBe(body.scrollLeft);
  await expect(canvasElement.contains(canvasElement.ownerDocument.activeElement)).toBe(false);
  await expect(page.scrollY).toBe(0);
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  body.scrollLeft = 20;
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  await waitFor(() => expect(head.scrollLeft).toBe(20));
  const redraw = canvas.getByRole('button', { name: /Redesenhar/ });
  await userEvent.click(redraw);
  await waitFor(() => expect(redraw).toHaveTextContent('Redesenhar (1)'));
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  await expect(body.scrollLeft).toBe(20);
  const tuesday = canvas.getByRole('button', { name: 'Ir para terça' });
  await userEvent.click(tuesday);
  await opensOn(canvasElement, 1);
  await waitFor(() => expect(tuesday).toHaveFocus());
}

export const ScrollToDay836: Story = {
  // Reads `sg-head`, the web header's own scroller. The native header scrolls inside the days' one scroller; `harness/native/tests/schedule-grid.spec.ts` checks that both move together and where `scrollToDay` opens.
  tags: ['native-skip'],
  args: tabletArgs,
  decorators: pane(836),
  render: (args) => <ScrollToDayHost {...args} />,
  play: async ({ canvasElement }) => scrollToDay(canvasElement),
};
export const ScrollToDay704: Story = {
  // Reads `sg-head`, the web header's own scroller. The native header scrolls inside the days' one scroller; `harness/native/tests/schedule-grid.spec.ts` checks that both move together and where `scrollToDay` opens.
  tags: ['native-skip'],
  args: tabletArgs,
  decorators: pane(704),
  render: (args) => <ScrollToDayHost {...args} />,
  play: async ({ canvasElement }) => scrollToDay(canvasElement),
};

/**
 * The Turnos review (FUT-3831): scrolled sideways, a group's title ("COZINHA")
 * slid off under the pinned names and read "IA". It is pinned with the names:
 * whole and at the days' left edge at every scroll, the far end included.
 */
async function groupTitleStays(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const body = canvas.getByTestId('sg-scroll');
  const title = canvasElement.querySelector<HTMLElement>('[data-sg-group-title]');
  if (!title) throw new Error('no group title');
  await waitFor(() => expect(getComputedStyle(body).overflowX).toBe('auto'));
  const width = title.getBoundingClientRect().width;
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  for (const left of [0, 200, body.scrollWidth]) {
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
    body.scrollLeft = left;
    await waitFor(() => expect(Math.abs(title.getBoundingClientRect().left - body.getBoundingClientRect().left)).toBeLessThanOrEqual(0.5));
    await expect(title.getBoundingClientRect().width).toBe(width);
  }
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: the pane's width is pinned by the story's wrapper
  await expect(body.scrollLeft).toBeGreaterThan(0);
}

const kitchenArgs = {
  ...tabletArgs,
  groups: [{ title: 'Cozinha', rows: [{ id: 'ana', label: 'Ana Lima', total: '8h' }, { id: 'bia', label: 'Bia Souza', total: '—' }] }],
};

// Compares the title with the scroller's left edge. The native names and titles stand beside the scroller; `harness/native/tests/schedule-grid.spec.ts` checks the title at every scroll.
export const GroupTitleStaysPinned836: Story = { tags: ['native-skip'], args: kitchenArgs, decorators: pane(836), play: async ({ canvasElement }) => groupTitleStays(canvasElement) };
export const GroupTitleStaysPinnedFourteenDays: Story = {
  // Compares the title with the scroller's left edge. The native names and titles stand beside the scroller; `harness/native/tests/schedule-grid.spec.ts` checks the title at every scroll.
  tags: ['native-skip'],
  args: { ...kitchenArgs, columns: FORTNIGHT },
  decorators: laptop(1216),
  play: async ({ canvasElement }) => groupTitleStays(canvasElement),
};

/**
 * FUT-3882: the corner is the pinned mask over the names, so it stays the
 * header row's full height, with words or without, and a day scrolled
 * sideways never shows above the names.
 */
async function cornerMasks(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const header = canvas.getByTestId('sg-header');
  const row = header.getBoundingClientRect();
  const style = getComputedStyle(header);
  const padTop = parseFloat(style.paddingTop);
  const padBottom = parseFloat(style.paddingBottom);
  const corner = canvas.getByTestId('sg-corner').getBoundingClientRect();
  // The row's whole content box: as tall as the tallest day header, never shrunk to its own words.
  await expect(Math.abs(corner.height - (row.height - padTop - padBottom))).toBeLessThan(1);
  await expect(Math.abs(corner.top - (row.top + padTop))).toBeLessThan(1);
  const scroller = canvasElement.querySelector('[data-sg-scroll]');
  if (!(scroller instanceof HTMLElement)) throw new Error('no scroller');
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is the sideways scroll itself: the pane's width is pinned by the story's wrapper
  scroller.scrollLeft = 250;
  fireEvent.scroll(scroller);
  const tuesday = canvas.getAllByRole('columnheader')[1] as HTMLElement;
  await waitFor(() => expect(tuesday.getBoundingClientRect().left).toBeLessThan(corner.right));
  // Whatever slid under the corner is covered by it: the topmost element at the corner's top is the corner.
  const hit = canvasElement.ownerDocument.elementFromPoint(corner.left + corner.width / 2, corner.top + 2);
  await expect(hit === canvas.getByTestId('sg-corner') || canvas.getByTestId('sg-corner').contains(hit)).toBe(true);
}

/** Without words: the corner is the row's full height and masks the scrolled days. */
// Reads boxes in the first frame. React Native reports a box only after it is drawn (`onLayout`), so the pane is settled one frame later; `harness/native/tests/schedule-grid.spec.ts` checks the settled boxes.
export const CornerMasksWithoutWords: Story = { tags: ['native-skip'], decorators: pane(390), play: async ({ canvasElement }) => cornerMasks(canvasElement) };

/** With words and adornments taller than the label: the same. */
export const CornerMasksWithWords: Story = {
  // Reads boxes in the first frame. React Native reports a box only after it is drawn (`onLayout`), so the pane is settled one frame later; `harness/native/tests/schedule-grid.spec.ts` checks the settled boxes.
  tags: ['native-skip'],
  decorators: pane(390),
  args: {
    corner: 'Movimento, 11h–23h',
    columns: COLUMNS.map((column) => ({ ...column, adornment: <span style={{ display: 'block', height: 30 }}>banda</span> })),
  },
  play: async ({ canvasElement }) => cornerMasks(canvasElement),
};
