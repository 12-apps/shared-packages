/**
 * A ROLE'S FILL IS ALSO TEXT AND BORDER ON THE PAGE (FUT-8028).
 *
 * So a pair that misses the declared ratio moves its fill first and its ink
 * last, and no step may sink the colour into the page it is read on.
 */
import { describe, expect, it } from 'vitest';

import { roleAtRest, solidAtRest } from '../hold-contrast';
import { blend } from '../color';
import { opaqueRole } from '../palette-role';
import { augmentColor, createUiTheme, paletteRole, type UiThemeMode } from '../theme';
import { exactSeen } from './measure';

const ABSOLUTES = { white: '#fff', black: '#000' };
const DARK_INK = 'rgba(0, 0, 0, 0.87)';
const WHITE = '#fff';
const RATIOS = [3, 4.5, 7];

const STEPS = [0, 51, 102, 153, 204, 255];
const CUBE = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `rgb(${r}, ${g}, ${b})`)));

describe('the order: today\'s ink on a moved fill, then the other ink, then the best pair', () => {
  it('keeps white on a light page and darkens the fill', () => {
    expect(roleAtRest('#8B5CF6', WHITE, ABSOLUTES, 4.5, { page: '#FAFAFA', paper: '#fff' })).toEqual({ ink: WHITE, fill: 'rgb(133, 88, 236)' });
  });

  it('turns the ink on a dark page, where a fill that carries white no longer reads', () => {
    expect(roleAtRest('#8B5CF6', WHITE, ABSOLUTES, 4.5, { page: '#121212', paper: '#1E1E1E' }).ink).toBe(DARK_INK);
  });

  it('takes the better ink at the best step where neither ink serves', () => {
    // One of the two inks moves the fill away from any page, so only a ratio the dark ink cannot make gets here.
    expect(roleAtRest('#8B5CF6', WHITE, ABSOLUTES, 18, { page: '#121212', paper: '#1E1E1E' })).toEqual(solidAtRest('#8B5CF6', WHITE, ABSOLUTES, undefined, 18, ['#121212', '#1E1E1E']));
  });

  it('moves nothing that already holds', () => {
    expect(roleAtRest('#1565C0', WHITE, ABSOLUTES, 4.5, { page: '#121212', paper: '#1E1E1E' })).toEqual({ ink: WHITE, fill: '#1565C0' });
  });
});

describe('the ink of a translucent fill is chosen on what is painted', () => {
  const fill = 'rgba(21, 101, 192, 0.6)';

  it.each([
    ['light', '#FAFAFA', '#fff', DARK_INK],
    ['dark', '#121212', '#1E1E1E', WHITE],
  ])('%s: the ink that reads over the page and the paper', (_mode, page, paper, ink) => {
    expect(roleAtRest(fill, WHITE, ABSOLUTES, 4.5, { page, paper })).toEqual({ ink, fill });
    const worst = (own: string) => Math.min(...[page, paper].map((under) => exactSeen(own, blend(under, 'rgb(21, 101, 192)', 0.6))));
    expect(worst(ink)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['light', '#FAFAFA', '#fff', WHITE],
    ['dark', '#121212', '#1E1E1E', DARK_INK],
  ])('%s: made opaque, it takes the pair whose fill stands on the page', (_mode, page, paper, ink) => {
    const role = paletteRole(fill, 4.5, page, paper);
    const painted = opaqueRole({ palette: { background: { default: page, paper } }, contrast: { text: 4.5 } }, role);
    expect(painted.contrastText).toBe(ink);
    for (const shade of [painted.main, painted.hover!]) {
      expect(exactSeen(ink, shade)).toBeGreaterThanOrEqual(4.5);
      for (const ground of [page, paper]) expect(exactSeen(shade, ground)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe.each([
  ['light', '#FAFAFA'],
  ['dark', '#121212'],
] as [UiThemeMode, string][])('every seed on the %s page', (_mode, page) => {
  it.each(RATIOS)('at %s the fill never reads lower on the page than the ratio or the seed itself', (text) => {
    const sunk = CUBE.filter((seed) => {
      const { main } = paletteRole(seed, text, page, page);
      return exactSeen(main, page) < Math.min(text, exactSeen(augmentColor(seed).main, page)) - 0.001;
    });
    expect(sunk).toEqual([]);
  });
});

describe('the page is the theme\'s own background', () => {
  const seed = '#8B5CF6';

  it('a host\'s dark ground under a light mode turns the ink', () => {
    const inkOn = (ground?: string): string =>
      createUiTheme({ mode: 'light', palette: { secondary: seed, ...(ground ? { background: { default: ground } } : {}) } }).palette.secondary.contrastText;
    expect(inkOn()).toBe(WHITE);
    expect(inkOn('#121212')).toBe(DARK_INK);
  });

  it.each(['success', 'warning', 'info', 'danger'] as const)('a stated %s reads the same ground', (key) => {
    const inkOn = (ground: string): string =>
      createUiTheme({ palette: { [key]: seed, background: { default: ground } } }).palette[key].contrastText;
    expect(inkOn('#fff')).toBe(WHITE);
    expect(inkOn('#121212')).toBe(DARK_INK);
  });
});

it('the default dark brand is the seed, untouched', () => {
  const { primary, secondary } = createUiTheme({ mode: 'dark' }).palette;
  expect([primary.main, primary.contrastText, secondary.main, secondary.contrastText]).toEqual(['#818CF8', DARK_INK, '#A78BFA', DARK_INK]);
});
