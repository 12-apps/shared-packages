import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text.native';
import { Box } from '../../layout/Box/Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/**
 * The native half of the two held inks (FUT-9036): `ink="onPage"` holds a role
 * at 4.5:1 on both page grounds, and `Box`'s `bgStep="solid"` with
 * `ink="onSolid"` holds the pair on the role's fill. The default seeds read
 * 4.47:1 by day both ways; the web half is `Text.held-ink.test.tsx`.
 */
function drawn(mode: 'light' | 'dark', primary?: string): { label: string; badge: string; fill: string } {
  render(
    <UiProvider theme={createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } })}>
      <Text color="primary" ink="onPage" dataTestId={`label-${mode}`}>Abertas</Text>
      <Box bg="primary" bgStep="solid" dataTestId={`fill-${mode}`}>
        <Text color="primary" ink="onSolid" dataTestId={`badge-${mode}`}>12</Text>
      </Box>
    </UiProvider>,
  );
  const style = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
  return { label: style(`label-${mode}`).color, badge: style(`badge-${mode}`).color, fill: style(`fill-${mode}`).backgroundColor };
}

describe('Text (native): the held inks (FUT-9036)', () => {
  it.each(['light', 'dark'] as const)('draws onPage and the onSolid pair at 4.5:1 or more, %s', (mode) => {
    const theme = createUiTheme({ mode });
    const { label, badge, fill } = drawn(mode);
    expect(getContrastRatio(label, theme.palette.background.default)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(label, theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(badge, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('takes the other ink where the theme\'s contrastText falls short on the fill (white at 3.68:1 on a blue)', () => {
    const { badge, fill } = drawn('light', '#3B82F6');
    expect(createUiTheme({ palette: { primary: '#3B82F6' } }).palette.primary.contrastText).toBe('#fff');
    expect(getContrastRatio(badge, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps a role that already reads, and a surface bg, as they were', () => {
    const { label, badge, fill } = drawn('light', '#1e3a8a');
    expect([label, badge, fill]).toEqual(['rgb(30, 58, 138)', 'rgb(255, 255, 255)', 'rgb(30, 58, 138)']);
    render(
      <UiProvider theme={createUiTheme()}>
        <Box bg="paper" bgStep="solid" dataTestId="surface" />
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('surface')).backgroundColor).toBe('rgb(255, 255, 255)');
  });
});
