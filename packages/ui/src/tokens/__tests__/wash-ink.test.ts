import { createTheme, type Theme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { blend } from '../color';
import { inkOnPrimaryWash } from '../wash-ink';
import { inkOverWash, softOnGrounds } from '../hold-contrast';
import { ABSOLUTE_INK } from '../absolute-ink.core';
import type { UiThemeOptions } from '../theme';
import { heldTheme } from './held-theme';
import { exactSeen } from './measure';

/** A light MUI theme that asks 4.5 of its text, its brand calculated for it. */
const themeOf = (palette: UiThemeOptions['palette']): Theme => {
  const { contrast, palette: held } = heldTheme({ contrast: { text: 4.5 }, palette });
  return createTheme({ contrast, palette: { primary: held.primary, background: held.background } });
};
const themeOn = (background: { default: string; paper: string }): Theme =>
  themeOf({ primary: '#6366F1', background });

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
    const theme = themeOf({ primary: '#ff5aa5' });
    const { main, dark } = theme.palette.primary;
    const paper = theme.palette.background.paper;
    const stacked = [0.03, 0.08, 0.16].reduce((ground, alpha) => blend(ground, main, alpha), paper);
    expect(exactSeen(dark, blend(paper, main, 0.16))).toBeGreaterThanOrEqual(4.5);
    expect(exactSeen(dark, stacked)).toBeLessThan(4.5);
    expect(exactSeen(inkOnPrimaryWash(theme, dark, [[0.03, 0.08, 0.16]]), stacked)).toBeGreaterThanOrEqual(4.5);
  });

  it('leaves the ink as typed over a tint that cannot be read', () => {
    const theme = themeOf({ primary: '#6366F1' });
    const unread = { ...theme, palette: { ...theme.palette, primary: { ...theme.palette.primary, main: 'var(--brand)', declared: undefined } } };
    expect(inkOnPrimaryWash(unread, '#6366F1', [[0.1]])).toBe('#6366F1');
  });

  it.each([0.12, 0.16, 0.2])('keeps a red that holds 3 on a dark box over the wash it lies on, share %s', (share) => {
    const box = 'rgb(35, 35, 35)';
    const { ink, washes } = softOnGrounds('#d32f2f', '#d32f2f', [share], { ...themeOn({ default: '#fff', paper: '#fff' }), heldOn: [box], typedOn: ['#ffffff'], contrast: { text: 3 } }, 3, ABSOLUTE_INK);
    expect(ink).toBe('#d32f2f');
    for (const wash of washes) expect(exactSeen(ink, blend(box, wash.color, wash.share))).toBeGreaterThanOrEqual(3);
  });

  it.each(['#6366F1', 'rgba(0, 0, 0, 0.3)', 'rgba(99, 102, 241, 0.6)'])('holds %s over a wash given as a colour and a share, on each surface', (typed) => {
    const [surfaces, wash, share] = [['#ffffff', '#e8e8f4'], '#6366F1', 0.12];
    const grounds = surfaces.map((surface) => blend(surface, wash, share));
    expect(Math.min(...grounds.map((ground) => exactSeen(typed, ground)))).toBeLessThan(4.5);
    const ink = inkOverWash(typed, wash, surfaces, share, ABSOLUTE_INK, 4.5);
    for (const ground of grounds) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(4.5);
    expect(inkOverWash('#000', wash, surfaces, share, ABSOLUTE_INK, 4.5)).toBe('#000');
  });

  it('takes a see-through ink one hundredth thicker for a hair\'s miss, and to a darker shade for a real one', () => {
    const [wash, share] = ['#6366F1', 0.12];
    const ground = blend('#ffffff', wash, share);
    const held = (ink: string): string => inkOverWash(ink, wash, '#ffffff', share, ABSOLUTE_INK, 4.5);
    const [hair, real] = ['rgba(39, 39, 100, 0.67)', 'rgba(60, 60, 160, 0.75)'];
    expect(4.5 - exactSeen(hair, ground)).toBeLessThan(0.01);
    expect(held(hair)).toBe('rgba(39, 39, 100, 0.68)');
    expect(4.5 - exactSeen(real, ground)).toBeGreaterThan(0.2);
    expect(held(real)).toMatch(/, 0\.75\)$/);
    expect(exactSeen(held(real), ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the typed washes where the ink it ends on is a colour nobody can read', () => {
    const theme = { ...themeOn({ default: '#112233', paper: '#112233' }), heldOn: ['#112233'] };
    const { washes } = softOnGrounds('#6366F1', '#6366F1', [0.12, 0.2], theme, 4.5, { white: '#fff', black: 'var(--b)' });
    expect(washes.map(({ share }) => share)).toEqual([0.12, 0.2]);
  });
});
