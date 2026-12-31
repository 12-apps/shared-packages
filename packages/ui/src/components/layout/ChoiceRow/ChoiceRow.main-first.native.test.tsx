import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ChoiceRow } from './ChoiceRow.native';
import { decide } from './decide.native';
import { Button } from '../../form/Button/Button.native';

/** `mainFirst` (FUT-7257), native half. `onLayout` is supplied, as in `ChoiceRow.native.test.tsx`. */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 40 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const row = () => screen.getByTestId('row');
const slotOf = (id: string) => screen.getByTestId(id).parentElement as HTMLElement;
const clipOf = (id: string) => slotOf(id).querySelector<HTMLElement>(':scope > [aria-hidden="true"]');
const order = () => Array.from(row().children, (slot) => slot.querySelector('[data-testid]')?.getAttribute('data-testid'));

async function measured(room: number, widths: Record<string, number>): Promise<void> {
  layOut(row(), room);
  await waitFor(() => expect(Object.keys(widths).every((id) => clipOf(id))).toBe(true));
  for (const [id, width] of Object.entries(widths)) layOut(clipOf(id)?.firstElementChild?.firstElementChild as HTMLElement, width);
  await waitFor(() => expect(window.getComputedStyle(row()).opacity).toBe('1'));
}

const pair = (
  <ChoiceRow dataTestId="row" mainFirst>
    <Button dataTestId="main">Main</Button>
    <Button dataTestId="other">Other</Button>
  </ChoiceRow>
);

describe('ChoiceRow mainFirst (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('fits by the labels together: the main one last, taking the rest; first when stacked', async () => {
    render(pair);
    const main = screen.getByTestId('main');
    await measured(290, { main: 200, other: 80 });
    expect(row()).toHaveStyle({ flexDirection: 'row' });
    expect(row()).toHaveAttribute('data-layout', 'line');
    expect(order()).toEqual(['other', 'main']);
    expect(slotOf('main')).toHaveStyle({ flexGrow: '1', flexBasis: '0px' });
    expect(slotOf('other')).toHaveStyle({ flexGrow: '0', flexShrink: '0' });

    layOut(row(), 280);
    await waitFor(() => expect(row()).toHaveStyle({ flexDirection: 'column' }));
    expect(row()).toHaveAttribute('data-layout', 'stack');
    expect(order()).toEqual(['main', 'other']);
    expect(screen.getByTestId('main')).toBe(main);
  });

  it('keeps the written order of a plain row on one line', async () => {
    render(
      <ChoiceRow dataTestId="row">
        <Button dataTestId="main">Main</Button>
        <Button dataTestId="other">Other</Button>
      </ChoiceRow>,
    );
    await measured(600, { main: 200, other: 80 });
    expect(row()).toHaveStyle({ flexDirection: 'row' });
    expect(order()).toEqual(['main', 'other']);
  });

  it('puts three options on one line with the main one last', async () => {
    render(
      <ChoiceRow dataTestId="row" mainFirst>
        <Button dataTestId="main">Main</Button>
        <Button dataTestId="b">B</Button>
        <Button dataTestId="c">C</Button>
      </ChoiceRow>,
    );
    await measured(600, { main: 200, b: 80, c: 80 });
    expect(row()).toHaveAttribute('data-layout', 'line');
    expect(order()).toEqual(['c', 'b', 'main']);
  });

  it('takes the rounding of every report from the room', () => {
    expect(decide(289.5, [200, 80], 8, 2, true)).toBe('columns');
    expect(decide(289.4, [200, 80], 8, 2, true)).toBe('stacked');
  });
});
