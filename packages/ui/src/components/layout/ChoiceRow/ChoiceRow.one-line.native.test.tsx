import { act, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ChoiceRow } from './ChoiceRow.native';
import { decide } from './decide.native';
import { Button } from '../../form/Button/Button.native';

/** `onLayout` is supplied, as in `ChoiceRow.native.test.tsx`. */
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
const drawn = () => window.getComputedStyle(row()).opacity === '1';
const slotOf = (id: string) => screen.getByTestId(id).parentElement as HTMLElement;
const clipOf = (id: string) => slotOf(id).querySelector<HTMLElement>(':scope > [aria-hidden="true"]');
const copyOf = (id: string) => clipOf(id)?.firstElementChild?.firstElementChild as HTMLElement;
const LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** The row laid out at `room`, then each option's copy at its one-line width. */
async function measured(room: number, widths: Record<string, number>): Promise<void> {
  layOut(row(), room);
  await waitFor(() => expect(Object.keys(widths).every((id) => clipOf(id))).toBe(true));
  for (const [id, width] of Object.entries(widths)) layOut(copyOf(id), width);
  await waitFor(() => expect(drawn()).toBe(true));
}

const choices = (labels: string[], props: Partial<React.ComponentProps<typeof ChoiceRow>> = { oneLineWhenAllFit: true }) => (
  <ChoiceRow dataTestId="row" {...props}>
    {labels.map((label) => (
      <Button key={label} dataTestId={label}>
        {label}
      </Button>
    ))}
  </ChoiceRow>
);

describe('ChoiceRow oneLineWhenAllFit (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it.each([3, 4, 5, 6])('puts %i that all fit in equal columns, and stacks them all when the row narrows', async (count) => {
    const labels = LABELS.slice(0, count);
    const room = count * 101 + (count - 1) * 8 + 1;
    render(choices(labels));
    await measured(room, Object.fromEntries(labels.map((label) => [label, 100])));
    expect(row()).toHaveStyle({ flexDirection: 'row', columnGap: '8px' });
    for (const label of labels) expect(slotOf(label)).toHaveStyle({ flexGrow: '1', flexBasis: '0px' });
    layOut(row(), room - 6);
    await waitFor(() => expect(row()).toHaveStyle({ flexDirection: 'column' }));
  });

  it('stacks them all for one label wider than its column, which then wraps', async () => {
    render(choices(['A', 'B', 'C']));
    await measured(500, { A: 60, B: 60, C: 180 });
    expect(row()).toHaveStyle({ flexDirection: 'column', rowGap: '8px' });
    expect(within(screen.getByTestId('C')).getByText('C')).not.toHaveStyle({ whiteSpace: 'nowrap' });
  });

  it('stays transparent until every option is measured', async () => {
    render(choices(['A', 'B', 'C']));
    layOut(row(), 500);
    await waitFor(() => expect(clipOf('C')).not.toBeNull());
    layOut(copyOf('A'), 60);
    layOut(copyOf('B'), 60);
    expect(drawn()).toBe(false);
    layOut(copyOf('C'), 60);
    await waitFor(() => expect(drawn()).toBe(true));
    expect(row()).toHaveStyle({ flexDirection: 'row' });
  });

  it('without the prop stacks three at once, and measures none of them', () => {
    render(choices(['A', 'B', 'C'], { maxWidth: 900 }));
    layOut(row(), 5000);
    expect(row()).toHaveStyle({ flexDirection: 'column', opacity: '1' });
    expect(row().style.maxWidth).toBe('');
    expect(clipOf('A')).toBeNull();
  });

  it.each([
    ['three without the prop', ['A', 'B', 'C'], {}],
    ['one', ['A'], { oneLineWhenAllFit: true }],
  ])('draws no copy of %s, which only stacks, once its width is known', async (_case, labels, props) => {
    render(
      <>
        {choices(labels, props)}
        {choices(['Y', 'Z'], { dataTestId: 'pair' })}
      </>,
    );
    layOut(row(), 500);
    layOut(screen.getByTestId('pair'), 500);
    // The pair was laid out last: once its copies are drawn, the row has heard its own width too.
    await waitFor(() => expect(clipOf('Z')).not.toBeNull());
    expect(labels.map(clipOf)).toEqual(labels.map(() => null));
    expect(drawn()).toBe(true);
  });

  it('is capped at maxWidth like two, since it can be a line', () => {
    render(choices(['A', 'B', 'C'], { oneLineWhenAllFit: true, maxWidth: 900 }));
    expect(row()).toHaveStyle({ maxWidth: '900px' });
  });

  it('takes the rounding of every report from the room', () => {
    expect(decide(319 + 1, [100, 100, 100], 8, 3)).toBe('columns');
    expect(decide(317.9, [100, 100, 100], 8, 3)).toBe('stacked');
  });
});
