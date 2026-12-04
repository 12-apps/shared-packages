/**
 * The setting switch's resting track against the PAGE as well as the card
 * (FUT-6181, second round).
 *
 * A `row` toggle has no surface of its own, so its track sits on whatever is
 * behind it — most often `background.default`. A host whose page is tinted
 * (cream by day, a deep red by night) measured 2.98:1 and 2.20:1 there with a
 * track resolved against `background.paper` only. The stock themes have
 * page === paper, so they cannot catch it: the tinted fixtures are the ones
 * that matter.
 *
 * jsdom has no pixels, so the track is read from the CSS the switch emits.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_SETTING_SWITCH_COPY as COPY } from '../../../../en-US';
import { ThemeProvider, createTheme } from '../../../../mui/styles';
import type { Theme } from '../../../../mui/styles';
import { decomposeColor } from '../../../../tokens/color';
import { SettingGroup } from '../SettingGroup';
import { SettingToggle } from '../SettingToggle';
import { emittedCss } from './emitted-css';

afterEach(cleanup);

/** WCAG contrast with unrounded luminance: what a pixel reading of the screen gives. */
function screenContrast(first: string, second: string): number {
  const luminance = (colour: string): number => {
    const [r = 0, g = 0, b = 0] = decomposeColor(colour)
      .values.slice(0, 3)
      .map((value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [x, y] = [luminance(first), luminance(second)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const THEMES: ReadonlyArray<[string, Theme]> = [
  ['stock light', createTheme({ palette: { mode: 'light' } })],
  ['stock dark', createTheme({ palette: { mode: 'dark' } })],
  ['tinted light page', createTheme({ palette: { mode: 'light', background: { default: '#fdf8f2' } } })],
  ['tinted dark page', createTheme({ palette: { mode: 'dark', background: { default: '#5e1113' } } })],
];

/** The resting track's `background-color`: the last one declared for `.MuiSwitch-track` (the checked one is `.Mui-checked+…`). */
function restingTrack(): string {
  const root = (screen.getByRole('switch') as HTMLElement).closest('.MuiSwitch-root') as HTMLElement;
  const values = emittedCss(root)
    .replace(/\s+/g, '')
    .split('}')
    .map((block) => block.split('{'))
    .filter(([selector]) => /[^+]\.MuiSwitch-track$/.test(selector ?? '') && !selector?.includes('Mui-checked'))
    .flatMap(([, body]) => Array.from((body ?? '').matchAll(/(?:^|;)background-color:([^;]+)/g), (match) => match[1]));
  const value = values.at(-1);
  if (!value) throw new Error('no resting track colour emitted');
  return value;
}

const renderIn = (theme: Theme, node: React.ReactNode) => render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);

describe.each(THEMES)('setting switch resting track, %s', (_name, theme) => {
  const { paper, default: page } = theme.palette.background;

  it.each(['card', 'row'] as const)('a %s toggle clears 3:1 against the card and against the page', (variant) => {
    renderIn(
      theme,
      <SettingToggle title="Email alerts" copy={COPY} variant={variant} checked={false} onChange={vi.fn()} />,
    );

    const track = restingTrack();
    expect(screenContrast(track, paper)).toBeGreaterThanOrEqual(3);
    expect(screenContrast(track, page)).toBeGreaterThanOrEqual(3);
  });

  it("a group's main switch clears 3:1 against the card and against the page", () => {
    renderIn(
      theme,
      <SettingGroup title="Notifications" inactiveHint="Turn them on" copy={COPY} checked={false} onChange={vi.fn()}>
        <p>rows</p>
      </SettingGroup>,
    );

    const track = restingTrack();
    expect(screenContrast(track, paper)).toBeGreaterThanOrEqual(3);
    expect(screenContrast(track, page)).toBeGreaterThanOrEqual(3);
  });
});

describe('setting switch resting track, nothing moves where the page is the paper', () => {
  it.each([
    ['stock light', createTheme({ palette: { mode: 'light' } }), 'rgb(145,145,145)'],
    ['stock dark', createTheme({ palette: { mode: 'dark' } }), 'rgb(98,98,98)'],
  ] as const)('%s keeps the 6.128.0 tone', (_name, theme, tone) => {
    renderIn(theme, <SettingToggle title="Email alerts" copy={COPY} checked={false} onChange={vi.fn()} />);

    expect(restingTrack()).toBe(tone);
  });
});
