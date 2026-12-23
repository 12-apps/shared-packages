/**
 * What the native `HoverCard` hands to the parts it is made of, where the drawing alone does not show it.
 * `ScrollView` is recorded because react-native-web has no keyboard for `keyboardShouldPersistTaps` to act on,
 * and the entrance is held at its first frame, which is the one that tells the six apart.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HoverCard, type HoverCardProps } from './index.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';

const scrollView = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());
const entrance = vi.hoisted(() => vi.fn<(enabled: boolean, options: { durationMs: number }) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { forwardRef, createElement } = await import('react');
  const ScrollView = forwardRef<unknown, Record<string, unknown>>(function ScrollView(props, ref) {
    scrollView(props);
    return createElement(actual.ScrollView as React.ElementType, { ...props, ref });
  });
  return { ...actual, ScrollView };
});
vi.mock('../../../platform/entrance.native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../platform/entrance.native')>();
  const { Animated } = await import('react-native');
  return {
    ...actual,
    useEntrance: (enabled: boolean, options: { durationMs: number }) => {
      entrance(enabled, options);
      return new Animated.Value(0);
    },
  };
});

let layout: LaidOut;
beforeEach(() => {
  scrollView.mockClear();
  entrance.mockClear();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

function open(props: Partial<HoverCardProps> = {}): void {
  render(<HoverCard loadingText="Carregando" trigger={<Text>Mesa 4</Text>} {...props}>Dois pedidos</HoverCard>);
  fireEvent.click(screen.getByTestId('hover-card-trigger'));
}

describe('HoverCard (native), what it hands to its parts', () => {
  it('gives the first tap to its content while the keyboard is up, and scrolls what is taller than the window', () => {
    open();
    // 568 less 16 at each end, less the card's own border.
    const style = expect.objectContaining({ maxHeight: 534 }) as unknown;
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ keyboardShouldPersistTaps: 'handled', style }));
  });

  it.each([['default', 16], ['glass', 16], ['detailed', 24], ['minimal', 12]] as const)(
    'pads the %s variant by %i',
    (variant, padding) => {
      open({ variant });
      expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ contentContainerStyle: { padding } }));
    },
  );

  it.each([
    [undefined, 200, 'translateX(0px) translateY(8px)'],
    ['fade', 200, 'translateX(0px) translateY(8px)'],
    ['scale', 200, 'scale(0.8)'],
    ['slide-up', 300, 'translateX(0px) translateY(8px)'],
    ['slide-down', 300, 'translateX(0px) translateY(-8px)'],
    ['slide-left', 300, 'translateX(8px) translateY(0px)'],
    ['slide-right', 300, 'translateX(-8px) translateY(0px)'],
  ] as const)('comes in by %s over %i ms from %s', (animation, durationMs, transform) => {
    open({ animation });
    expect(entrance).toHaveBeenLastCalledWith(true, expect.objectContaining({ durationMs }));
    expect(screen.getByTestId('hover-card-content').parentElement!.style).toMatchObject({ opacity: '0', transform });
  });
});
