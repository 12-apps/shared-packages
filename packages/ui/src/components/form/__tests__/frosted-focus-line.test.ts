/** The label of a frosted phone or address field lies across the field's line, so the line of a focused field keeps its resting colour: in the label's own it strikes the word through (FUT-8240). */
import { type Theme, createTheme } from '@mui/material/styles/index.js';
import type { CSSObject } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette.whole';
import { fieldEdge } from '../../../tokens/field-edge';
import { fieldLabelInk } from '../../../tokens/field-label';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { frostedFieldStyles } from '../frosted-field';
import { frostedPaper } from '../frosted-paper';

const themeOf = (mode: 'light' | 'dark'): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, brandPalette: solveBrandPalette({ primary: '#1B263B', secondary: '#0F766E', mode, contrast: { text: 4.5 } }) })));

const focusedLine = (theme: Theme): string => {
  const root = frostedFieldStyles(theme)['& .MuiOutlinedInput-root'] as Record<string, CSSObject>;
  return String(root['&.Mui-focused']?.borderColor);
};

describe('the line of a focused frosted field', () => {
  it('leaves the label readable where it crosses it', () => {
    const theme = themeOf('light');
    const label = fieldLabelInk(theme, [frostedPaper(theme)]);
    expect(focusedLine(theme)).not.toBe(label);
    // The resting line is what the field drew there before, focused or not.
    expect(exactSeen(label, focusedLine(theme))).toBeGreaterThanOrEqual(exactSeen(label, fieldEdge(theme)));
    expect(exactSeen(label, focusedLine(theme))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('is an edge on the page and on a filled Box, by %s', (mode) => {
    const page = themeOf(mode);
    const fill = page.palette.primary.main;
    const box = wordsAsTyped(page, fill);
    for (const [theme, around] of [[page, page.palette.background.paper], [box, fill]] as const) {
      const inside = paintedOver([frostedPaper(theme)], [around])[0] ?? around;
      // Where no shade is an edge on both sides, the better side marks it.
      expect(Math.max(exactSeen(focusedLine(theme), around), exactSeen(focusedLine(theme), inside)), around).toBeGreaterThanOrEqual(3);
    }
  });
});
