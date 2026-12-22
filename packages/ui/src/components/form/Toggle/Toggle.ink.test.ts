/**
 * The words of a selected `Toggle` read on what each state paints (FUT-8028).
 *
 * `outline` lost its hover rule to MUI's grey wash, and the gradient ran from a
 * `light` its ink was never chosen for.
 */
import { describe, expect, it } from 'vitest';

import { effectStyles, variantStyles } from './Toggle.styles';
import { createTheme, type Theme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';

type Rule = Record<string, unknown>;
const SEEDS = [undefined, '#0E9F6E', '#D42B1F', '#1565C0'];
const themeOf = (mode: 'light' | 'dark', text: number, primary?: string): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));

describe.each(['light', 'dark'] as const)('a selected toggle, %s', (mode) => {
  const cases = [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ text, seed: primary ?? 'the default seed', primary })));

  it.each(cases)('`outline` holds $text at rest and hovered, $seed', ({ text, primary }) => {
    const theme = themeOf(mode, text, primary);
    const selected = (variantStyles(theme, 'outline', theme.palette.primary) as Rule)['&.Mui-selected'] as Rule;
    const hovered = selected['&:hover'] as Rule;
    for (const { backgroundColor } of [selected, hovered]) {
      expect(exactSeen(String(selected.color), String(backgroundColor))).toBeGreaterThanOrEqual(text);
    }
  });

  it.each(cases)('the gradient holds $text at each of its stops, $seed', ({ text, primary }) => {
    const theme = themeOf(mode, text, primary);
    const selected = (effectStyles(theme, theme.palette.primary, { gradient: true }) as Rule)['&.Mui-selected'] as Rule;
    const stops = String(selected.background).match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];
    expect(stops).toHaveLength(3);
    for (const stop of stops) expect(exactSeen(String(selected.color), stop)).toBeGreaterThanOrEqual(text);
  });
});
