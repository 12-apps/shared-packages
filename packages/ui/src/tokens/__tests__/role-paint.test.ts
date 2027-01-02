/** `../role-paint` (FUT-8240), on the `UiTheme` both renderers read: a solved token is returned as it is, an unsolved role is painted as before. */
import { getOverlayAlpha } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { solveBrandPalette } from '../brand-palette';
import { alpha, blend, getContrastRatio } from '../color';
import { resolveContrast } from '../contrast.core';
import {
  pressedGround,
  roleBannerLine,
  roleBannerWash,
  roleDial,
  roleEdge,
  roleGradient,
  roleHalo,
  roleLine,
  roleMark,
  rolePressedWash,
  roleSelectedMark,
  roleSelectedWord,
  roleTyped,
  roleWash,
  roleWashWord,
  roleWord,
  roleWordOnWash,
  roleWordOver,
} from '../role-paint';
import { DIALOG_LIFT, dialogPaper } from '../dialog-paper';
import { paintedOver } from '../hold-contrast';
import { createUiTheme } from '../theme';
import { channelShift, exactSeen } from './measure';

const SEEDS = ['#6366F1', '#F8D7A8', '#1B263B', '#00C853'];
const BRANDS = ['primary', 'secondary'] as const;
const STATUSES = ['success', 'warning', 'danger', 'info'] as const;
const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ mode, text, primary }))));

describe('a tint under a press', () => {
  const step = { rest: 0.14, pressed: 0.22 };

  it.each(CASES)('moves from the one tint a solved role states: $primary, $mode, text at $text', ({ mode, text, primary }) => {
    const { palette } = createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }) });
    for (const name of [...BRANDS, ...STATUSES]) {
      const role = palette[name];
      const moved = exactSeen(rolePressedWash(role, step), roleWash(role, step.rest));
      expect(moved, name).toBeGreaterThanOrEqual(1.05);
      expect(moved, name).toBeLessThanOrEqual(1.4);
    }
  });

  it('is the stronger share of the main of a role that states no tint', () => {
    const { primary } = createUiTheme({ palette: { primary: '#6366F1' } }).palette;
    expect(rolePressedWash(primary, step)).toBe(alpha(primary.main, 0.22));
  });

  it('lands where a translucent ink of the first share, painted again at the second, lands', () => {
    const over = (share: number): string => blend('#ffffff', '#000000', share);
    expect(channelShift(pressedGround(over(0.14), '#000000', step), over(0.22))).toBeLessThanOrEqual(1);
  });
});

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

  describe.each(CASES)('a gradient and a halo: $primary, $mode, text at $text', ({ mode, text, primary }) => {
    const solved = createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }) });
    const unsolved = createUiTheme({ mode, contrast: { text }, palette: { primary } });

    it('holds the word over every stop of a tinted gradient, on the page and the card', () => {
      // The strongest tint a field paints (`INPUT_GRADIENT.fill.focused`).
      for (const theme of [solved, unsolved]) {
        const { background, primary: from, secondary: to, text: words } = theme.palette;
        const stops = [roleWash(from, 0.2), roleWash(to, 0.2)];
        expect(roleGradient(135, ...stops)).toBe(`linear-gradient(135deg, ${stops[0]}, ${stops[1]})`);
        for (const ground of paintedOver(stops, [background.paper, background.default])) {
          const [word] = paintedOver([words.primary], [ground]);
          expect(exactSeen(word as string, ground)).toBeGreaterThanOrEqual(text);
        }
      }
    });

    it('fills a dial up to its share of the turn and leaves the rest in the other colour', () => {
      const [fill, rest] = [roleMark(solved, solved.palette.primary), solved.palette.background.paper];
      expect(roleDial(50, fill, rest)).toBe(`conic-gradient(${fill} 0deg 180deg, ${rest} 180deg 360deg)`);
    });

    it('draws the halo in the mark of a solved role, and in the main of an unsolved one', () => {
      const { mark } = solved.palette.primary;
      expect(roleHalo(solved.palette.primary, 0.3)).toBe(alpha(mark as string, 0.3));
      expect(roleHalo(unsolved.palette.primary, 0.3)).toBe(alpha(unsolved.palette.primary.main, 0.3));
      // What the focused control draws beside it is the line that marks focus.
      for (const theme of [solved, unsolved]) {
        for (const ground of [theme.palette.background.paper, theme.palette.background.default]) {
          expect(exactSeen(roleMark(theme, theme.palette.primary), ground)).toBeGreaterThanOrEqual(3);
        }
      }
    });
  });

  describe.each(CASES)('a word over a lifted paper: $primary, $mode, text at $text', ({ mode, text, primary }) => {
    const solved = createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }) });
    const unsolved = createUiTheme({ mode, contrast: { text }, palette: { primary } });

    it('holds the word on its own tint, over the page and the card, and keeps a solved one', () => {
      for (const theme of [solved, unsolved]) {
        const { background } = theme.palette;
        for (const name of [...BRANDS, ...STATUSES]) {
          const role = theme.palette[name];
          const word = roleWordOnWash(theme, role, 0.1);
          if (theme === solved) expect(word).toBe(roleWashWord(role));
          for (const ground of paintedOver([roleWash(role, 0.1)], [background.paper, background.default])) {
            expect(exactSeen(word, ground)).toBeGreaterThanOrEqual(text);
          }
        }
      }
    });

    it('keeps an ink that reads there, and moves the others until they do', () => {
      for (const theme of [solved, unsolved]) {
        const ground = dialogPaper(theme);
        for (const name of [...BRANDS, ...STATUSES]) {
          const role = theme.palette[name];
          const word = roleWordOver(theme, role, ground);
          expect(exactSeen(word, ground)).toBeGreaterThanOrEqual(text);
          if (getContrastRatio(roleWord(role), ground) >= text + 0.01) expect(word).toBe(roleWord(role));
        }
      }
    });
  });

  it('lifts a dark dialog by what MUI lays over it, and a light one by nothing', () => {
    expect(DIALOG_LIFT).toBe(Number(getOverlayAlpha(24)));
    const { palette } = createUiTheme();
    expect(dialogPaper({ palette, mode: 'light' })).toBe(palette.background.paper);
    expect(dialogPaper({ palette: { mode: 'dark', background: { paper: 'var(--paper)' } } })).toBe('var(--paper)');
  });

  it.each(CASES)('takes the solved ground, and else what the caller painted there: $primary, $mode, text at $text', ({ mode, text, primary }) => {
    const contrast = { text };
    const solved = createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast }) });
    const unsolved = createUiTheme({ mode, contrast, palette: { primary } });
    const { nonText } = resolveContrast(solved.contrast);
    for (const name of STATUSES) {
      const role = solved.palette[name];
      const disc = roleBannerWash(role, 1, role.light);
      expect(disc).toBe(role.ground);
      expect(roleBannerWash(unsolved.palette[name], 1, unsolved.palette[name].light)).toBe(unsolved.palette[name].light);
      // A glyph and its disc, whole and faded together over the page and the card, as `ErrorState` draws them.
      for (const under of [solved.palette.background.default, solved.palette.background.paper]) {
        for (const share of [1, 0.9]) {
          const [glyph, ground] = [roleMark(solved, role), disc].map((color) => blend(under, color, share)) as [string, string];
          expect(getContrastRatio(glyph, ground)).toBeGreaterThanOrEqual(nonText);
        }
      }
    }
  });

  it('keeps the main of a role that states nothing else, and of one no ratio can be read from', () => {
    const { palette } = createUiTheme();
    const theme = { palette };
    expect([roleWord({ main: '#eeeeee' }), roleMark(theme, { main: '#eeeeee' })]).toEqual(['#eeeeee', '#eeeeee']);
    expect(roleMark(theme, { main: 'var(--brand)', ink: '#000000' })).toBe('var(--brand)');
  });

  it.each(['var(--brand)', 'color(display-p3 0.4 0.4 0.9)'])('paints a share of %s, which no ratio can be read from, by the browser', (main) => {
    const role = { main };
    const shares = {
      wash: roleWash(role, 0.25),
      pressed: rolePressedWash(role, { rest: 0.1, pressed: 0.25 }),
      bannerWash: roleBannerWash(role, 0.25),
      bannerLine: roleBannerLine(role, 0.25),
      edge: roleEdge({ palette: createUiTheme().palette }, role, 0.25),
      typed: roleTyped(role, 0.25),
      halo: roleHalo(role, 0.25),
    };
    for (const [part, painted] of Object.entries(shares)) expect(painted, part).toBe(`color-mix(in srgb, ${main} 25%, transparent)`);
  });

  it('leaves behind the colours of a main the host has since replaced', () => {
    const theme = createUiTheme({ brandPalette: solveBrandPalette({ primary: '#6366F1', mode: 'light' }) });
    const role = { ...theme.palette.primary, main: '#123456' };
    expect([roleWord(role), roleMark(theme, role), roleWash(role, 0.08)]).toEqual(['#123456', '#123456', alpha('#123456', 0.08)]);
  });
});
