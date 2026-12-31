import { describe, expect, it } from 'vitest';

import { alpha, blend, decomposeColor, getContrastRatio } from '../color';
import { alertNotice, bannerNotice, labelOnNotice, NOTICE, type Notice, type NoticeState, solidOnNotice, sonnerNotice, toastNotice } from '../notice';
import { paintedBy } from '../page-around';
import { createUiTheme, type UiTheme } from '../theme';

/**
 * EVERY WORD AND MARK OF A NOTICE READS AT THE NUMBER THE THEME DECLARES (FUT-8233).
 *
 * The grounds are laid here, layer by layer, from what the notice says it paints, and never asked of the
 * library's own list of them, or the two would agree on a mistake. Where no ink at all makes the number on a
 * ground (a mid blue under a declared 7), the ink must make what the better of black and white does.
 */

const STATES = ['rest', 'hover', 'press'] as const;
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const BRANDS = { default: undefined, pale: '#FDE68A', dark: '#1E3A8A' } as const;
const WHITE = '#ffffff';
const BLACK = '#000000';

const over = (under: string, layer: string): string => {
  const [r, g, b, a = 1] = decomposeColor(layer).values;
  return blend(under, `rgb(${r}, ${g}, ${b})`, a);
};

/** The least `ink` makes on `grounds`. */
const reads = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => getContrastRatio(over(ground, ink), ground)));
const best = (grounds: readonly string[]): number => Math.max(reads(BLACK, grounds), reads(WHITE, grounds));

interface Case {
  name: string;
  notice: Notice;
  /** What lies around the notice. */
  around: readonly string[];
  /** The layers that come and go over the ground. */
  overlays?: readonly string[];
  halo?: string;
}

/** Every colour that may lie under the words in `state`: along the sweep, with and without each layer. */
const groundsOf = ({ notice, around, overlays = [] }: Case, state: NoticeState): string[] => {
  const [from, to] = notice.sweep ?? [];
  const bare = from && to ? Array.from({ length: 9 }, (_, i) => blend(from, to, i / 8)) : around.map((ground) => over(ground, notice.ground));
  const tinted = state === 'rest' ? bare : bare.map((ground) => over(ground, notice.shade[state]));
  return overlays.reduce<string[]>((under, layer) => [...under, ...under.map((ground) => over(ground, layer))], tinted);
};

const TOLERANCE = 0.03;

/** What does not read, named; nothing when all of it does. */
const low = (one: Case, text: number): string[] =>
  STATES.flatMap((state) => {
    const grounds = groundsOf(one, state);
    const { word, quiet, mark, close, control } = one.notice.inks[state];
    const marked = one.halo ? [...grounds, ...grounds.map((ground) => over(ground, one.halo as string))] : grounds;
    const pressed = [...grounds, ...grounds.map((ground) => over(ground, one.notice.controlWash))];
    const asked: [string, string, readonly string[], number][] = [
      ['word', word, marked, text],
      ['quiet', quiet, marked, text],
      ['mark', mark, marked, 3],
      ['close', close, grounds, 3],
      ['control', control, pressed, text],
    ];
    return asked
      .filter(([, ink, on, least]) => reads(ink, on) < Math.min(least, best(on)) - TOLERANCE)
      .map(([part, ink, on, least]) => `${one.name} ${state} ${part}: ${ink} reads ${reads(ink, on).toFixed(2)} of ${least}`);
  });

const casesOf = (theme: UiTheme, around: readonly string[]): Case[] =>
  ROLES.flatMap((name) => {
    const role = theme.palette[name];
    const alerts = ['info', 'glass', 'gradient'].flatMap((variant) =>
      [false, true].flatMap((glow) =>
        [false, true].map((pulse): Case => {
          const notice = alertNotice(theme, { variant, role, glow, pulse });
          const sheen = variant === 'gradient' ? [notice.shimmer] : [];
          return { name: `alert ${variant} ${name} glow ${glow} pulse ${pulse}`, notice, around, overlays: [...sheen, ...(pulse ? [notice.pulse] : [])] };
        }),
      ),
    );
    const banners = [false, true].map((glass): Case => ({ name: `banner ${name} glass ${glass}`, notice: bannerNotice(theme, role, glass), around, halo: alpha(role.main, NOTICE.control) }));
    const toasts = ([false, 'blurred', 'opaque'] as const).map((glass): Case => ({ name: `toast ${name} glass ${glass}`, notice: toastNotice(theme, role, glass), around }));
    const sonner = (['default', 'glass', 'minimal', 'opaqueGlass'] as const).map((variant): Case => ({ name: `sonner ${name} ${variant}`, notice: sonnerNotice(theme, variant, role), around }));
    return [...alerts, ...banners, ...toasts, ...sonner];
  });

const themeOf = (mode: 'light' | 'dark', brand: string | undefined, text: number): UiTheme =>
  createUiTheme({ mode, contrast: { text }, ...(brand && { palette: { primary: brand } }) });

describe.each(['light', 'dark'] as const)('a notice on a %s theme', (mode) => {
  describe.each([4.5, 7])('that declares %s', (text) => {
    it.each(Object.entries(BRANDS))('reads in every variant, colour and state on the page, the %s brand', (_name, brand) => {
      const theme = themeOf(mode, brand, text);
      const { paper, default: page } = theme.palette.background;
      expect(casesOf(theme, [paper, page]).flatMap((one) => low(one, text))).toEqual([]);
    });

    it.each(Object.entries(BRANDS))('reads on a Box filled with the %s brand', (_name, brand) => {
      const page = themeOf(mode, brand, text);
      const fill = page.palette.primary.main;
      const theme = paintedBy(page, { own: [fill] });
      expect(casesOf(theme, [fill]).flatMap((one) => low(one, text))).toEqual([]);
    });
  });
});

describe('what a caller puts on a notice', () => {
  it('names every colour under it, so a label there is calculated on them all', () => {
    const theme = themeOf('light', undefined, 4.5);
    const notice = alertNotice(theme, { variant: 'warning', role: theme.palette.warning, pulse: true });
    const all = (['rest', 'hover', 'press'] as const).flatMap((state) => groundsOf({ name: 'stands', notice, around: [], overlays: [notice.pulse] }, state));
    const { warning } = theme.palette;
    const { ink, wash } = labelOnNotice(theme, warning.main, notice);
    expect(reads(ink, [notice.ground, ...all.map((ground) => over(ground, wash))])).toBeGreaterThanOrEqual(4.5 - TOLERANCE);
  });

  it('names the ones at rest apart, for a renderer that lays no shade', () => {
    const theme = themeOf('light', undefined, 4.5);
    const notice = alertNotice(theme, { variant: 'info', role: theme.palette.info });
    expect(notice.standsAtRest).toEqual([notice.ground]);
    expect(notice.stands.length).toBeGreaterThan(notice.standsAtRest.length);
  });

  it.each([4.5, 7])('holds a solid button at %s on its fill and on its hover', (text) => {
    const theme = themeOf('light', undefined, text);
    for (const role of ['info', 'success', 'warning', 'danger'] as const) {
      const { fill, ink, hover } = solidOnNotice(theme, theme.palette[role]);
      for (const ground of [fill, hover]) expect(reads(ink, [ground])).toBeGreaterThanOrEqual(Math.min(text, best([fill]), best([hover])) - TOLERANCE);
    }
  });
});

describe('an ink that already reads', () => {
  it("is the theme's own, in every state, and the ring takes the hue", () => {
    const theme = createUiTheme();
    const { inks, ring, ground } = alertNotice(theme, { variant: 'info', role: theme.palette.info });
    expect(inks.hover.word).toBe(inks.rest.word);
    expect(inks.press.word).toBe(inks.rest.word);
    expect(getContrastRatio(inks.rest.word, ground)).toBeGreaterThan(7);
    expect(ring).toBe(theme.palette.info.main);
  });

  it('is calculated once per theme', () => {
    const theme = createUiTheme();
    const ask = () => toastNotice(theme, theme.palette.success);
    expect(ask()).toBe(ask());
  });
});
