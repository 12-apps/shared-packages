/**
 * WHOSE WORD THE INK IS (FUT-8028). An ink the host states is kept and the fill moves under it; the package's own
 * default ink gives way, unless a shift of the fill that nobody sees keeps it. The two are told apart by an argument, never by their colours.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { inFormOf } from '../color';
import { heldStops } from '../pair';
import { augmentColor, paletteRole, solidRole, stopsOf } from '../palette-role';
import { channelShift, exactSeen, lightnessSteps } from './measure';

const DARK_INK = 'rgba(0, 0, 0, 0.87)';
const PAGES = { light: '#ffffff', dark: '#0F172A' } as const;
const WHITE = { contrastText: '#fff', inkStated: true };
const AA = { text: 4.5, nonText: 3 };

const roleOf = (main: string, contrastText: string, page: string, typedBy: 'host' | 'package' = 'host') => paletteRole({ main, contrastText }, AA, page, page, typedBy);

describe('an ink the host states', () => {
  it.each([
    ['#7ED957', '#fff', '#3d861e'],
    ['#ed6c02', '#fff', '#c15802'],
    ['#1565C0', '#000', '#1873db'],
    ['#1565C0', '#FFE08A', '#1564be'],
  ])('%s under %s moves to %s, and the ink stays', (seed, ink, main) => {
    expect(roleOf(seed, ink, '#fff')).toMatchObject({ main, contrastText: ink });
    expect(exactSeen(ink, main)).toBeGreaterThanOrEqual(4.5);
  });

  const SEEDS = ['#7ED957', '#1565C0', '#ED6C02', '#808080', '#EC4899', '#112233', '#ffffff', '#0E9F6E'];
  const cases = SEEDS.flatMap((seed) => ['#fff', '#000'].flatMap((ink) => (['light', 'dark'] as const).map((mode) => ({ seed, ink, mode }))));

  it.each(cases)('$seed under $ink on the $mode page: the first lightness that holds, and another ink only where none does', ({ seed, ink, mode }) => {
    const page = PAGES[mode];
    // As text and border on its page the fill reads no less than it did, up to the number for text.
    const stand = Math.max(3, Math.min(4.5, exactSeen(seed, page)));
    const holds = (shade: string): boolean => exactSeen(ink, shade) >= 4.5 && exactSeen(shade, page) >= stand;
    const { lighter, darker } = lightnessSteps(seed);
    const first = holds(seed) ? [seed] : [lighter.find(holds), darker.find(holds)].filter((shade) => shade !== undefined);
    const { main, contrastText } = roleOf(seed, ink, page);
    expect(contrastText === ink).toBe(first.length > 0);
    if (contrastText === ink) expect(Math.min(...first.map((shade) => channelShift(shade, main)))).toBeLessThanOrEqual(1);
    else expect(exactSeen(contrastText, main)).toBeGreaterThanOrEqual(4.5);
  });

  it('is one a host states over a role calculated already, too', () => {
    const calculated = paletteRole('#7ED957', AA, '#fff', '#fff', 'host');
    expect(calculated.contrastText).toBe(DARK_INK);
    const spread = paletteRole({ ...calculated, contrastText: '#fff' }, AA, '#fff', '#fff', 'host');
    expect(spread).toMatchObject({ main: '#3d861e', contrastText: '#fff' });
    const theme = createTheme({ contrast: AA, palette: { background: { default: '#fff', paper: '#fff' } } });
    expect(solidRole(theme, { ...calculated, contrastText: '#fff' })).toMatchObject({ main: '#3d861e', contrastText: '#fff' });
  });

  it('is remembered by the role, for the other grounds it is drawn on', () => {
    const [host, own] = (['host', 'package'] as const).map((typedBy) => roleOf('#1565C0', '#000', '#fff', typedBy));
    expect([host?.declared?.inkStated, own?.declared?.inkStated]).toEqual([true, false]);
    const dark = createTheme({ contrast: AA, palette: { background: { default: '#0F172A', paper: '#0F172A' } } });
    expect(solidRole(dark, host as NonNullable<typeof host>).contrastText).toBe('#000');
  });

  it('holds every stop of a gradient, where nobody stated it the nearer ink does', () => {
    const stops = ['#7ED957', '#FDE68A'];
    const stated = heldStops(stops, WHITE, ['#fff'], AA);
    expect(stated.ink).toBe('#fff');
    for (const fill of stated.fills) expect(exactSeen('#fff', fill)).toBeGreaterThanOrEqual(4.5);
    expect(heldStops(stops, { ...WHITE, inkStated: false }, ['#fff'], AA).ink).toBe(DARK_INK);
    const page = createTheme({ contrast: AA, palette: { background: { default: '#fff', paper: '#fff' } } });
    expect(stopsOf(page, stops, WHITE)).toEqual(stated);
  });
});

describe('an ink that is not the host\'s word', () => {
  it.each(['#ed6c02', '#0288d1'])('the package\'s white on %s gives way, and the fill stays', (main) => {
    expect(roleOf(main, '#fff', '#fff', 'package')).toMatchObject({ main, contrastText: DARK_INK });
    expect(roleOf(main, '#fff', '#fff', 'host').contrastText).toBe('#fff');
  });

  it('one derived from the fill is not stated, whoever typed the seed', () => {
    for (const typedBy of ['host', 'package'] as const) expect(paletteRole('#7ED957', AA, '#fff', '#fff', typedBy).declared?.inkStated).toBe(false);
  });

  it('is tried first all the same: it wins where nobody sees the fill move', () => {
    expect(roleOf('#1565C0', '#FFE08A', '#fff', 'package')).toMatchObject({ main: '#1564be', contrastText: '#FFE08A' });
  });
});

describe('the smallest step (FUT-8028)', () => {
  it.each([
    ['#6366F1', 4.5, '#6265f1'],
    ['#6366F1', 7, '#363aed'],
    ['#8B5CF6', 4.5, '#8655f6'],
    ['#8B5CF6', 7, '#601ff3'],
  ])('%s at %s is %s: its hue and saturation kept', (seed, text, main) => {
    const role = paletteRole({ main: seed, contrastText: '#fff' }, { text }, '#fff', '#fff', 'host');
    expect(role).toMatchObject({ main, contrastText: '#fff' });
    const { darker } = lightnessSteps(seed);
    expect(inFormOf(seed, darker.find((shade) => exactSeen('#fff', shade) >= text) ?? '')).toBe(main);
  });

  it('keeps an `hsl()` seed in its form, hue and saturation as typed', () => {
    const { main, contrastText } = paletteRole({ main: 'hsl(239, 84%, 67%)', contrastText: '#fff' }, { text: 7 }, '#fff', '#fff', 'host');
    expect(main).toMatch(/^hsl\(239, 84%, 5\d(\.\d+)?%\)$/);
    expect(exactSeen(contrastText, main)).toBeGreaterThanOrEqual(7);
  });
});

it('the ratio for large text decides the ink a seed is given', () => {
  expect(augmentColor('#808000', { large: 3 }).contrastText).toBe('#fff');
  expect(paletteRole('#808000', { text: 3, large: 4.5 }, '#fff', '#fff', 'host').contrastText).toBe(DARK_INK);
});
