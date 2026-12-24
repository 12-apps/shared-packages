import { createTheme, type Theme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { ACCENT_ALPHA } from '../../components/form/CategorySelect/CategorySelect.metrics';
import { triggerSx } from '../../components/form/CategorySelect/CategorySelect.styles';
import { ACTIVE_ROW_OPACITY, SELECTED_ROW_OPACITY } from '../../components/layout/SettingsLayout/SettingsLayout.metrics';
import { openInk } from '../../components/layout/SettingsLayout/SettingsLayout.styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { blend } from '../color';
import { createUiTheme } from '../theme';
import { inkOnPrimaryWash } from '../wash-ink';
import { softOnGrounds } from '../hold-contrast';
import { ABSOLUTE_INK } from '../ink.core';
import { exactSeen } from './measure';
import { tintOf } from '../declared-role';

const themeOn = (background: { default: string; paper: string }): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light', palette: { primary: '#6366F1', background } })));

describe('the ink on a wash of the primary (FUT-8028)', () => {
  it.each([
    ['the page', { default: '#8a8a8a', paper: '#ffffff' }, 'default'],
    ['the paper', { default: '#ffffff', paper: '#8a8a8a' }, 'paper'],
  ] as const)('is held where %s is the harder ground', (_name, background, hard) => {
    const theme = themeOn(background);
    const ink = theme.palette.primary.dark;
    const ground = blend(theme.palette.background[hard], theme.palette.primary.main, 0.1);
    expect(exactSeen(ink, ground)).toBeLessThan(4.5);
    expect(exactSeen(inkOnPrimaryWash(theme, ink, [[0.1]]), ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('holds on stacked washes, one painted over the other, where the deepest one alone passes', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light', palette: { primary: '#ff5aa5' } })));
    const { main, dark } = theme.palette.primary;
    const paper = theme.palette.background.paper;
    const stacked = [0.03, 0.08, 0.16].reduce((ground, alpha) => blend(ground, main, alpha), paper);
    expect(exactSeen(dark, blend(paper, main, 0.16))).toBeGreaterThanOrEqual(4.5);
    expect(exactSeen(dark, stacked)).toBeLessThan(4.5);
    expect(exactSeen(inkOnPrimaryWash(theme, dark, [[0.03, 0.08, 0.16]]), stacked)).toBeGreaterThanOrEqual(4.5);
  });

  // SettingsLayout's open section and CategorySelect's trigger and chips, as each paints them.
  it.each(
    (['light', 'dark'] as const).flatMap((mode) =>
      [4.5, 7].flatMap((text) => [undefined, '#0E9F6E', '#D42B1F', '#1565C0'].map((primary) => ({ mode, text, primary }))),
    ),
  )('holds a declared $text on the open section and the picked categories, $mode, $primary', ({ mode, text, primary }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary === undefined ? {} : { primary } })));
    const { background, primary: brand } = theme.palette;
    const reads = (ink: string, alphas: readonly number[], tint: string): number =>
      Math.min(
        ...[background.default, background.paper].map((page) =>
          exactSeen(ink, alphas.reduce((ground, alpha) => blend(ground, tint, alpha), page)),
        ),
      );
    for (const wash of [ACTIVE_ROW_OPACITY, SELECTED_ROW_OPACITY]) {
      expect(reads(openInk(theme, [ACTIVE_ROW_OPACITY, SELECTED_ROW_OPACITY]), [wash], tintOf(brand))).toBeGreaterThanOrEqual(text);
    }
    expect(reads(String(triggerSx(theme, true, false).color), [ACCENT_ALPHA.soft], tintOf(brand))).toBeGreaterThanOrEqual(text);
  });
  it.each([0.12, 0.16, 0.2])('keeps a red that holds 3 on a dark box over the wash it lies on, share %s', (share) => {
    const box = 'rgb(35, 35, 35)';
    const { ink, washes } = softOnGrounds('#d32f2f', '#d32f2f', [share], { ...themeOn({ default: '#fff', paper: '#fff' }), heldOn: [box], typedOn: ['#ffffff'], contrast: { text: 3 } }, 3, ABSOLUTE_INK);
    expect(ink).toBe('#d32f2f');
    for (const wash of washes) expect(exactSeen(ink, blend(box, wash.color, wash.share))).toBeGreaterThanOrEqual(3);
  });
});
