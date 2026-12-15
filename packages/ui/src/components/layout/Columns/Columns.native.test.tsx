import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Columns } from './Columns.native';

/**
 * The native half measures itself: `onLayout`, which react-native-web reads
 * from one ResizeObserver and the element's offset box. jsdom lays nothing
 * out, so both are supplied, as the Dialog keyboard test does.
 */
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
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 200 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const twoColumns = () => (
  <Columns columns={[3, 2]} from={760} gap={2} align="start" dataTestId="cols">
    <div data-testid="a">a</div>
    <div data-testid="b">b</div>
    <div data-testid="c">c</div>
  </Columns>
);

/** The cell a child sits in, and the row that cell sits in. */
const cellOf = (id: string) => screen.getByTestId(id).parentElement as HTMLElement;
const rowOf = (id: string) => cellOf(id).parentElement as HTMLElement;

/** A child with state of its own that reports each mount: a remount loses what was typed. */
function Field({ onMount }: { onMount: () => void }) {
  React.useEffect(onMount, [onMount]);
  const [value, setValue] = React.useState('initial');
  return <input data-testid="field" value={value} onChange={(event) => setValue(event.target.value)} />;
}

const field = () => screen.getByTestId('field') as HTMLInputElement;

describe('Columns (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('is one column before it has measured itself, the web narrow default', () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    expect(box).toHaveStyle({ gap: '16px', alignSelf: 'stretch' });
    expect(rowOf('a')).toHaveStyle({ flexDirection: 'column', gap: '16px' });
    expect(rowOf('b')).toBe(rowOf('a'));
    expect(cellOf('a')).not.toHaveStyle({ flexBasis: '0px' });
  });

  it('stays one column below its threshold (390)', async () => {
    render(twoColumns());
    layOut(screen.getByTestId('cols'), 390);
    await waitFor(() => expect(rowOf('b')).toHaveStyle({ flexDirection: 'column' }));
    expect(cellOf('b')).not.toHaveStyle({ flexBasis: '0px' });
  });

  it('sits side by side in its fractions from the threshold (1280), an extra child in one column of a new row', async () => {
    render(twoColumns());
    layOut(screen.getByTestId('cols'), 1280);
    await waitFor(() => expect(rowOf('a')).toHaveStyle({ flexDirection: 'row' }));
    const row = rowOf('a');
    expect(row).toHaveStyle({ gap: '16px', alignItems: 'flex-start' });
    expect(rowOf('b')).toBe(row);
    expect(rowOf('c')).not.toBe(row);
    expect(cellOf('a')).toHaveStyle({ flexGrow: '3', flexBasis: '0px', minWidth: '0px' });
    expect(cellOf('b')).toHaveStyle({ flexGrow: '2' });
    expect(cellOf('c')).toHaveStyle({ flexGrow: '3' });
    const pad = cellOf('c').nextElementSibling as HTMLElement;
    expect(pad).toHaveStyle({ flexGrow: '2', flexBasis: '0px' });
    expect(pad.childElementCount).toBe(0);
  });

  it('goes back to one column when the box narrows again', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 760);
    await waitFor(() => expect(rowOf('a')).toHaveStyle({ flexDirection: 'row' }));
    layOut(box, 759);
    await waitFor(() => expect(rowOf('a')).toHaveStyle({ flexDirection: 'column' }));
    expect(cellOf('c').nextElementSibling).toBeNull();
  });

  it('keeps a child mounted, with what was typed, through the first measure and across 759 -> 760 -> 759', async () => {
    const onMount = vi.fn();
    render(
      <Columns columns={[1, 1]} from={760} dataTestId="form">
        <Field onMount={onMount} />
        <div data-testid="other">b</div>
      </Columns>,
    );
    const box = screen.getByTestId('form');
    fireEvent.change(field(), { target: { value: 'typed' } });
    layOut(box, 759);
    await waitFor(() => expect(rowOf('field')).toHaveStyle({ flexDirection: 'column' }));
    expect(field().value).toBe('typed');
    layOut(box, 760);
    await waitFor(() => expect(rowOf('field')).toHaveStyle({ flexDirection: 'row' }));
    expect(field().value).toBe('typed');
    layOut(box, 759);
    await waitFor(() => expect(rowOf('field')).toHaveStyle({ flexDirection: 'column' }));
    expect(field().value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('keeps a child mounted when the box is wide from its first measure', async () => {
    const onMount = vi.fn();
    render(
      <Columns columns={[1, 1]} from={760} dataTestId="wide">
        <Field onMount={onMount} />
      </Columns>,
    );
    fireEvent.change(field(), { target: { value: 'typed' } });
    layOut(screen.getByTestId('wide'), 1280);
    await waitFor(() => expect(rowOf('field')).toHaveStyle({ flexDirection: 'row' }));
    expect(field().value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });
});
