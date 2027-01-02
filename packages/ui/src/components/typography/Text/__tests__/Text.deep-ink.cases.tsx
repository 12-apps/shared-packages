import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import type { TextInk } from '../Text.base';
import { getContrastRatio, mix } from '../../../../tokens/color';
import type { ColorValue } from '../../../../tokens/vocabulary';

/** What the two `deep` tests read of a theme. */
export interface DeepTheme {
  palette: {
    warning: { main: string };
    text: { primary: string };
    background: { default: string; paper: string };
  };
}

export type DrawText = (name: string, color: ColorValue, ink: TextInk) => React.ReactNode;

/** `ink="deep"` (FUT-9324), on both renderers. */
export function deepInkCases(
  themeFor: (mode: 'light' | 'dark', warning: string) => DeepTheme,
  draw: (theme: DeepTheme, text: DrawText) => React.ReactElement,
  Text: React.ComponentType<{ color: ColorValue; ink: TextInk; dataTestId: string; children: string }>,
): void {
  const inks = (mode: 'light' | 'dark', warning: string): { theme: DeepTheme; ink: (name: string) => string } => {
    const theme = themeFor(mode, warning);
    render(draw(theme, (name, color, ink) => <Text key={name} color={color} ink={ink} dataTestId={name}>7 min</Text>));
    return { theme, ink: (name) => getComputedStyle(screen.getByTestId(name)).color };
  };

  it('is main with 22% black mixed in where that reads', () => {
    const { ink } = inks('light', '#8a6308');
    expect(ink('deep')).toBe(mix('#8a6308', '#000', 0.22));
    expect(ink('deep')).toBe('rgb(108, 77, 6)');
  });

  it.each(['light', 'dark'] as const)('is held at 4.5:1 on the page and the paper where it does not, %s', (mode) => {
    const { theme, ink } = inks(mode, '#d99a0b');
    for (const ground of [theme.palette.background.default, theme.palette.background.paper]) {
      expect(getContrastRatio(ink('deep'), ground)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leaves the text inks as main: they have no steps', () => {
    const { ink } = inks('light', '#8a6308');
    expect(ink('muted-deep')).toBe(ink('muted-main'));
  });
}

/** The three texts each case reads. */
export const deepTexts = (text: DrawText): React.ReactNode => [
  text('deep', 'warning', 'deep'),
  text('muted-deep', 'secondary', 'deep'),
  text('muted-main', 'secondary', 'main'),
];
