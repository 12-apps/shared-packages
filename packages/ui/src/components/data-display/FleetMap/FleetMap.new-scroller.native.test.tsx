import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { UIManager, type LayoutRectangle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FleetMap } from './FleetMap.native';
import type { FleetMapCopy, FleetUnit } from './FleetMap.types.native';
import { measureLayoutLate } from '../../../__tests__/device-host.native';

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

/** Puts the rows where a re-sort drew them: what a row answers when it is asked for its place. */
function draw(units: FleetUnit[]): void {
  units.forEach(({ id }, index) => {
    const row = screen.getByTestId(`fleet-${id}`);
    const box = new DOMRect(0, index * 100, 300, 100);
    Object.defineProperty(row, 'getBoundingClientRect', { configurable: true, value: () => box });
  });
}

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

  it('still knows where every row is after a Suspense boundary shows it again', async () => {
    const page = (until: Promise<void> | null, selectedId = 'e'): React.JSX.Element => (
      <React.Suspense fallback={null}>
        {board({ selectedId })}
        <Loads until={until} />
      </React.Suspense>
    );
    const { rerender } = render(page(null));
    swipe(350);
    draw(FLEET);
    const { until, settle } = deferred();
    await act(async () => rerender(page(until)));
    await act(async () => settle());
    rerender(page(null, 'b'));
    await waitFor(() => expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 100, behavior: 'auto' }));
  });
});

describe('FleetMap (native): the roster re-sorted by a poll', () => {
  const by = (ids: string): FleetUnit[] => [...ids].map((id) => FLEET.find((unit) => unit.id === id) as FleetUnit);
  /** `FleetMap` sorts by age, so the ages are what a poll changes. */
  const aged = (ids: string): FleetUnit[] => by(ids).map((unit, index) => ({ ...unit, staleSeconds: index }));
  const settled = (): void => act(() => void vi.runAllTimers());

  beforeEach(() => {
    vi.useFakeTimers();
    measureLayoutLate();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** `e` is cut by the top edge at 450, then a poll moves it to `ids`' order. */
  function resorted(ids: string, offset = 450) {
    const view = swiped(offset);
    settled();
    rerenderTo(view, ids);
    return view;
  }
  function rerenderTo({ rerender }: ReturnType<typeof render>, ids: string, selectedId = 'e'): void {
    rerender(board({ units: aged(ids), selectedId }));
    draw(aged(ids));
  }

  it.each([
    ['a browser, which reports no layout of a row that kept its size', () => {}],
    ['a device, which reports each row that moved', () => [...'aebcdf'].forEach((id, index) => layOut(screen.getByTestId(`fleet-${id}`), index * 100, 100))],
  ])('shows the selected row where it is now, in %s', (_name, report) => {
    resorted('aebcdf');
    report();
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 100, behavior: 'auto' });
  });

  it('leaves nothing waiting when the row is in view where it is now', () => {
    resorted('abcedf', 250);
    settled();
    expect(scroll).not.toHaveBeenCalled();
    swipe(0);
    [...'abcedf'].forEach((id, index) => layOut(screen.getByTestId(`fleet-${id}`), index * 100, 120));
    settled();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('moves nothing for a poll that leaves the selected row in its place', () => {
    resorted('bacdef', 0);
    settled();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('shows only the last selection when it moves before the row has answered', () => {
    const poll = resorted('aebcdf');
    rerenderTo(poll, 'aebcdf', 'a');
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 0, behavior: 'auto' });
  });

  it('shows a row selected later where the re-sort left it', () => {
    const poll = resorted('febcda', 0);
    settled();
    rerenderTo(poll, 'febcda', 'a');
    settled();
    // `e`, second now, is in view at 0, so only `a` moved the list.
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 400, behavior: 'auto' });
  });

  it('moves nothing for a row that is not drawn', () => {
    const { rerender } = swiped(450);
    settled();
    rerender(board({ units: aged('aebcdf') }));
    settled();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('counts from the content, not from the window, in a list that is scrolled', () => {
    const poll = swiped(450);
    settled();
    const content = roster().firstElementChild as HTMLElement;
    Object.defineProperty(content, 'getBoundingClientRect', { value: () => new DOMRect(0, -350, 300, 600) });
    rerenderTo(poll, 'aebcdf');
    // 100 from the window's top edge to the list's, and 450 scrolled away.
    Object.defineProperty(screen.getByTestId('fleet-e'), 'getBoundingClientRect', { value: () => new DOMRect(0, -250, 300, 100) });
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 100, behavior: 'auto' });
  });

  it('shows a row that cannot be measured where it last said it was', () => {
    const poll = swiped(350);
    settled();
    screen.getByTestId('fleet-b').style.display = 'none';
    rerenderTo(poll, 'abcdef', 'b');
    settled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 100, behavior: 'auto' });
  });

  it('asks with `measureLayout` alone: `measure` says 0, 0 on the old architecture of Android', () => {
    const measure = vi.spyOn(UIManager, 'measure').mockImplementation((_node, answer) => answer(0, 0, 300, 100, 0, 0));
    resorted('aebcdf');
    settled();
    expect(measure).not.toHaveBeenCalled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 100, behavior: 'auto' });
  });
});
