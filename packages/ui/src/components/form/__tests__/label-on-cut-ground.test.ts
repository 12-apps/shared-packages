/** A screen paints whole colour levels, so a tint, a gradient or a halo is seen up to two levels under what is calculated: the focused label reads there too (FUT-8240). */
import { type Theme, createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette.whole';
import { recomposeColor } from '../../../tokens/color';
import { fieldLabelInk } from '../../../tokens/field-label';
import { paintedOver, rgbaValues } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { frostedPaper } from '../frosted-paper';
import { fieldTints } from '../Input/Input.styles';

const themeOf = (mode: 'light' | 'dark'): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, brandPalette: solveBrandPalette({ primary: '#6366F1', secondary: '#8B5CF6', mode, contrast: { text: 4.5 } }) })));

/** `color` with a whole level cut off each channel, as Chromium shows a see-through paint over a fill. */
const cut = (color: string): string => recomposeColor({ type: 'rgb', values: rgbaValues(color).slice(0, 3).map((level) => Math.max(0, level - 1)) });

describe('the focused label on the ground a screen paints', () => {
  it('reads just past the first stop of a gradient field', () => {
    const theme = themeOf('light');
    // Between the two stops, read off a screenshot of the field.
    for (const ground of ['rgb(231, 231, 252)', 'rgb(231, 232, 252)']) expect(exactSeen(fieldLabelInk(theme, fieldTints(theme, 'gradient', 'focused')), ground), ground).toBeGreaterThanOrEqual(4.5);
  });

  it('reads on the pane of a frosted field inside a filled Box', () => {
    const page = themeOf('dark');
    const theme = wordsAsTyped(page, page.palette.primary.main);
    const pane = frostedPaper(theme);
    const inside = paintedOver([pane], [page.palette.primary.main]);
    for (const ground of [...inside, ...inside.map(cut)]) expect(exactSeen(fieldLabelInk(theme, [pane]), ground), ground).toBeGreaterThanOrEqual(4.5);
  });
});
