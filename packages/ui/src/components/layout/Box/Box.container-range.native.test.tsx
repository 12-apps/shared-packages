import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { applyBelow, belowApplies, NO_CONTAINER, withContainer } from './box-below';
import { Stack } from '../Stack/Stack.native';

/** `below` going up, between two widths, in `px(N)`, and its `show` side, by the measured container (FUT-8509). */

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** jsdom lays nothing out, so the width react-native-web reads is supplied. */
function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 400 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
afterAll(() => vi.unstubAllGlobals());

const at = (width: number | null) => withContainer(NO_CONTAINER, 'body', width);

describe('belowApplies with from', () => {
  it('takes `from` in and leaves `width` out', () => {
    const range = { container: 'body', from: 'px(960)', width: 'px(1200)' } as const;
    expect([959.9, 960, 1199.9, 1200].map((width) => belowApplies(range, at(width)))).toEqual([false, true, true, false]);
    expect([559, 560, 9000].map((width) => belowApplies({ from: 560 }, at(width)))).toEqual([false, true, true]);
    expect([359, 360].map((width) => belowApplies({ width: 'px(360)' }, at(width)))).toEqual([true, false]);
  });

  it('holds nothing before the container is measured', () => {
    expect(belowApplies({ from: 0, columns: 2 }, at(null))).toBe(false);
  });
});

describe('show', () => {
  const show = { below: { container: 'body', width: 'px(360)', show: true } } as const;

  it('hides the box until an entry holds, measured or not', () => {
    expect([null, 360, 359].map((width) => applyBelow(show, at(width)).hidden)).toEqual([true, true, false]);
  });

  it('is drawn where any entry holds, and a hidden one that holds still hides it', () => {
    const either = { below: [{ width: 200, show: true }, { from: 900, show: true }] } as const;
    expect([199, 500, 900].map((width) => applyBelow(either, at(width)).hidden)).toEqual([false, true, false]);
    const both = { below: [{ width: 900, show: true }, { width: 200, hidden: true }] } as const;
    expect([199, 500, 900].map((width) => applyBelow(both, at(width)).hidden)).toEqual([true, false, true]);
  });

  it('draws the box where there is no such container, as the web does', () => {
    expect(applyBelow(show, NO_CONTAINER).hidden).toBe(false);
    expect(applyBelow(show, withContainer(NO_CONTAINER, 'other', 900)).hidden).toBe(false);
    expect(applyBelow({ below: { width: 10, show: true } }, NO_CONTAINER).hidden).toBe(false);
  });

  it('unset, hides nothing', () => {
    expect(applyBelow({ below: { container: 'body', width: 360, wrap: true } }, at(900)).hidden).toBe(false);
  });
});

describe('minTapSize (native)', () => {
  it('changes nothing: a device cannot restyle a child control', () => {
    const own = { gap: 1, below: { width: 600, minTapSize: 'px(40)' } } as const;
    expect(applyBelow(own, at(300))).toEqual({ props: own, hidden: false });
  });
});

describe('a twin on each side of one line (native)', () => {
  it('draws one of the two at every width, on Stack too', async () => {
    render(
      <Box container="body" dataTestId="body">
        <Stack below={{ container: 'body', from: 'px(360)', hidden: true }} dataTestId="narrow" />
        <Stack below={{ container: 'body', from: 'px(360)', show: true }} dataTestId="wide" />
      </Box>,
    );
    const drawn = () => ['narrow', 'wide'].filter((id) => getComputedStyle(screen.getByTestId(id)).display !== 'none');
    expect(drawn()).toEqual(['narrow']);
    layOut(screen.getByTestId('body'), 360);
    await waitFor(() => expect(drawn()).toEqual(['wide']));
    layOut(screen.getByTestId('body'), 359);
    await waitFor(() => expect(drawn()).toEqual(['narrow']));
  });
});
