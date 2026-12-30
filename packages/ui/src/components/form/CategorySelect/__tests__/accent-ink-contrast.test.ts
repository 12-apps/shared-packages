import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { blend } from '../../../../tokens/color';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { uiInk } from '../../../../tokens/ui-ink';
import { roleWordOver } from '../../../../tokens/role-paint';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { wordsAsTyped } from '../../../layout/Box/box-colors';
import { accentInk, accentTray, accentWash, triggerAccentInk, triggerClearWash } from '../accent-ink';
import { checkboxSx, pinnedSx, rowMetaSx, rowSx, triggerClearSx, triggerSx } from '../CategorySelect.styles';

const SEEDS = ['#6366F1', '#F8D7A8', '#C0392B', '#00C853', '#1B263B'];
const MODES = ['light', 'dark'] as const;

const solved = (seed: string, mode: 'light' | 'dark', text: number): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ brandPalette: solveBrandPalette({ primary: seed, secondary: '#0F766E', mode, contrast: { text } }) })));

/** The lowest an ink reads on what is drawn there over the card. */
const reads = (theme: Theme, ink: string, ground: string): number => Math.min(...paintedOver([ground], [theme.palette.background.paper]).map((under) => exactSeen(ink, under)));

/** What the accent words stand on: the tint in the field and in the tray, and both under the pointer. */
const accentGrounds = (theme: Theme): string[] => {
  const { paper } = theme.palette.background;
  const tinted = paintedOver([accentWash(theme)], [paper, ...paintedOver([accentTray(theme)], [paper])]);
  return [...tinted, ...paintedOver([theme.palette.action.hover], tinted)];
};

describe.each(MODES.flatMap((mode) => [4.5, 7].flatMap((text) => SEEDS.map((seed) => [mode, text, seed] as const))))(
  'the category picker on a solved theme, %s at %s, brand %s',
  (mode, text, seed) => {
    const theme = solved(seed, mode, text);
    const { nonText } = resolveContrast(theme.contrast);
    const { palette } = theme;

    it('writes the selected trigger, its × and a chip in an ink that reads on their tint', () => {
      for (const ground of accentGrounds(theme)) expect(exactSeen(accentInk(theme), ground)).toBeGreaterThanOrEqual(text);
    });

    it('writes them in the same ink inside a filled Box, since the panel is a paper of its own', () => {
      const inBox = wordsAsTyped(theme, palette.primary.main);
      for (const ground of accentGrounds(theme)) expect(exactSeen(accentInk(inBox), ground)).toBeGreaterThanOrEqual(text);
    });

    it('writes the tray and the row under the cursor in inks that read on their tint', () => {
      const grounds = [pinnedSx(theme).background, rowSx(theme, true, false).background].map(String);
      for (const ground of grounds) {
        for (const ink of [palette.text.primary, palette.text.secondary, String(rowMetaSx(theme, true).color)]) {
          expect(reads(theme, ink, ground)).toBeGreaterThanOrEqual(text);
        }
      }
    });

    it('writes a query hit in an ink that reads on its mark', () => {
      const mark = uiInk(theme).highlightMark;
      for (const ink of [palette.text.primary, palette.text.secondary]) {
        expect(reads(theme, roleWordOver(theme, { main: ink }, mark), mark)).toBeGreaterThanOrEqual(text);
      }
    });

    it('draws the open, selected and focused trigger and a ticked box with a line that stands out', () => {
      const lines = [triggerSx(theme, true, false).border, triggerSx(theme, false, true).border, checkboxSx(theme, 'on').border];
      for (const line of lines) {
        expect(reads(theme, String(line).split('solid ')[1] ?? '', palette.background.paper)).toBeGreaterThanOrEqual(nonText);
      }
    });
  },
);

// The tint of a theme nobody solved is see-through, so the fill of a Box around shows under the trigger, never under a chip.
describe.each(MODES.flatMap((mode) => SEEDS.map((seed) => [mode, seed] as const)))('the selected trigger inside a filled Box, %s, brand %s', (mode, seed) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: seed } })));
  const { palette } = theme;

  it.each([['inverse', palette.text.primary], ['success', palette.success.main], ['primary', palette.primary.main]])('reads on its tint over %s as well as an ink can', (_name, painted) => {
    const inBox = wordsAsTyped(theme, painted);
    const [fill = ''] = paintedOver([painted], [palette.background.paper]);
    const rest = paintedOver([accentWash(theme)], [fill]);
    const grounds = [...rest, ...paintedOver([triggerClearWash(inBox)], rest)];
    const worst = (ink: string): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
    const ink = String(triggerSx(inBox, true, false).color);
    expect(ink).toBe(triggerAccentInk(inBox));
    expect(worst(ink)).toBeGreaterThanOrEqual(Math.min(4.5, Math.max(worst('#000'), worst('#fff'))));
  });

  it('draws no edge that reads under the number and under the brand itself, on the fill or on what the trigger paints', () => {
    for (const painted of [palette.text.primary, palette.success.main, palette.primary.main]) {
      const inBox = wordsAsTyped(theme, painted);
      const [fill = ''] = paintedOver([painted], [palette.background.paper]);
      for (const [selected, open] of [[true, false], [false, true]] as const) {
        const trigger = triggerSx(inBox, selected, open);
        const edge = String(trigger.border).split('solid ')[1] ?? '';
        for (const side of [fill, ...paintedOver([String(trigger.background)], [fill])]) {
          expect(exactSeen(edge, side)).toBeGreaterThanOrEqual(Math.min(3, exactSeen(palette.primary.main, side)) - 0.005);
        }
      }
    }
  });
});

it.each(MODES)('writes the selected trigger of the default theme and its × at 4.5 inside a Box filled with the brand, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const fill = theme.palette.primary.main;
  const inBox = wordsAsTyped(theme, fill);
  const { color, background } = triggerSx(inBox, true, false);
  const { '&:hover': pointed } = triggerClearSx(inBox) as { '&:hover': { background: string } };
  const rest = paintedOver([String(background)], [fill]);
  // By day no ink makes 4.5 on both the tint and the tint under `action.hover`: the wash of the × gives way.
  for (const ground of [...rest, ...paintedOver([pointed.background], rest)]) expect(exactSeen(String(color), ground)).toBeGreaterThanOrEqual(4.5);
});

it.each(MODES)('keeps the wash of the × on the page, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  expect(triggerClearWash(theme)).toBe(theme.palette.action.hover);
});

// FUT-9251: the selected trigger wrote its label and × in `primary.dark` in both modes, which on the
// dark field read 3.1:1 and about 1.8:1.
describe.each(MODES)('the selected trigger of a theme nobody solved, in %s mode', (mode) => {
  const ui = createUiTheme({ mode });

  it('writes its label and × at 4.5:1 or more on its tinted ground', () => {
    const ground = blend(ui.palette.background.paper, ui.palette.primary.main, 0.08);
    expect(exactSeen(accentInk(ui), ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([4.5, 7])('writes them at %s:1 in the tray and under the pointer', (text) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text } })));
    for (const ground of accentGrounds(theme)) expect(exactSeen(accentInk(theme), ground)).toBeGreaterThanOrEqual(text);
  });

  it('writes the selected label in the accent ink, and its × in the same, not faded', () => {
    const theme = createTheme({ palette: { mode } });
    expect(triggerSx(theme, true, false).color).toBe(accentInk(theme));
    expect(triggerClearSx(theme)).toMatchObject({ color: 'inherit' });
    expect(triggerClearSx(theme)).not.toHaveProperty('opacity');
  });
});
