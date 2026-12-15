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

/** The cell a child sits in: always a direct child of the box. */
const cellOf = (id: string) => screen.getByTestId(id).parentElement as HTMLElement;

/** A child with state of its own that reports each mount: a remount loses what was typed. */
function Field({ onMount }: { onMount: () => void }) {
  React.useEffect(onMount, [onMount]);
  const [value, setValue] = React.useState('initial');
  return <input data-testid="field" value={value} onChange={(event) => setValue(event.target.value)} />;
}

const field = () => screen.getByTestId('field') as HTMLInputElement;

/** A Columns whose first child comes and goes, before a typed field. */
function WithBanner({ banner, onMount }: { banner: boolean; onMount: () => void }) {
  return (
    <Columns columns={[1, 1]} from={760} dataTestId="banner-box">
      {banner ? <div data-testid="banner">banner</div> : null}
      <div data-testid="other">other</div>
      <Field onMount={onMount} />
    </Columns>
  );
}

describe('Columns (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('is one column before it has measured itself, filling its parent as the web box does', () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    expect(box).toHaveStyle({ flexDirection: 'column', gap: '16px', width: '100%', flexShrink: '1', minWidth: '0px' });
    expect(cellOf('a').parentElement).toBe(box);
    expect(cellOf('a')).not.toHaveStyle({ width: '0px' });
  });

  it('stays one column below its threshold (390)', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 390);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
    expect(cellOf('b').style.width).toBe('');
  });

  it('wraps side by side in its fractions from the threshold (1280), an extra child one column wide', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 1280);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    expect(box).toHaveStyle({ flexWrap: 'wrap', alignItems: 'flex-start' });
    // (1280 - 1 - 16) split 3:2 = 757.8 and 505.2, floored to 1/64 px.
    expect(cellOf('a')).toHaveStyle({ width: '757.796875px', minWidth: '0px' });
    expect(cellOf('b')).toHaveStyle({ width: '505.1875px' });
    expect(cellOf('c')).toHaveStyle({ width: '757.796875px' });
    for (const id of ['a', 'b', 'c']) expect(cellOf(id).parentElement).toBe(box);
  });

  it('keeps its cell widths for a measure a px off, and follows a real resize', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 1280);
    await waitFor(() => expect(cellOf('a')).toHaveStyle({ width: '757.796875px' }));
    layOut(box, 1279);
    await waitFor(() => expect(cellOf('a')).toHaveStyle({ width: '757.796875px' }));
    layOut(box, 1200);
    await waitFor(() => expect(cellOf('a')).toHaveStyle({ width: '709.796875px' }));
  });

  it('goes back to one column when the box narrows again', async () => {
    render(twoColumns());
    const box = screen.getByTestId('cols');
    layOut(box, 760);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    layOut(box, 759);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
    expect(cellOf('a').style.width).toBe('');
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
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
    expect(field().value).toBe('typed');
    layOut(box, 760);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    expect(field().value).toBe('typed');
    layOut(box, 759);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'column' }));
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
    const box = screen.getByTestId('wide');
    fireEvent.change(field(), { target: { value: 'typed' } });
    layOut(box, 1280);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: 'row' }));
    expect(field().value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['narrow', 390, 'column'],
    ['wide', 1280, 'row'],
  ])('keeps a child mounted when a sibling before it goes and comes back (%s)', async (_, width, direction) => {
    const onMount = vi.fn();
    const { rerender } = render(<WithBanner banner onMount={onMount} />);
    const box = screen.getByTestId('banner-box');
    layOut(box, width);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: direction }));
    fireEvent.change(field(), { target: { value: 'typed' } });
    rerender(<WithBanner banner={false} onMount={onMount} />);
    await waitFor(() => expect(screen.queryByTestId('banner')).toBeNull());
    expect(field().value).toBe('typed');
    rerender(<WithBanner banner onMount={onMount} />);
    expect(screen.getByTestId('banner')).toBeInTheDocument();
    expect(field().value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['narrow', 390, 'column'],
    ['wide', 1280, 'row'],
  ])('keeps keyed children mounted when one is inserted at the front (%s)', async (_, width, direction) => {
    const mounts = vi.fn();
    function Item({ id }: { id: string }) {
      React.useEffect(() => mounts(id), [id]);
      return <div data-testid={id}>{id}</div>;
    }
    const list = (ids: string[]) => (
      <Columns columns={[1, 1]} from={760} dataTestId="list">
        {ids.map((id) => (
          <Item key={id} id={id} />
        ))}
      </Columns>
    );
    const { rerender } = render(list(['l1', 'l2', 'l3']));
    const box = screen.getByTestId('list');
    layOut(box, width);
    await waitFor(() => expect(box).toHaveStyle({ flexDirection: direction }));
    rerender(list(['l0', 'l1', 'l2', 'l3']));
    expect(mounts.mock.calls.map(([id]) => id)).toEqual(['l1', 'l2', 'l3', 'l0']);
  });
});
