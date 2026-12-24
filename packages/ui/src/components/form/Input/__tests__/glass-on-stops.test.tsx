/** A glass field in a gradient Card: the words on its see-through fill read on every stop, hovered ones included (FUT-8028). */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, type Theme, ThemeProvider, useTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { surfaceAround } from '../../../../tokens/page-around';
import { createUiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { Card } from '../../../layout/Card/Card';
import { Select } from '../../Select/Select';
import { Input } from '../Input';
import { inputBaseStyles } from '../Input.styles';

afterEach(cleanup);

const THEMES: [string, UiThemeOptions][] = [['light', {}], ['dark', { mode: 'dark' }], ['dark at 7', { mode: 'dark', contrast: { text: 7 } }]];

const drawn = (options: UiThemeOptions): { page: Theme; within: Theme; fills: string[] } => {
  const page = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
  const held: { theme?: Theme } = {};
  const Read = (): null => {
    held.theme = useTheme();
    return null;
  };
  render(
    <ThemeProvider theme={page}><Card variant="gradient" interactive>
      <Read />
      <Input variant="glass" label="Nome" value="Ana" onChange={() => undefined} />
      <Select variant="glass" value="a" options={[{ value: 'a', label: 'Um' }]} onChange={() => undefined} />
    </Card></ThemeProvider>,
  );
  const fills = [screen.getByDisplayValue('Ana'), screen.getByText('Um')].map((el) => getComputedStyle(el.closest('.MuiInputBase-root')!).backgroundColor);
  return { page, within: held.theme!, fills };
};

/** The see-through fill at rest, hovered and focused. */
const fillsOf = (theme: Theme): string[] => {
  const css = inputBaseStyles(theme, 'glass') as Record<string, { backgroundColor: string }> & { backgroundColor: string };
  return [css.backgroundColor, css['&:hover']!.backgroundColor, css['&.Mui-focused']!.backgroundColor];
};

/** The disabled value's ink, off the style itself: jsdom orders rules by sheet and gives MUI's weaker one instead. */
const disabledOf = (theme: Theme): string =>
  (inputBaseStyles(theme, 'glass') as Record<string, { color: string } | undefined>)['& .MuiInputBase-input.Mui-disabled']?.color ?? theme.palette.text.disabled;

describe.each(THEMES)('a glass field in a clickable gradient Card, %s', (_name, options) => {
  it('writes its value at the ratio asked, or no worse than on the Card as typed', () => {
    const { page, within, fills } = drawn(options);
    const { grounds, typedOn } = surfaceAround(within)!;
    const typed = fillsOf(page);
    const { contrastText } = page.palette.primary;
    fillsOf(within).forEach((fill, state) => grounds.forEach((ground, i) => {
      const before = exactSeen(contrastText, inkOn(typed[state]!, typedOn[i]!));
      expect(exactSeen(within.palette.text.primary, inkOn(fill, ground)), `state ${state} on ${ground}`).toBeGreaterThanOrEqual(Math.min(page.contrast!.text!, before) - 0.02);
    }));
    expect(fills).toEqual([fillsOf(within)[0], fillsOf(within)[0]]);
  });

  it('writes a disabled value, at rest and hovered, no worse than the page\'s own wrote it on the Card as typed', () => {
    const { page, within } = drawn(options);
    const { grounds, typedOn } = surfaceAround(within)!;
    const [typed, fills, ink] = [fillsOf(page), fillsOf(within), disabledOf(within)];
    for (const state of [0, 1]) grounds.forEach((ground, i) => {
      const before = exactSeen(page.palette.text.disabled, inkOn(typed[state]!, typedOn[i]!));
      expect(exactSeen(ink, inkOn(fills[state]!, ground)), `state ${state} on ${ground}`).toBeGreaterThanOrEqual(before - 0.02);
    });
  });
});

it('a glass field on the page keeps the page\'s paper as its fill', () => {
  expect(fillsOf(createTheme(muiThemeOptionsFrom(createUiTheme())))).toEqual(['rgba(255, 255, 255, 0.1)', 'rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.2)']);
});
