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
  <Text size={14} below={below} dataTestId="label">
    Fechar conta
  </Text>
);
const card = (below: TextBelow | undefined) => (
  <UiProvider>
    <Box container="mesa-card" dataTestId="card">
      {label(below)}
    </Box>
  </UiProvider>
);
const text = () => screen.getByTestId('label');
const OWN = { fontSize: '14px' };
/** The 12px size, at its own line height: 12 × 1.2. */
const drawsSmaller = () => {
  expect(text().style.fontSize).toBe('12px');
  expect(Number.parseFloat(text().style.lineHeight)).toBeCloseTo(14.4);
};

describe('Text (native): below', () => {
  it.each([['the container it names', 'mesa-card'], ['the nearest container', undefined]])(
    'draws the smaller size when the container measures under the width (%s)',
    async (_, container) => {
      render(card({ width: 148, container, size: 12 }));
      expect(text()).toHaveStyle(OWN);
      layOut(screen.getByTestId('card'), 140);
      await waitFor(drawsSmaller);
    },
  );

  it('keeps the size at the width exactly', async () => {
    render(card({ width: 148, container: 'mesa-card', size: 12 }));
    layOut(screen.getByTestId('card'), 147);
    await waitFor(drawsSmaller);
    layOut(screen.getByTestId('card'), 148);
    await waitFor(() => expect(text()).toHaveStyle(OWN));
  });

  it('keeps the size under a container of another name', async () => {
    render(card({ width: 148, container: 'board', size: 12 }));
    layOut(screen.getByTestId('card'), 100);
    await waitFor(() => expect(screen.getByTestId('card')).toBeInTheDocument());
    expect(text()).toHaveStyle(OWN);
  });

  it('no container, no change', () => {
    render(<UiProvider>{label({ width: 148, size: 12 })}</UiProvider>);
    expect(text()).toHaveStyle(OWN);
    expect(text()).not.toHaveAttribute('below');
  });
});
