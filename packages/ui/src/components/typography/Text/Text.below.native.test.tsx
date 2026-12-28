import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Text } from './Text.native';
import type { TextBelow } from './Text.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';

/**
 * The native half of `below` (FUT-9156), through react-native-web: the text
 * reads the measured width of the container around it and draws the smaller
 * size while that width is under the one it names.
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

/** jsdom lays nothing out: the container's width is supplied, as the `Box` tests supply it. */
function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 120 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const original = globalThis.ResizeObserver;
beforeAll(() => {
  globalThis.ResizeObserver = LayoutObserver as unknown as typeof ResizeObserver;
});
afterAll(() => {
  globalThis.ResizeObserver = original;
});

const label = (below: TextBelow | undefined) => (
  <Text size={16} below={below} dataTestId="label">
    Fechar conta
  </Text>
);
/** A second text that does shrink under `mesa-card`: it tells when the measured width has reached the texts. */
const witness = (
  <Text size={16} below={{ width: 148, container: 'mesa-card', size: 12 }} dataTestId="witness">
    Mesa 4
  </Text>
);
const card = (below: TextBelow | undefined) => (
  <UiProvider>
    <Box container="mesa-card" dataTestId="card">
      {label(below)}
      {witness}
    </Box>
  </UiProvider>
);
const text = () => screen.getByTestId('label');
/**
 * The inline size, never `toHaveStyle`: this jsdom answers a computed 14px
 * whatever the inline style says, so the own size here is 16 and it is read
 * from the style the renderer wrote.
 */
const drawsOwn = () => expect(text().style.fontSize).toBe('16px');
/** The 12px size, at its own line height: 12 × 1.2. */
const drawsSmaller = () => {
  expect(text().style.fontSize).toBe('12px');
  expect(Number.parseFloat(text().style.lineHeight)).toBeCloseTo(14.4);
};
const witnessShrank = () => expect(screen.getByTestId('witness').style.fontSize).toBe('12px');

describe('Text (native): below', () => {
  it.each([['the container it names', 'mesa-card'], ['the nearest container', undefined]])(
    'draws the smaller size when the container measures under the width (%s)',
    async (_, container) => {
      render(card({ width: 148, container, size: 12 }));
      drawsOwn();
      layOut(screen.getByTestId('card'), 140);
      await waitFor(drawsSmaller);
    },
  );

  it('keeps the size at the width exactly', async () => {
    render(card({ width: 148, container: 'mesa-card', size: 12 }));
    layOut(screen.getByTestId('card'), 147);
    await waitFor(drawsSmaller);
    layOut(screen.getByTestId('card'), 148);
    await waitFor(drawsOwn);
  });

  it('keeps the size under a container of another name', async () => {
    render(card({ width: 148, container: 'board', size: 12 }));
    layOut(screen.getByTestId('card'), 100);
    // The width has landed (the witness names `mesa-card` and shrank); this text names another container.
    await waitFor(witnessShrank);
    drawsOwn();
  });

  it('no container, no change', () => {
    render(<UiProvider>{label({ width: 148, size: 12 })}</UiProvider>);
    drawsOwn();
    expect(text()).not.toHaveAttribute('below');
  });
});
