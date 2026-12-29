import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { background, wordsAsTyped } from '../../../layout/Box/box-colors';
import { buttonRadioSx } from '../RadioGroup.styles';

const MODES = ['light', 'dark'] as const;
const BRANDS = [undefined, '#d8337b', '#1b2a4a'] as const;
const FILLS = ['primary', 'secondary', 'danger', 'info'] as const;

/** Every ground a pill is dropped on: the page, and the four fills in both of their steps. */
const GROUNDS = [undefined, ...FILLS.flatMap((bg) => (['main', 'solid'] as const).map((step) => [bg, step] as const))];

describe('a pill under the pointer (FUT-8028)', () => {
  it.each(MODES.flatMap((mode) => BRANDS.map((primary) => [mode, primary ?? 'default', primary] as const)))('reads at 4.5 on its hovered ground, on the page and on every fill: %s, %s', (mode, _, primary) => {
    const ui = createUiTheme({ mode, ...(primary && { palette: { primary } }) });
    const page = createTheme(muiThemeOptionsFrom(ui));
    const low: string[] = [];
    for (const ground of GROUNDS) {
      const under = ground ? background(ui, ...ground) : ui.palette.background.default;
      const theme = ground ? wordsAsTyped(page, under) : page;
      for (const glass of [true, false]) {
        for (const selected of [true, false]) {
          const { color, backgroundColor } = buttonRadioSx(theme, { selected, glass })['&:hover'] as { color: string; backgroundColor: string };
          const reads = exactSeen(color, inkOn(backgroundColor, under));
          if (reads < 4.5) low.push(`${ground?.join(' ') ?? 'page'}, glass ${glass}, selected ${selected}: ${color} on ${backgroundColor} reads ${reads.toFixed(2)}`);
        }
      }
    }
    expect(low).toEqual([]);
  });
});
