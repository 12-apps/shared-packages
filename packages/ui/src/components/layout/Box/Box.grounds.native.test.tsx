import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { createUiTheme } from '../../../tokens/theme';

/** A colour as react-native-web writes it into the page, so `#fff` and `rgb(255, 255, 255)` compare equal. */
function asComputed(color: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = String(ReactNative.StyleSheet.flatten({ backgroundColor: color }).backgroundColor);
  return getComputedStyle(probe).backgroundColor;
}

/** The white ground, `borderAlpha` and the secondary ink as a tint and a border (FUT-9133), in both schemes. */
describe.each(['light', 'dark'] as const)('Box white ground, borderAlpha and text-secondary (native, %s)', (mode) => {
  const theme = createUiTheme({ mode });
  /** The colours one box computes; it is unmounted before the next is drawn. */
  const styleOf = (props: BoxProps): Pick<CSSStyleDeclaration, 'backgroundColor' | 'borderTopColor' | 'outlineColor'> => {
    const { unmount } = render(
      <UiProvider theme={theme}>
        <Box {...props} testID="box" />
      </UiProvider>,
    );
    const { backgroundColor, borderTopColor, outlineColor } = getComputedStyle(screen.getByTestId('box'));
    unmount();
    return { backgroundColor, borderTopColor, outlineColor };
  };
  const border = (props: BoxProps): string => styleOf({ bordered: true, ...props }).borderTopColor;

  it('paints bg="white" white whatever the scheme', () => {
    const painted = styleOf({ bg: 'white' }).backgroundColor;
    expect(painted).toBe(asComputed(ABSOLUTE_INK.white));
    expect(painted).toBe('rgb(255, 255, 255)');
  });

  it('paints bg="always-light" the same white', () => {
    expect(styleOf({ bg: 'always-light' }).backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('washes a text-secondary tint in the secondary ink, not the secondary palette slot', () => {
    const painted = styleOf({ tint: { color: 'text-secondary', alpha: 0.08 } }).backgroundColor;
    expect(painted).toBe(asComputed(alpha(theme.palette.text.secondary, 0.08)));
    expect(painted).not.toBe(asComputed(alpha(theme.palette.secondary.main, 0.08)));
  });

  it('draws a text-secondary border in the secondary ink as the theme writes it', () => {
    expect(border({ borderColor: 'text-secondary' })).toBe(asComputed(theme.palette.text.secondary));
  });

  it.each(['info', 'warning'] as const)('draws a %s border at the alpha asked', (role) => {
    expect(border({ borderColor: role, borderAlpha: 0.25 })).toBe(asComputed(alpha(theme.palette[role].main, 0.25)));
  });

  it('draws info at 0.3, the danger PIN card (FUT-7538)', () => {
    expect(border({ borderColor: 'info', borderAlpha: 0.3 })).toBe(asComputed(alpha(theme.palette.info.main, 0.3)));
  });

  it('applies borderAlpha to the two inks', () => {
    expect(border({ borderColor: 'text-secondary', borderAlpha: 0.25 })).toBe(asComputed(alpha(theme.palette.text.secondary, 0.25)));
    expect(border({ borderColor: 'text', borderAlpha: 0.25 })).toBe(asComputed(alpha(theme.palette.text.primary, 0.25)));
  });

  it('applies borderAlpha to the step borderStep names', () => {
    expect(border({ borderColor: 'info', borderStep: 'light', borderAlpha: 0.3 })).toBe(asComputed(alpha(theme.palette.info.light, 0.3)));
  });

  it.each(['divider', 'field', 'transparent'] as const)('leaves a %s border as it is under borderAlpha', (color) => {
    expect(border({ borderColor: color, borderAlpha: 0.25 })).toBe(border({ borderColor: color }));
  });

  it('draws nothing without bordered, and puts no attribute on the element', () => {
    render(
      <UiProvider theme={theme}>
        <Box borderColor="info" borderAlpha={0.25} testID="plain" />
        <Box testID="bare" />
      </UiProvider>,
    );
    const plain = screen.getByTestId('plain');
    expect(getComputedStyle(plain).borderTopWidth).toBe(getComputedStyle(screen.getByTestId('bare')).borderTopWidth);
    expect(getComputedStyle(plain).borderTopColor).toBe(getComputedStyle(screen.getByTestId('bare')).borderTopColor);
    expect(plain.getAttributeNames().map((name) => name.toLowerCase())).not.toContain('borderalpha');
  });

  it('keeps a ring at full strength', () => {
    const style = styleOf({ bordered: true, borderColor: 'info', borderAlpha: 0.25, outline: { width: 2, color: 'text-secondary' } });
    expect(style.outlineColor).toBe(asComputed(theme.palette.text.secondary));
  });

  it('ignores an alpha that is no number, and leaves a border with none as the colour itself', () => {
    expect(border({ borderColor: 'info', borderAlpha: Number.NaN })).toBe(asComputed(theme.palette.info.main));
    expect(border({ borderColor: 'info' })).toBe(asComputed(theme.palette.info.main));
  });
});

/** `bg="divider"`: the divider colour as a ground (FUT-9455). */
describe.each(['light', 'dark'] as const)('Box divider ground (native, %s)', (mode) => {
  const theme = createUiTheme({ mode });

  it('paints the theme divider colour', () => {
    render(
      <UiProvider theme={theme}>
        <Box bg="divider" testID="lines" />
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('lines')).backgroundColor).toBe(asComputed(theme.palette.divider));
  });
});
