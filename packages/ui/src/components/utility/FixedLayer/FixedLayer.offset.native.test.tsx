import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { describe, expect, it } from 'vitest';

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
  it('stands the offset and the safe area off its edge, with neither inside the box', () => {
    const style = draw({ offset: 2, margin: 2 });
    expect(style.top).toBe('63px');
    expect(style.marginTop).toBe('0px');
    expect(style.paddingTop).toBe('0px');
    expect(style.marginLeft).toBe('26px');
  });

  it('holds the bottom edge the same way, and reads no CSS variable', () => {
    const style = draw({ edge: 'bottom', offset: 1, offsetVar: '--checkout-notice-top' });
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

  it('draws a plain number and px(N) as the same number', () => {
    const plain = draw({ maxWidth: 300, radius: 8 });
    expect([plain.maxWidth, plain.borderTopLeftRadius]).toEqual(['300px', '8px']);
    cleanup();
    const exact = draw({ maxWidth: 'px(300)', radius: 'px(8)' });
    expect([exact.maxWidth, exact.borderTopLeftRadius]).toEqual(['300px', '8px']);
  });
});
