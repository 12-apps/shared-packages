/**
 * A soft chip's held inks are worked out once per theme and colour (FUT-7781):
 * stepping a colour over every ground, for each slot and state of each chip on
 * each render, made 50 chips cost 84 ms a render against 5.
 */
import { ThemeProvider, createTheme, useColorScheme, type Theme } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holdOnWash } from '../../../typography/Text/Text.ink';
import { createUiTheme } from '../../../../tokens/theme';
import { Chip } from '../Chip';
import { chipPaint } from '../Chip.look.native';
import { chipColours } from '../Chip.paint';

// Real, only counted: every ink of a chip is held through this one call.
vi.mock('../../../typography/Text/Text.ink', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../typography/Text/Text.ink')>();
  return { ...real, holdOnWash: vi.fn(real.holdOnWash) };
});

/** How many times an ink was worked out so far. */
const worked = (): number => vi.mocked(holdOnWash).mock.calls.length;
const dark = (secondary = '#A5AEA3'): Theme =>
  createTheme({ palette: { mode: 'dark', background: { default: '#1C231C', paper: '#283127' }, text: { secondary } } });

const chips = (theme: Theme, ids: string[], color: 'neutral' | 'success' = 'neutral') => (
  <ThemeProvider theme={theme}>
    {ids.map((id) => (
      <Chip key={id} label={id} variant="soft" color={color} dataTestId={id} />
    ))}
  </ThemeProvider>
);
const inkOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('the inks of a soft chip', () => {
  it.each(['neutral', 'success'] as const)('are worked out once per state for a %s chip, whatever the slots', (color) => {
    render(chips(dark(), ['a'], color));
    expect(worked()).toBeGreaterThan(0);
    expect(worked()).toBeLessThanOrEqual(3);
  });

  it('are not worked out again for a second chip, nor for a second render', () => {
    const theme = dark();
    const { rerender } = render(chips(theme, ['a']));
    const before = worked();
    rerender(chips(theme, ['a', 'b']));
    expect(worked()).toBe(before);
    expect(inkOf('b')).toBe(inkOf('a'));
  });

  it('are worked out for another colour of the same theme', () => {
    const theme = dark();
    const { rerender } = render(chips(theme, ['a']));
    const before = worked();
    rerender(chips(theme, ['a'], 'success'));
    expect(worked()).toBeGreaterThan(before);
  });

  it('are worked out again for another theme object, on its own grounds', () => {
    const [night, day] = [createUiTheme({ mode: 'dark' }), createUiTheme()];
    const ask = (theme: typeof night): string => chipColours(theme, { variant: 'soft', color: 'success' }, 'rest').words;
    const [byNight, byDay] = [ask(night), ask(day)];
    const before = worked();
    expect(byNight).not.toBe(byDay);
    expect([ask(night), ask(day)]).toEqual([byNight, byDay]);
    expect(worked()).toBe(before);
  });

  it('follow a theme replaced by a copy with another page', () => {
    const theme = dark('#777777');
    const { rerender } = render(chips(theme, ['a']));
    const before = inkOf('a');
    const { palette } = theme;
    const paper = '#000000';
    rerender(chips({ ...theme, palette: { ...palette, background: { default: paper, paper } } }, ['a']));
    expect(inkOf('a')).not.toBe(before);
  });

  it('are each theme’s own where one is nested in the other', () => {
    const [outer, inner] = [dark(), createTheme()];
    render(
      <ThemeProvider theme={outer}>
        <Chip label="o" variant="soft" color="neutral" dataTestId="outer" />
        {chips(inner, ['inner'])}
      </ThemeProvider>,
    );
    const nested = [inkOf('outer'), inkOf('inner')];
    cleanup();
    render(chips(dark(), ['outer']));
    const outerAlone = inkOf('outer');
    cleanup();
    render(chips(createTheme(), ['inner']));
    expect(nested).toEqual([outerAlone, inkOf('inner')]);
  });

  it('turn with the mode of a CSS-variables theme', () => {
    const theme = createTheme({ cssVariables: { colorSchemeSelector: 'class' }, colorSchemes: { light: true, dark: true } });
    const Turn = () => {
      const { setMode } = useColorScheme();
      return <button onClick={() => setMode('dark')}>turn</button>;
    };
    render(
      <ThemeProvider theme={theme} defaultMode="light">
        <Turn />
        <Chip label="a" variant="soft" color="success" dataTestId="a" />
      </ThemeProvider>,
    );
    const light = inkOf('a');
    fireEvent.click(screen.getByText('turn'));
    expect(inkOf('a')).not.toBe(light);
  });

  it('are worked out once per theme by the native chip too', () => {
    const theme = createUiTheme({ mode: 'dark' });
    const first = chipPaint(theme, 'soft', 'success', false);
    const once = worked();
    expect(once).toBeGreaterThan(0);
    expect(chipPaint(theme, 'soft', 'success', false)).toEqual(first);
    expect(worked()).toBe(once);
    chipPaint(createUiTheme({ mode: 'dark' }), 'soft', 'success', false);
    expect(worked()).toBe(2 * once);
  });
});
