import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Heading } from '../../components/typography/Heading/Heading';
import { createUiTheme, type UiTheme } from '../../tokens/theme';
import { UiProvider } from '../UiProvider';

/**
 * A `UiTheme` with its own heading scale: h1 at 40px, h3 at 18px with no
 * tracking. The native `Heading` reads these numbers off the theme; the web
 * one reads MUI's `typography.headingScale`, which `muiThemeOptionsFrom` used
 * to leave out, so the web drew the package default (32px, 24px) instead.
 */
function themedHeadings(): UiTheme {
  const ui = createUiTheme();
  const { heading } = ui.typography;
  return {
    ...ui,
    typography: {
      ...ui.typography,
      heading: {
        ...heading,
        h1: { ...heading.h1, fontSize: 40 },
        h3: { ...heading.h3, fontSize: 18, lineHeight: 1.5, letterSpacing: undefined },
      },
    },
  };
}

describe('UiProvider (web) — the theme\'s heading scale', () => {
  it('draws a themed heading at the theme\'s size, as native does', () => {
    render(
      <UiProvider theme={themedHeadings()}>
        <Heading level="h1" dataTestId="h1">Balança</Heading>
        <Heading level="h3" dataTestId="h3">Prato</Heading>
        <Heading level="h2" dataTestId="h2">Untouched</Heading>
      </UiProvider>,
    );
    // 40px and 18px at the 16px root the scale is written against.
    expect(screen.getByTestId('h1')).toHaveStyle({ fontSize: '2.5rem' });
    expect(screen.getByTestId('h3')).toHaveStyle({ fontSize: '1.125rem', lineHeight: '1.5' });
    expect(globalThis.getComputedStyle(screen.getByTestId('h3')).letterSpacing).toBe('normal');
    // A step the theme did not change keeps the package default.
    expect(screen.getByTestId('h2')).toHaveStyle({ fontSize: '1.75rem' });
  });
});
