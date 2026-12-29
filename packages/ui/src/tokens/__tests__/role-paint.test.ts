/** `../role-paint` (FUT-8240), on the `UiTheme` both renderers read: a solved token is returned as it is, an unsolved role is painted as before. */
import { describe, expect, it } from 'vitest';

import { solveBrandPalette } from '../brand-palette';
import { alpha, getContrastRatio } from '../color';
import {
  roleBannerLine,
  roleBannerWash,
  roleLine,
  roleMark,
  roleSelectedMark,
  roleSelectedWord,
  roleWash,
  roleWashWord,
  roleWord,
} from '../role-paint';
import { createUiTheme } from '../theme';

const SEEDS = ['#6366F1', '#F8D7A8', '#1B263B', '#00C853'];
const BRANDS = ['primary', 'secondary'] as const;
const STATUSES = ['success', 'warning', 'danger', 'info'] as const;
const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ mode, text, primary }))));

describe('what a role is painted as', () => {
  describe.each(CASES)('$primary, $mode, text at $text', ({ mode, text, primary }) => {
    const contrast = { text };

    it('returns every colour of a solved role as it is', () => {
      const brandPalette = solveBrandPalette({ primary, mode, contrast });
      const theme = createUiTheme({ brandPalette });
      for (const name of BRANDS) {
        const role = theme.palette[name];
        const own = brandPalette[name];
        expect([roleWord(role), roleMark(theme, role), roleLine(theme, role)]).toEqual([own.text, own.mark, own.mark]);
        expect([roleSelectedWord(role), roleSelectedMark(theme, role)]).toEqual([own.selectedText, own.selectedMark]);
        expect([roleWash(role, 0.5), roleWashWord(role)]).toEqual([own.wash, own.washInk]);
        expect([roleBannerWash(role, 0.5), roleBannerLine(role, 0.5)]).toEqual([own.bannerWash, own.bannerBorder]);
      }
      for (const name of STATUSES) {
        const role = theme.palette[name];
        const own = brandPalette[name === 'danger' ? 'error' : name];
        expect([roleWord(role), roleMark(theme, role), roleWashWord(role), roleSelectedWord(role)]).toEqual(Array(4).fill(own.main));
        expect([roleLine(theme, role), roleBannerLine(role, 0.5)]).toEqual([own.border, own.border]);
        expect([roleWash(role, 0.5), roleBannerWash(role, 0.5)]).toEqual([own.ground, own.ground]);
      }
    });

    it('paints an unsolved role as before, and its ink where that mark is unreadable', () => {
      const theme = createUiTheme({ mode, contrast, palette: { primary } });
      const { background } = theme.palette;
      for (const name of [...BRANDS, ...STATUSES]) {
        const role = theme.palette[name];
        const reads = [background.default, background.paper].every((ground) => getContrastRatio(role.main, ground) >= 3);
        const mark = reads ? role.main : role.ink;
        expect(role.ink).toBeDefined();
        expect([roleWord(role), roleWashWord(role), roleSelectedWord(role)]).toEqual([role.ink, role.ink, role.ink]);
        expect([roleMark(theme, role), roleLine(theme, role), roleSelectedMark(theme, role)]).toEqual([mark, mark, mark]);
        for (const tint of [roleWash, roleBannerWash, roleBannerLine]) expect(tint(role, 0.08)).toBe(alpha(role.main, 0.08));
      }
    });
  });

  it('keeps the main of a role that states nothing else, and of one no ratio can be read from', () => {
    const { palette } = createUiTheme();
    const theme = { palette };
    expect([roleWord({ main: '#eeeeee' }), roleMark(theme, { main: '#eeeeee' })]).toEqual(['#eeeeee', '#eeeeee']);
    expect(roleMark(theme, { main: 'var(--brand)', ink: '#000000' })).toBe('var(--brand)');
  });

  it('leaves behind the colours of a main the host has since replaced', () => {
    const theme = createUiTheme({ brandPalette: solveBrandPalette({ primary: '#6366F1', mode: 'light' }) });
    const role = { ...theme.palette.primary, main: '#123456' };
    expect([roleWord(role), roleMark(theme, role), roleWash(role, 0.08)]).toEqual(['#123456', '#123456', alpha('#123456', 0.08)]);
  });
});
