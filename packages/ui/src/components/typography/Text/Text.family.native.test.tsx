import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text, textStyle } from './Text.native';
import { createUiTheme } from '../../../tokens/theme';

const VARIANTS = ['body', 'heading', 'caption', 'overline', 'figure', 'code'] as const;
const theme = createUiTheme();
const base = { color: 'neutral', size: 'md', weight: 'normal', italic: false, underline: false, strikethrough: false } as const;

/** The native half of `family="mono"` (FUT-7069); the web half is `Text.family.test.tsx`. */
describe('Text (native): family', () => {
  it.each(VARIANTS)('replaces only the font family of `%s`', (variant) => {
    const plain = textStyle(theme, { ...base, variant });
    expect(textStyle(theme, { ...base, variant, family: 'mono' })).toEqual({ ...plain, fontFamily: 'monospace' });
  });

  it('draws the monospace font the host\'s theme names', () => {
    const host = createUiTheme({ typography: { monospaceFontFamily: 'JetBrains Mono' } });
    expect(textStyle(host, { ...base, variant: 'body', family: 'mono' }).fontFamily).toBe('JetBrains Mono');
  });

  it('writes the `code` variant in it without being asked', () => {
    const host = createUiTheme({ typography: { monospaceFontFamily: 'JetBrains Mono' } });
    expect(textStyle(host, { ...base, variant: 'code' }).fontFamily).toBe('JetBrains Mono');
  });

  it('keeps the figure and the tracking it is combined with', () => {
    const style = textStyle(theme, { ...base, variant: 'figure', family: 'mono', tracking: 0.12, tabularNums: true });
    expect(style).toMatchObject({ fontFamily: 'monospace', fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] });
    expect(style.lineHeight).toBeCloseTo(30.8);
    expect(style.letterSpacing).toBeCloseTo(3.36);
  });

  it('reaches the text it draws, changes with the prop, and is never forwarded', () => {
    const { rerender } = render(<Text dataTestId="code">7K4P9Q</Text>);
    const code = screen.getByTestId('code');
    // The drawn style is read: jsdom computes no family for react-native-web's inline one.
    expect(code.style.fontFamily).toBe('');
    rerender(<Text family="mono" dataTestId="code">7K4P9Q</Text>);
    expect(code.style.fontFamily).toContain('monospace');
    expect(code).not.toHaveAttribute('family');
  });
});
