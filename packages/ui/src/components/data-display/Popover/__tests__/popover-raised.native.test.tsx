import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { Popover } from '../Popover.native';

/** jsdom's own writing of `colour`, so both sides compare alike. */
const asRead = (colour: string): string => {
  const probe = document.createElement('div');
  probe.style.color = colour;
  return probe.style.color;
};

/** `variant="raised"` on the native paper (FUT-9324). */
describe.each(['light', 'dark'] as const)('Popover raised (native), %s', (mode) => {
  const theme = createUiTheme({ mode });
  const paper = (variant: 'raised' | 'default'): CSSStyleDeclaration => {
    render(
      <UiProvider theme={theme}>
        <Popover open variant={variant} dataTestId="pop">content</Popover>
      </UiProvider>,
    );
    return getComputedStyle(screen.getByTestId('pop-paper'));
  };

  it('draws the whole divider, a round corner and a long shadow', () => {
    const style = paper('raised');
    expect(style.borderTopColor).toBe(asRead(theme.palette.divider));
    expect([style.borderTopLeftRadius, style.borderTopWidth]).toEqual(['12px', '1px']);
    expect(style.backgroundColor).toBe(asRead(theme.palette.background.paper));
    expect(style.boxShadow).toContain('10px 28px');
  });

  it('leaves the default look its faint edge', () => {
    expect(paper('default').borderTopColor).not.toBe(asRead(theme.palette.divider));
  });
});
