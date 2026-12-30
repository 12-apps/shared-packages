import { createTheme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { LIGHTNESS_STEP, NEUTRALS, PAGE_BAND } from '../brand-palette.constants';
import { groundOf, typed } from '../brand-palette.ground';
import { checkThemeDefinition, solveBrandPalette } from '../brand-palette';
import { inkFor, wordOf } from '../ink-for';
import { roleInk } from '../palette-role';
import { raisedEdgeColor } from '../raised-paper.core';
import { createUiTheme } from '../theme';
import { GENERATED, MODES, type Pair } from './brand-palette.pairs';
import { exactSeen } from './measure';

const SETTINGS = MODES.flatMap((mode) => [1.3, 3, 4.5].map((nonText) => ({ mode, nonText })));

/** How far the page, and all that lies on it, moved. */
const moves = (pairs: readonly Pair[], mode: (typeof MODES)[number], nonText: number) =>
  pairs.map(([primary, secondary]) => {
    const { stops } = groundOf(mode, typed(primary), typed(secondary), nonText);
    const today = NEUTRALS[mode];
    const by = (['page', 'paper', 'hover', 'divider'] as const).map((key) => stops[key][0] - today[key][0]);
    return { page: stops.page[0], paper: stops.paper[0], by: [...by, stops.disabledGround - today.disabledGround] };
  });

describe('the ground two fills are given (FUT-9367)', () => {
  it.each(SETTINGS)('$mode at $nonText: moves as one, in whole steps, inside the band', ({ mode, nonText }) => {
    const [least, most] = PAGE_BAND[mode];
    for (const { page, paper, by } of moves(GENERATED, mode, nonText)) {
      expect(page).toBeGreaterThan(least - 1e-6);
      expect(page).toBeLessThan(most + 1e-6);
      expect(paper).toBeLessThanOrEqual(1);
      for (const each of by) expect(each).toBeCloseTo(by[0] ?? NaN, 9);
      expect((by[0] ?? NaN) / LIGHTNESS_STEP).toBeCloseTo(Math.round((by[0] ?? NaN) / LIGHTNESS_STEP), 6);
    }
  });
});

/** Invented brands: a deep, a vivid, an earthy and a grey one, each too dark to be a word on a dark card as typed. */
const BRANDS: readonly Pair[] = [['#243B6B', '#7A2E4D'], ['#8A1C7C', '#1F6F5C'], ['#6B4A2B', '#31572C'], ['#4A4A4A', '#5C5470']];
const STATUSES = ['success', 'warning', 'error', 'info'] as const;

describe('a dark card, whose paper MUI lightens at elevation 1', () => {
  it.each([4.5, 7].flatMap((text) => BRANDS.map(([one, other]) => ({ text, one, other }))))('carries every word at $text and every mark at 3 for $one and $other', ({ text, one, other }) => {
    const solved = solveBrandPalette({ primary: one, secondary: other, mode: 'dark', contrast: { text } });
    const { palette } = createUiTheme({ brandPalette: solved });
    const card = raisedEdgeColor(solved.background.paper, 1);
    const least = (inks: readonly string[]): number => Math.min(...inks.map((ink) => exactSeen(ink, card)));
    const words = [roleInk({ palette }, palette.primary), roleInk({ palette }, palette.secondary), ...STATUSES.map((status) => solved[status].main), solved.text.primary, solved.text.secondary];
    const marks = [solved.primary.mark, solved.secondary.mark, ...STATUSES.map((status) => solved[status].border), solved.text.disabled, solved.border, solved.focus, solved.favourite];
    expect(least(words)).toBeGreaterThanOrEqual(text);
    expect(least(marks)).toBeGreaterThanOrEqual(3);
    expect(solved.belowDeclared.filter(({ ground }) => ground.startsWith('background.'))).toEqual([]);
  });

  it.each([4.5, 7].flatMap((text) => BRANDS.map(([one, other]) => ({ text, one, other }))))('carries at $text the word of a brand and of a status stated as $other', ({ text, one, other }) => {
    const input = { primary: one, secondary: one, mode: 'dark', contrast: { text } } as const;
    const stated = { primary: other, success: other };
    const native = createUiTheme({ brandPalette: solveBrandPalette(input), palette: stated });
    const web = createTheme(muiThemeOptionsFrom(native));
    const card = raisedEdgeColor(native.palette.background.paper, 1);
    for (const key of ['primary', 'success'] as const) {
      expect(native.palette[key].main).toBe(other);
      for (const ink of [native.palette[key].ink ?? other, inkFor(native, wordOf(native.palette[key])), inkFor(web, wordOf(web.palette[key]))]) {
        expect(exactSeen(ink, card)).toBeGreaterThanOrEqual(text);
      }
    }
    expect(checkThemeDefinition({ ...input, palette: stated }).filter(({ role }) => /^(primary|success)\.text$/.test(role))).toEqual([]);
  });
});

describe('the word solved is the word drawn', () => {
  const DRAWN: readonly Pair[] = [['#71FA6E', '#AD9CAB'], ...GENERATED.slice(0, 300)];

  it.each(MODES.flatMap((mode) => [4.5, 7].map((text) => ({ mode, text }))))('$mode at $text: `inkFor` keeps the ink of every role', ({ mode, text }) => {
    const walked = DRAWN.flatMap(([primary, secondary]) => {
      const solved = solveBrandPalette({ primary, secondary, mode, contrast: { text } });
      const native = createUiTheme({ brandPalette: solved });
      const web = createTheme(muiThemeOptionsFrom(native));
      const inks = [solved.primary.text, solved.secondary.text, ...STATUSES.map((status) => solved[status].main)];
      return (['primary', 'secondary', ...STATUSES] as const).flatMap((role, i) => {
        const drawn = [inkFor(native, wordOf(native.palette[role === 'error' ? 'danger' : role])), inkFor(web, wordOf(web.palette[role]))];
        // The secondary is solved for the banner too, where no word of the page stands: typed, it may read on the page already.
        const kept = role === 'secondary' ? [inks[i], secondary] : [inks[i]];
        return drawn.every((ink) => ink === drawn[0] && kept.includes(ink)) ? [] : [`${primary} ${secondary} ${role}: ${String(inks[i])} drawn ${drawn.join(' and ')}`];
      });
    });
    expect(walked).toEqual([]);
  });
});
