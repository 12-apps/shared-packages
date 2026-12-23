import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { vi } from 'vitest';

import { touch } from '../../../../platform/__tests__/touch.fixture';
import { LONG_PRESS_MS } from '../../../../platform/long-press-drag.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { DayRuler } from '../DayRuler.native';
import type { DayRulerProps, DayRulerRow } from '../DayRuler.types.native';
import { DAY_RULER_LABELS } from '../day-ruler-words.native';

/** A block that moves and changes, one that does neither, and an empty track, on a day from 06:00 to 02:00. */
export const ROWS: DayRulerRow[] = [
  {
    id: 'ana',
    label: 'Ana Lima',
    meta: 'escala',
    group: 'Cozinha',
    blocks: [
      { id: 'p1', start: 8, end: 14, label: '08:00–14:00', shortLabel: '08:00', tone: 'plan', movable: true, resizable: true },
      { id: 'f1', start: 18, end: 22, label: '18:00–22:00', tone: 'late', selected: true, title: 'atrasada desde 18:00' },
    ],
  },
  { id: 'bia', label: 'Bia Souza', group: 'Salão', blocks: [], actual: { start: 9, end: 12 }, actualLabel: 'sem escala · desde 09:00' },
];

/** A host that keeps what is reported to it and changes nothing by itself. */
export function host() {
  const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
  const props: DayRulerProps = { ...on, rows: ROWS, labels: DAY_RULER_LABELS['pt-BR'], 'aria-label': 'Escala do dia', dataTestId: 'dr' };
  return { on, props };
}

const tree = (props: DayRulerProps): React.JSX.Element => (
  <UiProvider theme={{ mode: 'light' }}>
    <DayRuler {...props} />
  </UiProvider>
);

/** Draws the ruler; `again` draws it with other props, as its host would. */
export function draw(props: DayRulerProps): { again: (next: DayRulerProps) => void } {
  const { rerender } = render(tree(props));
  return { again: (next) => rerender(tree(next)) };
}

export const at = (suffix: string): HTMLElement => screen.getByTestId(`dr-${suffix}`);
export const find = (suffix: string): HTMLElement | null => screen.queryByTestId(`dr-${suffix}`);

/** jsdom lays nothing out: every track starts at 200 and gives an hour 50 px. */
const TRACK = { left: 200, hour: 50, from: 6, hours: 20 };
export const xOf = (hour: number): number => TRACK.left + (hour - TRACK.from) * TRACK.hour;
export function standTracks(): void {
  const width = TRACK.hours * TRACK.hour;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: TRACK.left, x: TRACK.left, width, right: TRACK.left + width, top: 0, y: 0, height: 40, bottom: 40,
  } as DOMRect);
}

/** A mouse pressed on `from` at one hour and taken to another, the button still down. */
export function pressAndMove(from: Element, hour: number, to: number, pointerType = 'mouse'): void {
  fireEvent.pointerDown(from, { button: 0, buttons: 1, pointerType, clientX: xOf(hour) });
  fireEvent.pointerMove(window, { buttons: 1, pointerType, clientX: xOf(to) });
}
export const release = (): boolean => fireEvent.pointerUp(window, { pointerType: 'mouse' });

/** Whether a test's finger is on the screen now. */
let down = false;

/** A finger that rests on `on` until it holds, then goes to another hour without lifting. */
export function holdAndMove(on: Element, hour: number, to: number): void {
  down = true;
  touch(on, 'touchstart', [xOf(hour), 20], 1000);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  touch(on, 'touchmove', [xOf(to), 20], 1500);
}
export function lift(on: Element, hour: number): void {
  down = false;
  touch(on, 'touchend', [xOf(hour), 20], 2500);
}
/** For `afterEach`: no test leaves a finger on the screen for the next one. */
export function liftAll(): void {
  if (down) lift(document.body, 6);
}
