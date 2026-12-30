import { setImmediate as nextTurn } from 'node:timers/promises';

import { afterEach, describe, expect, it } from 'vitest';

import { solveBrandPalette, type BrandPalette } from '../brand-palette';
import { DISC_OPACITY, NEUTRALS, PAGE_BAND, PROMO_OPACITY } from '../brand-palette.constants';
import { over, rgbToOklch } from '../brand-palette.math';
import type { UiContrastOptions } from '../contrast.core';
import { raisedEdgeColor } from '../raised-paper.core';
import { DEFAULT_BRAND } from '../theme';
import { DIGESTS } from './brand-palette.digests';
import { digestOf, flat, GENERATED, MODES, type Pair, PAIRS } from './brand-palette.pairs';
import { exactSeen } from './measure';

/** Each test here holds the thread for seconds: the runner's worker answers its host only between turns, and gives up after a minute without one. */
afterEach(() => nextTurn());

/** What a test that solves the thousand pairs is given: 12 to 31 seconds on a busy runner. */
const A_THOUSAND_PAIRS = 60_000;

const [primary, secondary] = ['#1B263B', '#F8D7A8'];

/** The lightness of a page the solver painted, against the mode's own. */
const pageMoved = ({ mode, background }: BrandPalette): number => rgbToOklch(background.default).L - NEUTRALS[mode].page[0];
/** Half a step: an eight-bit colour is never read back exactly at the lightness it was drawn at. */
const HALF_STEP = 0.0025;

describe('a palette solved from two colours (FUT-9367)', () => {
  it.each([['light', 0], ['dark', 113]] as const)('is the recorded palette to the last digit in %s mode, but for the %i pairs of a thousand whose page moved', (mode, moves) => {
    const solved = PAIRS.map(([one, other]) => solveBrandPalette({ primary: one, secondary: other, mode }));
    const differ = solved.flatMap((palette, i) => (digestOf(palette) === DIGESTS[mode].slice(i * 8, i * 8 + 8) ? [] : [i]));
    const moved = solved.flatMap((palette, i) => (Math.abs(pageMoved(palette)) > HALF_STEP ? [i] : []));
    expect(DIGESTS[mode]).toHaveLength(PAIRS.length * 8);
    expect(differ).toEqual(moved);
    expect(moved.filter((i) => i >= PAIRS.length - GENERATED.length)).toHaveLength(moves);
  }, A_THOUSAND_PAIRS);

  it('takes the package\'s own colour for one left out, each on its own', () => {
    const { primary: own, secondary: other } = DEFAULT_BRAND.light;
    const whole = solveBrandPalette({ mode: 'light' });
    expect([whole.primary.main, whole.secondary.main]).toEqual([own.toUpperCase(), other.toUpperCase()]);
    expect(solveBrandPalette({ primary: null, secondary: '', mode: 'light' })).toEqual(whole);
    expect(solveBrandPalette({ primary, mode: 'light' }).secondary.main).toBe(whole.secondary.main);
  });

  it('writes a short hex long and in upper case, and refuses what is no hex colour', () => {
    expect(solveBrandPalette({ primary: '#1af', secondary, mode: 'dark' }).primary.main).toBe('#11AAFF');
    for (const wrong of ['teal', 'rgb(1, 2, 3)', '#12345', '#11223344', '1b263b', ' #1b263b']) {
      expect(() => solveBrandPalette({ primary: wrong, mode: 'light' })).toThrow(RangeError);
      expect(() => solveBrandPalette({ secondary: wrong, mode: 'light' })).toThrow('secondary');
    }
    expect(() => solveBrandPalette({ mode: 'sepia' as 'light' })).toThrow(RangeError);
  });

  it('gives the same answer twice', () => {
    expect(solveBrandPalette({ primary, secondary, mode: 'dark' })).toEqual(solveBrandPalette({ primary, secondary, mode: 'dark' }));
  });
});

type Asked = readonly [ink: string, number: number, grounds: readonly string[]];

/** The ticket's own table, written out here: what each ink is held at, and on what. The solver's list is not read. */
const askedAt = (text: number, nonText: number, brand: number): Asked[] => {
  const plain = ['background.default', 'background.paper', 'raised paper'];
  const fills = (role: string): string[] => [`${role}.main`, `${role}.dark`, `${role}.light`];
  const row = ['action.selected', 'action.hover'];
  return [
    ...['primary', 'secondary'].flatMap((role): Asked[] => [
      [`${role}.contrastText`, brand, fills(role)],
      [`${role}.text`, text, plain],
      [`${role}.mark`, nonText, plain],
      [`${role}.selectedText`, text, row],
      [`${role}.selectedMark`, nonText, row],
      [`${role}.washInk`, text, [`${role}.wash`]],
    ]),
    ...['success', 'warning', 'error', 'info'].flatMap((role): Asked[] => [
      [`${role}.contrastText`, text, fills(role)],
      [`${role}.main`, text, [...plain, `${role}.ground`]],
      [`${role}.border`, nonText, plain],
    ]),
    ['secondary.text', text, ['secondary.bannerWash']],
    ['text.primary', Math.max(7, text), [...plain, 'action.hover', 'secondary.bannerWash']],
    ['text.secondary', text + 0.1, [...plain, ...row, 'action.focus', 'secondary.bannerWash']],
    ['text.disabled', nonText + 0.05, plain],
    ['border', nonText + 0.05, plain],
    ['focus', nonText, plain],
    ['favourite', nonText, [...plain, 'favouriteWash', 'disc black', 'disc white']],
    ['selectedPillBorder', nonText, ['primary.main']],
    ['promo.ink', text, ['promo.fill', 'promo black', 'promo white']],
    ...['band', 'shelf'].flatMap((tint): Asked[] => [
      [`${tint}.text`, text + 0.1, [`${tint}.ground`]],
      [`${tint}.muted`, text + 0.1, [`${tint}.ground`]],
      [`${tint}.mark`, nonText, [`${tint}.ground`]],
    ]),
    ['common.black', text, ['grey.50', 'grey.100', 'grey.200', 'grey.300', 'grey.400']],
    ['common.white', text, ['grey.600', 'grey.700', 'grey.800', 'grey.900']],
  ];
};

const [BLACK, WHITE] = ['#000000', '#FFFFFF'];

/** The paper a card shows: by night MUI lays its white over it at elevation 1. */
const cardOf = ({ mode, background }: BrandPalette): string => (mode === 'dark' ? raisedEdgeColor(background.paper, 1) : background.paper);

/** Every colour by its path, with what lies over a photograph as it shows on a black one and on a white one. */
const seenIn = (palette: BrandPalette): Map<string, string> =>
  new Map([
    ['raised paper', cardOf(palette)] as const,
    ...flat(palette).map(([path, value]) => [path, String(value)] as const),
    ['disc black', over(palette.background.paper, BLACK, DISC_OPACITY)],
    ['disc white', over(palette.background.paper, WHITE, DISC_OPACITY)],
    ['promo black', over(palette.promo.fill, BLACK, PROMO_OPACITY)],
    ['promo white', over(palette.promo.fill, WHITE, PROMO_OPACITY)],
  ]);

/** The pairs of the table under their number as this file measures them: `ink ratio`. */
const missesOf = (palette: BrandPalette, asked: readonly Asked[]): string[] => {
  const seen = seenIn(palette);
  return asked.flatMap(([ink, number, grounds]) => {
    const colour = seen.get(ink) ?? '';
    const read = grounds.map((ground) => exactSeen(colour, seen.get(ground) ?? ''));
    return read.filter((ratio) => ratio < number).map((ratio) => `${ink.replace(/^(success|warning|error|info)\.main$/, '$1.text')} ${ratio.toFixed(6)}`);
  }).sort();
};

const SETTINGS = MODES.flatMap((mode) => [3, 4.5, 7].flatMap((text) => [undefined, 3].map((brand) => ({ mode, text, brand }))));

describe('for any two colours, at any declared contrast', () => {
  it.each(SETTINGS)('$mode at text $text and brand $brand: the brands as typed, and every pair at its number or told', ({ mode, text, brand }) => {
    const contrast: UiContrastOptions = { text, nonText: 3, ...(brand === undefined ? {} : { brand }) };
    const asked = askedAt(text, 3, brand ?? text);
    const [least, most] = PAGE_BAND[mode];
    const faults = GENERATED.flatMap(([one, other]) => {
      const palette = solveBrandPalette({ primary: one, secondary: other, mode, contrast });
      const { L } = rgbToOklch(palette.background.default);
      const plain = Object.values(palette.background);
      const reads = (ink: string): boolean => plain.every((ground) => exactSeen(ink, ground) >= 3);
      const told = palette.belowDeclared.map(({ role, ratio }) => `${role} ${ratio.toFixed(6)}`).sort();
      return [
        [palette.primary.main, palette.secondary.main].join() === [one, other].join() ? '' : 'main moved',
        String(told) === String(missesOf(palette, asked)) ? '' : `told ${String(told)}, measured ${String(missesOf(palette, asked))}`,
        L >= least - HALF_STEP && L <= most + HALF_STEP ? '' : `page at ${L}`,
        ...[palette.primary, palette.secondary].map(({ main, outline }) =>
          (reads(main) ? outline === null : outline !== null && reads(outline)) ? '' : `outline ${String(outline)} of ${main}`),
      ].flatMap((fault) => (fault ? [`${one} ${other}: ${fault}`] : []));
    });
    expect({ count: faults.length, first: faults.slice(0, 3) }).toEqual({ count: 0, first: [] });
  }, A_THOUSAND_PAIRS);

  it.each(MODES.flatMap((mode) => [4.5, 7].map((text) => ({ mode, text }))))('$mode at $text: the ink of a wash reads its number on the wash as painted, never told short', ({ mode, text }) => {
    const brands: Pair[] = [['#1D4ED8', '#0F766E'], ...GENERATED.filter((_, at) => at % 4 === 0)];
    const under = brands.flatMap(([primary, secondary]) => {
      const palette = solveBrandPalette({ primary, secondary, mode, contrast: { text } });
      return [palette.primary, palette.secondary].filter(({ wash, washInk }) => !/^#[0-9A-F]{6}$/i.test(wash) || exactSeen(washInk, wash) < text)
        .map(({ main, wash, washInk }) => `${main}: ${washInk} on ${wash}`);
    });
    expect(under).toEqual([]);
  }, A_THOUSAND_PAIRS);

  it('still hovers a fill no ink reaches its number on, never under what the fill itself reads', () => {
    const { primary } = solveBrandPalette({ primary: '#808080', mode: 'light', contrast: { text: 7 } });
    const own = exactSeen(primary.contrastText, primary.main);
    expect(own).toBeLessThan(7);
    expect(primary.light).not.toBe(primary.main);
    expect(exactSeen(primary.contrastText, primary.light)).toBeGreaterThanOrEqual(own);
  });

  it.each([['light', 16], ['dark', 14]] as const)('raises the body ink with a `text` over its own 7 in %s mode', (mode, asked) => {
    const { text, action } = solveBrandPalette({ mode, contrast: { text: asked } });
    expect(exactSeen(text.primary, action.hover)).toBeGreaterThanOrEqual(asked);
  });

  it('asks 4.5 and 3 where no contrast is declared, and `brand` as `text`', () => {
    const { contrast } = solveBrandPalette({ mode: 'light' });
    expect(contrast).toMatchObject({ text: 4.5, nonText: 3, brand: 4.5 });
    expect(solveBrandPalette({ mode: 'light', contrast: { text: 6 } }).contrast.brand).toBe(6);
  });
});
