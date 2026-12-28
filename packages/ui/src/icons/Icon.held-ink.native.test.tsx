/// <reference types="vite/client" />
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon.native';
import { UiProvider } from '../provider/UiProvider.native';
import { alpha, blend, decomposeColor, getContrastRatio } from '../tokens/color';
import { createUiTheme, type UiTheme } from '../tokens/theme';
import { CARD_DARK_LIFT } from '../utils/raised-paper';

/**
 * `Icon ink="onWash"` (FUT-9069): a brand glyph on a checked or pressed row,
 * held at the 3:1 non-text floor (WCAG 1.4.11) on every ground such a row lays:
 * the page, the paper and a card (lifted 5.1% toward white
 * by night), each bare and under the hover, the selected and the pressed-button
 * washes. The grounds are restated here, not read from the solver, so a solver
 * that dropped one fails.
 */
const SEEDS = [
  ['light', undefined],
  ['dark', undefined],
  ['light', '#3B82F6'],
  ['light', '#FACC15'],
  ['dark', '#FACC15'],
] as const;

function grounds(theme: UiTheme): string[] {
  const { default: page, paper } = theme.palette.background;
  const raised = theme.palette.mode === 'dark' ? blend(paper, '#fff', CARD_DARK_LIFT) : paper;
  const washes = [theme.palette.action.hover, theme.palette.action.selected, alpha(theme.palette.text.primary, 0.1)];
  return [page, paper, raised].flatMap((ground) => [ground, ...washes.map((wash) => blend(ground, wash, decomposeColor(wash).values[3] ?? 1))]);
}

const fillOf = (id: string): string | null => screen.getByTestId(id).querySelector('path')?.getAttribute('fill') ?? null;

describe('Icon (native): ink="onWash" (FUT-9069)', () => {
  it.each(SEEDS)('holds a primary glyph at 3:1 or more on every washed ground, %s %s', (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(
      <UiProvider theme={theme}>
        <Icon name="CheckBox" color="primary" ink="onWash" dataTestId="held" />
      </UiProvider>,
    );
    const held = fillOf('held') ?? '';
    for (const ground of grounds(theme)) expect(getContrastRatio(held, ground)).toBeGreaterThanOrEqual(3);
    // A brand that already holds is drawn as it is: the solver only steps a glyph that falls short.
    const main = theme.palette.primary.main;
    if (grounds(theme).every((ground) => getContrastRatio(main, ground) >= 3)) expect(held).toBe(main);
  });

  it.each(SEEDS)('leaves every other ink as it was, %s %s', (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(
      <UiProvider theme={theme}>
        <Icon name="CheckBox" color="primary" dataTestId="main" />
        <Icon name="CheckBox" color="primary" ink="main" dataTestId="named-main" />
        <Icon name="CheckBoxOutlineBlank" color="neutral" ink="onWash" dataTestId="neutral" />
        <Icon name="CheckBox" color="inherit" ink="onWash" dataTestId="inherit" />
        <Icon name="CheckBox" color="#123456" ink="onWash" dataTestId="literal" />
      </UiProvider>,
    );
    expect(fillOf('main')).toBe(theme.palette.primary.main);
    expect(fillOf('named-main')).toBe(theme.palette.primary.main);
    expect(fillOf('neutral')).toBe(theme.palette.text.secondary);
    expect(fillOf('inherit')).toBe(theme.palette.text.primary);
    expect(fillOf('literal')).toBe('#123456');
  });

  it('moves the yellow brand that read 1.28:1 on the selected wash by day', () => {
    const theme = createUiTheme({ mode: 'light', palette: { primary: '#FACC15' } });
    render(
      <UiProvider theme={theme}>
        <Icon name="CheckBox" color="primary" ink="onWash" dataTestId="held" />
      </UiProvider>,
    );
    expect(fillOf('held')).not.toBe('#FACC15');
  });
});
