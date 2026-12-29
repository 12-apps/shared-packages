import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createUiTheme } from '../../../tokens/theme';
import { FixedLayer } from './index.native';

const theme = createUiTheme();
const insets = { top: 47, right: 12, bottom: 34, left: 10 };

const draw = (props: Partial<React.ComponentProps<typeof FixedLayer>>): CSSStyleDeclaration => {
  render(
    <SafeAreaInsetsContext.Provider value={insets}>
      <FixedLayer edge="top" width="screen" dataTestId="notice" {...props}>
        <Text>Refused</Text>
      </FixedLayer>
    </SafeAreaInsetsContext.Provider>,
  );
  return window.getComputedStyle(screen.getByTestId('notice'));
};

describe('FixedLayer offset, maxWidth and radius (native)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stands the offset and the safe area off its edge, with neither inside the box', () => {
    const style = draw({ offset: 2, margin: 2 });
    expect(style.top).toBe('63px');
    expect(style.marginTop).toBe('0px');
    expect(style.paddingTop).toBe('0px');
    expect(style.marginLeft).toBe('26px');
  });

  it('holds the bottom edge the same way, and reads no CSS variable', () => {
    const style = draw({ edge: 'bottom', offset: 1, offsetVar: '--page-notice-top' });
    expect(style.bottom).toBe('42px');
    expect(style.paddingBottom).toBe('0px');
  });

  it('centres a box no wider than maxWidth, and lets the touches at its sides through', () => {
    const style = draw({ offset: 2, margin: 2, maxWidth: 'px(440)', radius: 'px(12)', surface: 'paper', layer: 'snackbar' });
    expect(style.maxWidth).toBe('440px');
    expect(style.borderTopLeftRadius).toBe('12px');
    const row = screen.getByTestId('notice').parentElement;
    if (!row) throw new Error('no row');
    const held = window.getComputedStyle(row);
    expect(held.borderTopLeftRadius).not.toBe('12px');
    expect(held.position).toBe('absolute');
    expect(held.justifyContent).toBe('center');
    expect(held.top).toBe('63px');
    expect(held.pointerEvents).toBe('none');
    expect(Number(held.zIndex)).toBe(theme.zIndex.snackbar);
  });

  it.each([['top', 47], ['bottom', 34]] as const)('paints the safe-area strip of the %s edge inside its box, with a maxWidth or without', (edge, held) => {
    const padding = edge === 'top' ? 'paddingTop' : 'paddingBottom';
    const paint = draw({ edge, surface: 'paper' });
    const colour = paint.backgroundColor;
    expect(paint[padding]).toBe(`${held}px`);
    cleanup();
    const box = draw({ edge, surface: 'paper', maxWidth: 440 });
    expect([box[padding], box.backgroundColor]).toEqual([`${held}px`, colour]);
    const row = screen.getByTestId('notice').parentElement;
    if (!row) throw new Error('no row');
    const around = window.getComputedStyle(row);
    // The strip once, and the sides' insets still outside the box.
    expect([around[padding], around.paddingLeft, around.paddingRight, box.paddingLeft]).toEqual(['0px', '10px', '12px', '0px']);
  });

  it('draws a plain number and px(N) as the same number', () => {
    const plain = draw({ maxWidth: 300, radius: 8 });
    expect([plain.maxWidth, plain.borderTopLeftRadius]).toEqual(['300px', '8px']);
    cleanup();
    const exact = draw({ maxWidth: 'px(300)', radius: 'px(8)' });
    expect([exact.maxWidth, exact.borderTopLeftRadius]).toEqual(['300px', '8px']);
  });

  it('reports what it covers from its edge: its height, the offset and the safe area', async () => {
    // react-native-web reads `onLayout` from one ResizeObserver, which jsdom has not.
    const told: ResizeObserverCallback[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(tell: ResizeObserverCallback) {
          told.push(tell);
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    const onHeightChange = vi.fn();
    draw({ offset: 2, onHeightChange });
    const target = screen.getByTestId('notice');
    Object.defineProperty(target, 'offsetHeight', { configurable: true, value: 50 });
    act(() => told[0]?.([{ target } as unknown as ResizeObserverEntry], {} as ResizeObserver));
    await waitFor(() => expect(onHeightChange).toHaveBeenLastCalledWith(113));
  });
});
