import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text, textStyle } from './Text.native';
import { TEXT_NUMERIC_LINE_HEIGHT } from './Text.metrics';
import { createUiTheme } from '../../../tokens/theme';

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
