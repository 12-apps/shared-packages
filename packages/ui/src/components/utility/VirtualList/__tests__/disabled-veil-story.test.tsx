/** The stories of a list that is off: the veil is the theme's paper edged with its mark, and its caption reads on it in the range the theme declares for a label that is off (FUT-8238). */
import { composeStory } from '@storybook/react-vite';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { FEW_SEEDS } from '../../../../tokens/__tests__/any-seed';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { alpha, getContrastRatio } from '../../../../tokens/color';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { disabledInk } from '../../../../tokens/disabled-ink';
import { inkOn, rgbaValues } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import meta, { DisabledState, InteractiveStates } from '../VirtualList.stories';

afterEach(cleanup);

const STORIES = { DisabledState: composeStory(DisabledState, meta), InteractiveStates: composeStory(InteractiveStates, meta) };
const MODES = ['dark', 'light'] as const;
const CASES = MODES.flatMap((mode) => (['DisabledState', 'InteractiveStates'] as const).map((story) => ({ mode, story })));

describe.each(CASES)('the veil of $story, $mode', ({ mode, story }) => {
  const Story = STORIES[story];
  const themes = FEW_SEEDS.map((primary, index) => {
    const secondary = FEW_SEEDS[(index + 1) % FEW_SEEDS.length] ?? primary;
    return createTheme(muiThemeOptionsFrom(createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, secondary, mode }) })));
  });

  it('is the paper of the theme with the mark for an edge, and its caption a label that is off on that paper', () => {
    for (const theme of themes) {
      const { paper } = theme.palette.background;
      const { min, max } = resolveContrast(theme.contrast).disabledLabel;
      render(<ThemeProvider theme={theme}><Story /></ThemeProvider>);
      const veil = getComputedStyle(screen.getByTestId('disabled-veil'));
      expect(veil.backgroundColor).toBe(getComputedStyle(Object.assign(document.createElement('i'), { style: `color: ${alpha(paper, 0.7)}` })).color);
      const edge = inkOn(veil.borderTopColor, paper);
      expect(rgbaValues(edge)).toEqual(rgbaValues(inkOn(theme.palette.action.disabled, paper)));
      expect(veil.borderTopStyle).toBe('solid');
      for (const ground of [paper, theme.palette.background.default]) expect(getContrastRatio(edge, ground)).toBeGreaterThanOrEqual(resolveContrast(theme.contrast).nonText);
      const caption = getComputedStyle(screen.getByText('List Disabled')).color;
      expect(rgbaValues(caption)).toEqual(rgbaValues(disabledInk(theme, { on: [paper] })));
      const ratio = getContrastRatio(inkOn(caption, paper), paper);
      expect(ratio).toBeGreaterThanOrEqual(min);
      expect(ratio).toBeLessThanOrEqual(max);
      cleanup();
    }
  });
});
