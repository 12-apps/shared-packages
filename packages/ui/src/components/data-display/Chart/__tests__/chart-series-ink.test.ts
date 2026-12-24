import { createTheme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { getDefaultColors } from '../chart-internals';
import { chartPalette } from '../chart-look.native';

/**
 * A series is a mark with no label on it: it is the brand as typed, moved only where the theme's `nonText` asks, and
 * never the fill a button moved to so that its own label reads.
 */
const web = (ui: UiTheme): string[] => getDefaultColors(createTheme(muiThemeOptionsFrom(ui)), 'default').map((ink) => ink.toLowerCase());
const native = (ui: UiTheme): string[] => chartPalette(ui, 'default').map((ink) => ink.toLowerCase());

const STOCK = { light: ['#6366f1', '#8b5cf6'], dark: ['#818cf8', '#a78bfa'] };

describe('the colours chart series take in turn', () => {
  for (const mode of ['light', 'dark'] as const) {
    for (const text of [3, 4.5, 7]) {
      it(`${mode}, text ${text}: the brand stays as typed, on both renderers`, () => {
        const ui = createUiTheme({ mode, contrast: { text } });
        expect(native(ui).slice(0, 2)).toEqual(STOCK[mode]);
        expect(web(ui).slice(0, 2)).toEqual(STOCK[mode]);
      });
    }

    for (const nonText of [3, 4.5, 7]) {
      for (const primary of ['#ff0000', '#a8d5ba', '#0d3b66', '#ffb300']) {
        it(`${mode}, ${primary}, nonText ${nonText}: every series reads on the page and on the paper`, () => {
          const ui = createUiTheme({ mode, contrast: { nonText }, palette: { primary } });
          const { background } = ui.palette;
          expect(web(ui)).toEqual(native(ui));
          for (const ink of native(ui)) {
            expect(ink).toMatch(/^#[0-9a-f]{6}$/);
            for (const ground of [background.default, background.paper]) expect(exactSeen(ink, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(nonText);
          }
        });
      }
    }
  }
});
