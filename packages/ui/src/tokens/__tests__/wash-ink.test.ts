import { createTheme, type Theme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { blend } from '../color';
import { createUiTheme } from '../theme';
import { inkOnPrimaryWash } from '../wash-ink';
import { exactSeen } from './measure';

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
});
