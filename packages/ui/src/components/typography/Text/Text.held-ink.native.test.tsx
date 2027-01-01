import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text.native';
import { Box } from '../../layout/Box/Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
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

  it('takes the dark ink where white falls short on the fill (3.68:1 on a blue)', () => {
    const { badge, fill } = drawn('light', '#3B82F6');
    expect(createUiTheme({ palette: { primary: '#3B82F6' } }).palette.primary.contrastText).toBe('rgba(0, 0, 0, 0.87)');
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

  // onWash (FUT-9056): a pressable row's label, read on every ground it is drawn on: the page, the paper and a
  // host popover's raised paper (lifted 11.8% toward white by night), each bare and under the hover, the selected and the
  // pressed-button washes. The seeds by day and by night, a blue, and a yellow no fixed shade of itself holds.
  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#3B82F6'],
    ['light', '#FACC15'],
    ['dark', '#FACC15'],
  ] as const)('draws onWash at 4.5:1 or more on every ground a pressable row lays, %s %s', (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(
      <UiProvider theme={theme}>
        <Text color="primary" ink="onWash" dataTestId="wash">Limpar</Text>
      </UiProvider>,
    );
    const ink = getComputedStyle(screen.getByTestId('wash')).color;
    const { page, paper } = { page: theme.palette.background.default, paper: theme.palette.background.paper };
    const raised = mode === 'dark' ? blend(paper, '#fff', 0.118) : paper;
    const washes = [theme.palette.action.hover, theme.palette.action.selected, alpha(theme.palette.text.primary, 0.1)];
    for (const ground of [page, paper, raised]) {
      expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
      for (const wash of washes) {
        const under = blend(ground, wash, decomposeColor(wash).values[3] ?? 1);
        expect(getContrastRatio(ink, under)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  // darkAsTyped (FUT-9321): a grey that reads 3.45:1 on white, so `dark` is moved by day and `darkAsTyped` never;
  // a text ink has no step and stays held.
  it.each(['light', 'dark'] as const)('draws darkAsTyped as the theme types it, and leaves dark held, %s', (mode) => {
    const typed = createUiTheme({ mode });
    const palette = { ...typed.palette, warning: { ...typed.palette.warning, dark: '#8a8a8a' } };
    render(
      <UiProvider theme={{ ...typed, palette }}>
        <Text color="warning" ink="darkAsTyped" dataTestId="typed">Datas</Text>
        <Text color="warning" ink="dark" dataTestId="held">Datas</Text>
        <Text color="secondary" ink="darkAsTyped" dataTestId="muted">Datas</Text>
        <Text color="secondary" dataTestId="muted-main">Datas</Text>
      </UiProvider>,
    );
    const ink = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
    expect(ink('typed')).toBe('rgb(138, 138, 138)');
    expect(getContrastRatio(ink('held'), typed.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    expect(ink('muted')).toBe(ink('muted-main'));
  });
});
