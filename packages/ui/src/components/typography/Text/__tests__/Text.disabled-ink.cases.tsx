import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import type { TextInk } from '../Text.base';
import type { ColorValue } from '../../../../tokens/vocabulary';

/** `ink="disabled"` (FUT-9324), on both renderers. */
export function disabledInkCases(
  draw: (mode: 'light' | 'dark', disabled: string, children: React.ReactNode) => React.ReactElement,
  Text: React.ComponentType<{ color?: ColorValue; ink?: TextInk; dataTestId: string; children: string }>,
): void {
  const inkOf = (name: string): string => getComputedStyle(screen.getByTestId(name)).color;

  it.each(['light', 'dark'] as const)("is the theme's disabled ink as typed, whatever the colour, %s", (mode) => {
    render(
      draw(mode, 'rgba(120, 130, 140, 0.4)', [
        <Text key="plain" ink="disabled" dataTestId="plain">Hourly</Text>,
        <Text key="role" color="warning" ink="disabled" dataTestId="role">Hourly</Text>,
        <Text key="muted" color="secondary" ink="disabled" dataTestId="muted">Hourly</Text>,
        <Text key="main" dataTestId="main">Hourly</Text>,
      ]),
    );
    for (const name of ['plain', 'role', 'muted']) expect(inkOf(name)).toBe('rgba(120, 130, 140, 0.4)');
    expect(inkOf('main')).not.toBe(inkOf('plain'));
  });
}
