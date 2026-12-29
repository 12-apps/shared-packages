import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text, textStyle } from './Text.native';
import { TEXT_NUMERIC_LINE_HEIGHT } from './Text.metrics';
import { createUiTheme } from '../../../tokens/theme';
import { expectHeldFrom } from '../../../tokens/__tests__/held-from';

/**
 * The native half of the display props (FUT-7042): the same px size as dp,
 * the line height multiplied out (React Native's is absolute), the heavy
 * weights as strings, and `truncate` as one line with a tail ellipsis.
 */
const theme = createUiTheme();
const base = { variant: 'body', color: 'neutral', weight: 'normal', italic: false, underline: false, strikethrough: false } as const;

describe('Text (native): display sizes', () => {
  it('draws a px size as dp at the display line height', () => {
    const style = textStyle(theme, { ...base, size: 88 });
    expect(style.fontSize).toBe(88);
    expect(style.lineHeight).toBeCloseTo(88 * TEXT_NUMERIC_LINE_HEIGHT);
  });

  it('multiplies a line height ratio out against the drawn size, the caption\'s included', () => {
    expect(textStyle(theme, { ...base, size: 42, lineHeight: 1.05 }).lineHeight).toBeCloseTo(44.1);
    expect(textStyle(theme, { ...base, variant: 'caption', size: 'md', lineHeight: 1.5 }).lineHeight).toBe(18);
  });

  it('draws extrabold and black as React Native\'s weight strings', () => {
    expect(textStyle(theme, { ...base, size: 'md', weight: 'extrabold' }).fontWeight).toBe('800');
    expect(textStyle(theme, { ...base, size: 'md', weight: 'black' }).fontWeight).toBe('900');
  });

  it('truncates to one line with a tail ellipsis', () => {
    render(<Text truncate size={26} dataTestId="sub">Quanto falta de cada prato</Text>);
    const sub = screen.getByTestId('sub');
    // react-native-web draws numberOfLines={1} with a tail ellipsis as one clamped line ending in an ellipsis.
    expect(sub.style.fontSize).toBe('26px');
    expect(getComputedStyle(sub).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(sub).textOverflow).toBe('ellipsis');
  });

  it('leaves the scale steps as they were', () => {
    expect(textStyle(theme, { ...base, size: 'xl' })).toMatchObject({ fontSize: 20, lineHeight: 26 });
  });
});

describe('Text (native): lines and the inverse ink (FUT-7083)', () => {
  it('clamps to n lines with a tail ellipsis, and truncate wins', () => {
    render(
      <>
        <Text lines={2} dataTestId="item">Pizza grande meia calabresa meia quatro queijos com borda recheada</Text>
        <Text truncate lines={3} dataTestId="both">a</Text>
        <Text lines={0} dataTestId="zero">b</Text>
      </>,
    );
    // react-native-web draws numberOfLines above 1 as a line clamp.
    expect(getComputedStyle(screen.getByTestId('item')).webkitLineClamp ?? screen.getByTestId('item').style.getPropertyValue('-webkit-line-clamp')).toBe('2');
    expect(getComputedStyle(screen.getByTestId('both')).whiteSpace).toBe('nowrap');
    expect(screen.getByTestId('zero').style.getPropertyValue('-webkit-line-clamp')).toBe('');
  });

  it('draws the inverse ink in the page surface', () => {
    const dark = createUiTheme({ mode: 'dark' });
    expect(textStyle(theme, { ...base, size: 'md', color: 'danger', ink: 'inverse' }).color).toBe(theme.palette.background.paper);
    expect(textStyle(dark, { ...base, size: 'md', ink: 'inverse' }).color).toBe(dark.palette.background.paper);
  });
});

describe('Text (native): a fixed step and the page ground (FUT-7083)', () => {
  it('draws warning.dark in both modes, and inverseDefault in background.default', () => {
    const dark = createUiTheme({ mode: 'dark' });
    expectHeldFrom(textStyle(theme, { ...base, size: 'md', color: 'warning', ink: 'dark' }).color, theme.palette.warning.dark, [theme.palette.background.paper]);
    expectHeldFrom(textStyle(dark, { ...base, size: 'md', color: 'warning', ink: 'dark' }).color, dark.palette.warning.dark, [dark.palette.background.paper]);
    expect(textStyle(dark, { ...base, size: 'md', color: 'info', ink: 'light' }).color).toBe(dark.palette.info.light);
    expect(textStyle(dark, { ...base, size: 'md', ink: 'inverseDefault' }).color).toBe(dark.palette.background.default);
  });
});


describe('Text (native): balance', () => {
  it('is a no-op: the same style as without it, and no prop reaches React Native', () => {
    render(
      <>
        <Text dataTestId="plain">Desconectar a impressora 1?</Text>
        <Text balance dataTestId="balanced">Desconectar a impressora 1?</Text>
      </>,
    );
    const plain = screen.getByTestId('plain');
    const balanced = screen.getByTestId('balanced');
    expect(balanced.getAttribute('style')).toBe(plain.getAttribute('style'));
    expect(balanced.getAttribute('class')).toBe(plain.getAttribute('class'));
    expect(balanced).not.toHaveAttribute('balance');
  });
});
