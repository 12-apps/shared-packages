import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { LayoutRectangle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FleetMap } from './FleetMap.native';
import type { FleetMapCopy, FleetUnit } from './FleetMap.types.native';

const COPY: FleetMapCopy = {
  title: 'Frota',
  emptyTitle: 'Ninguém rodando',
  emptyDescription: 'Nenhum entregador reportou posição.',
  rosterLabel: 'Entregadores',
  freshness: { live: 'Ao vivo', lagging: 'Atrasado', stale: 'Parado' },
  lastSeen: (seconds) => `há ${seconds} s`,
  accuracy: (metres) => `±${metres} m`,
};

/** Freshest first, so the roster keeps this order. */
const FLEET: FleetUnit[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) => ({
  id,
  label: `Pessoa ${id}`,
  latitude: -23.55,
  longitude: -46.63,
  staleSeconds: index,
}));

const board = (props: Partial<React.ComponentProps<typeof FleetMap>> = {}): React.JSX.Element => (
  <FleetMap units={FLEET} copy={COPY} dataTestId="fleet" selectedId="e" onSelect={() => {}} {...props} />
);

const roster = (): HTMLElement => screen.getByTestId('fleet-roster');

/** Hands a node the layout a device would: jsdom measures nothing. */
type LaidOut = HTMLElement & { __reactLayoutHandler?: (event: { nativeEvent: { layout: LayoutRectangle } }) => void };
function layOut(node: HTMLElement, y: number, height: number): void {
  act(() => (node as LaidOut).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y, width: 300, height } } }));
}

/** Rows 100 apart: `e` is at 400. */
const layRows = (): void => FLEET.forEach(({ id }, index) => layOut(screen.getByTestId(`fleet-${id}`), index * 100, 100));
const layRoster = (): void => layOut(roster(), 0, 200);

let scroll: ReturnType<typeof vi.fn>;

beforeEach(() => {
  scroll = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scroll', { configurable: true, value: scroll });
});

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'scroll');
});

/** Suspends while it is given a promise that has not settled, as a sibling that loads. */
function Loads({ until }: { until: Promise<void> | null }): null {
  if (until) React.use(until);
  return null;
}

/** A promise and what settles it. */
function deferred(): { until: Promise<void>; settle: () => void } {
  const waiting: Array<() => void> = [];
  const until = new Promise<void>((resolve) => {
    waiting.push(resolve);
  });
  return { until, settle: () => waiting.forEach((resolve) => resolve()) };
}

/** Lays the roster out and swipes it. */
function swipe(scrollTop: number): void {
  layRows();
  layRoster();
  fireEvent.scroll(roster(), { target: { scrollTop } });
  scroll.mockClear();
}

/** A roster laid out and swiped to `offset`. At 350, `e` is in view, away from both edges. */
function swiped(offset: number) {
  const view = render(board());
  swipe(offset);
  return view;
}

describe('FleetMap (native): the roster on its first mount', () => {
  it('brings a row that is already selected into view', () => {
    render(board());
    layRows();
    layRoster();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 300, behavior: 'auto' });
  });
});

describe('FleetMap (native): the roster after a first load', () => {
  it.each([
    ['the rows first', [layRows, layRoster]],
    ['the roster first', [layRoster, layRows]],
  ])('brings the selected row into view in the new scroller, laid out %s', (_name, layouts) => {
    const { rerender } = swiped(350);
    const old = roster();
    rerender(board({ units: [], loading: true }));
    expect(screen.getByTestId('fleet-skeleton')).toBeInTheDocument();
    rerender(board());
    expect(roster()).not.toBe(old);
    layouts.forEach((lay) => lay());
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 300, behavior: 'auto' });
  });

  it('is not pulled back from a swipe by a poll or a layout of the same scroller', () => {
    const { rerender } = swiped(0);
    rerender(board({ loading: true }));
    rerender(board({ units: [...FLEET] }));
    layRows();
    layRoster();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('is not pulled back from a swipe when a Suspense boundary hides it and shows it again', async () => {
    const page = (until: Promise<void> | null, props = {}): React.JSX.Element => (
      <React.Suspense fallback={null}>
        {board(props)}
        <Loads until={until} />
      </React.Suspense>
    );
    const { rerender } = render(page(null, { units: [], loading: true }));
    rerender(page(null));
    swipe(0);
    const kept = roster();
    const { until, settle } = deferred();
    await act(async () => rerender(page(until)));
    await waitFor(() => expect(kept).not.toBeVisible());
    await act(async () => settle());
    expect(roster()).toBe(kept);
    expect(kept).toBeVisible();
    layRows();
    layRoster();
    expect(scroll).not.toHaveBeenCalled();
  });
});
