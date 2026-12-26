import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Button } from './Button.native';
import type { ButtonBelow } from './Button.types.native';
import { DEFAULT_FIELD_HEIGHT, fieldHeightPx } from '../../../tokens/field-height.core';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/**
 * The native half of `below` (FUT-9156), through react-native-web: the button
 * reads the measured width of the container around it; under the width it is
 * dense and its label takes the smaller size. `iconSize` is a no-op here.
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

const SM_HEIGHT = `${fieldHeightPx(DEFAULT_FIELD_HEIGHT, 'sm')}px`;
const pay = (below: ButtonBelow | undefined) => (
  <Button size="sm" below={below} icon={<i data-testid="glyph" style={{ fontSize: 20 }} />} dataTestId="pay">
    Fechar
  </Button>
);
const card = (below: ButtonBelow | undefined) => (
  <UiProvider>
    <Box container="mesa-card" dataTestId="card">
      {pay(below)}
    </Box>
  </UiProvider>
);
const button = () => screen.getByTestId('pay');
const labelOf = () => screen.getByText('Fechar');
const PLAIN = { paddingLeft: '12px', paddingRight: '12px', minHeight: SM_HEIGHT };
const DENSE = { paddingLeft: '8px', paddingRight: '8px', minHeight: SM_HEIGHT };

describe('Button (native): below', () => {
  it('dense under the measured width only', async () => {
    render(card({ width: 148, container: 'mesa-card', dense: true }));
    expect(button()).toHaveStyle(PLAIN);
    layOut(screen.getByTestId('card'), 140);
    await waitFor(() => expect(button()).toHaveStyle(DENSE));
    layOut(screen.getByTestId('card'), 148);
    await waitFor(() => expect(button()).toHaveStyle(PLAIN));
  });

  it('labelSize under the measured width', async () => {
    render(card({ width: 148, labelSize: 12 }));
    expect(labelOf()).toHaveStyle({ fontSize: '14px' });
    layOut(screen.getByTestId('card'), 140);
    await waitFor(() => expect(labelOf().style.fontSize).toBe('12px'));
    expect(Number.parseFloat(labelOf().style.lineHeight)).toBeCloseTo(21);
    // The label alone: the padding and the height are the size's.
    expect(button()).toHaveStyle(PLAIN);
  });

  it('a container of another name does not narrow the button', async () => {
    render(
      <UiProvider>
        <Box container="mesa-card" dataTestId="card">
          {pay({ width: 148, container: 'board', dense: true, labelSize: 12 })}
          <Text size={16} below={{ width: 148, container: 'mesa-card', size: 12 }} dataTestId="witness">
            Mesa 4
          </Text>
        </Box>
      </UiProvider>,
    );
    layOut(screen.getByTestId('card'), 100);
    // The width has landed (the witness names `mesa-card` and shrank); the button names another container.
    await waitFor(() => expect(screen.getByTestId('witness').style.fontSize).toBe('12px'));
    expect(button()).toHaveStyle(PLAIN);
    expect(labelOf().style.fontSize).toBe('14px');
  });

  it('iconSize changes nothing', async () => {
    render(card({ width: 148, container: 'mesa-card', iconSize: 'xs', dense: true }));
    const before = screen.getByTestId('glyph').getAttribute('style');
    layOut(screen.getByTestId('card'), 140);
    await waitFor(() => expect(button()).toHaveStyle(DENSE));
    expect(screen.getByTestId('glyph').getAttribute('style')).toBe(before);
  });

  it('no container, no change', () => {
    render(<UiProvider>{pay({ width: 148, dense: true, labelSize: 12, iconSize: 'xs' })}</UiProvider>);
    expect(button()).toHaveStyle(PLAIN);
    expect(labelOf()).toHaveStyle({ fontSize: '14px' });
    expect(button()).not.toHaveAttribute('below');
  });
});
