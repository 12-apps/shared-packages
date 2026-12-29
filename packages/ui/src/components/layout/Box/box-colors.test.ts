import { describe, expect, it } from 'vitest';

import { background, borderColorOf, contentTheme, wordsAsTyped } from './box-colors';
import { alpha, blend, getContrastRatio } from '../../../tokens/color';
import { laidOver } from '../../../tokens/hold-contrast';
import { carryFill, isAsTyped, surfaceAround, type SurfaceKeys } from '../../../tokens/page-around';
import { SOFT_SIGNAL_OPACITY } from '../../../tokens/surfaces.core';
import { createUiTheme } from '../../../tokens/theme';

/** The colours FUT-9157 adds to the one resolver both renderers draw from, per scheme. */
describe.each(['light', 'dark'] as const)('box-colors: soft grounds and edge roles (%s)', (mode) => {
  const theme = createUiTheme({ mode });
  const { palette } = theme;

  it.each([
    ['soft-success', 'success'],
    ['soft-warning', 'warning'],
    ['soft-danger', 'danger'],
    ['soft-info', 'info'],
  ] as const)('%s is the paper blended toward the role at the soft opacity', (bg, role) => {
    expect(background(theme, bg)).toBe(blend(palette.background.paper, palette[role].main, SOFT_SIGNAL_OPACITY));
    expect(background(theme, bg, 'solid')).toBe(background(theme, bg));
  });

  it('on-sunken is the divider, with or without an alpha', () => {
    expect(borderColorOf(theme, 'on-sunken')).toBe(palette.divider);
    expect(borderColorOf(theme, 'on-sunken', 'light', 0.25)).toBe(palette.divider);
  });

  it('text-disabled is the disabled ink, at the alpha asked', () => {
    expect(borderColorOf(theme, 'text-disabled')).toBe(palette.text.disabled);
    expect(borderColorOf(theme, 'text-disabled', 'dark')).toBe(palette.text.disabled);
    expect(borderColorOf(theme, 'text-disabled', 'main', 0.5)).toBe(alpha(palette.text.disabled, 0.5));
  });

  it('leaves the colours it already drew as they were', () => {
    expect(background(theme, 'paper')).toBe(palette.background.paper);
    expect(background(theme, 'success')).toBe(palette.success.main);
    expect(borderColorOf(theme, 'divider')).toBe(palette.divider);
    expect(borderColorOf(theme, 'text-secondary')).toBe(palette.text.secondary);
  });
});

describe('box-colors: a soft ground on a paper the blend cannot read', () => {
  it('draws the paper and does not throw', () => {
    const base = createUiTheme({ mode: 'light' });
    const theme = { ...base, palette: { ...base.palette, background: { ...base.palette.background, paper: 'white' } } };
    expect(background(theme, 'soft-success')).toBe('white');
    expect(background(theme, 'paper')).toBe('white');
  });
});

describe('the theme a Box hands to its content (FUT-8230)', () => {
  const page = createUiTheme({ mode: 'light' });
  const typed = wordsAsTyped(page);

  it.each([{ bg: 'transparent' }, { bg: 'selected' }, { bg: 'hover' }, { tint: { color: 'primary', alpha: 0.1 } }] as const)('is the one around where %o lets the page show', (layer) => {
    for (const theme of [page, typed]) expect(contentTheme(theme, layer, 'rgba(0, 0, 0, 0.5)')).toBe(theme);
  });

  it('is that of the wash laid over a fill, and the one around on nothing at all', () => {
    const [fill, wash] = [wordsAsTyped(page, '#204060'), 'rgba(0, 0, 0, 0.5)'];
    for (const layer of [{ bg: 'selected' }, { bg: 'hover' }, { tint: { color: 'primary', alpha: 0.1 } }] as const) expect(contentTheme(fill, layer, wash)).toBe(wordsAsTyped(fill, wash));
    expect(contentTheme(fill, { bg: 'transparent' }, 'transparent')).toBe(fill);
    expect(contentTheme(fill, {})).toBe(fill);
  });

  it('is one theme per theme received and fill, states no ground, and is no longer as typed on a Card\'s', () => {
    expect(wordsAsTyped(page)).toBe(typed);
    const inner = wordsAsTyped(typed, '#102030');
    expect(wordsAsTyped(typed, '#102030')).toBe(inner);
    expect(inner).toEqual(wordsAsTyped(page, '#102030'));
    expect(contentTheme(page, { bg: 'primary' }, '#102030')).toBe(wordsAsTyped(page, '#102030'));
    expect(wordsAsTyped(page, '#102030')).toHaveProperty('paintedOn', { grounds: [], typedOn: [], fill: ['#102030'] });
    expect(surfaceAround(typed)).toBeUndefined();
    expect([isAsTyped(typed), isAsTyped({ ...typed, grounds: ['#ffffff'] })]).toEqual([true, false]);
  });

  it('lays a see-through fill over what lies around it: the page, or the fill of the Box outside', () => {
    const { palette } = page;
    const veil = 'rgba(0, 0, 0, 0.5)';
    const fillOf = (theme: object) => (theme as typeof typed & { paintedOn: { fill: string[] } }).paintedOn.fill;
    const onPage = fillOf(wordsAsTyped(page, veil));
    expect(onPage).toEqual([...new Set([palette.background.default, palette.background.paper].map((ground) => laidOver(ground, '#000000', 0.5)))]);
    expect(fillOf(wordsAsTyped(wordsAsTyped(page, '#204060'), veil))).toEqual([laidOver('#204060', '#000000', 0.5)]);
  });

  it('goes back to the page with what a host changed on the theme it received, and to the page itself with nothing changed', () => {
    const host = { ...typed, contrast: { text: 7 } };
    const back = contentTheme(host, { bg: 'paper' });
    expect(back.contrast).toEqual({ text: 7 });
    expect(back.palette).toBe(page.palette);
    expect(isAsTyped(back)).toBe(false);
    expect(contentTheme(host, { bg: 'paper' })).toBe(back);
    expect(contentTheme(typed, { bg: 'paper' })).toBe(page);
    expect(wordsAsTyped(host, '#102030').contrast).toEqual({ text: 7 });
  });

  it('goes on under a theme put in its place, and never over a theme that knows its own fill', () => {
    const host = createUiTheme({ mode: 'dark' });
    expect(carryFill(host, typed)).toEqual({ ...host, paintedOn: (typed as SurfaceKeys).paintedOn });
    expect(contentTheme(carryFill(host, typed), { bg: 'paper' })).toEqual({ ...host, paintedOn: undefined });
    expect(carryFill(typed, wordsAsTyped(page, '#102030'))).toBe(typed);
    for (const outer of [null, page, { ...typed, grounds: ['#ffffff'] }]) expect(carryFill(host, outer)).toBe(host);
  });
});

describe('box-colors: the solid step of a signal whose typed colour does not hold its ink (FUT-8028)', () => {
  it('paints the moved ground at `solid` and the typed colour at `main`', () => {
    const theme = createUiTheme({ mode: 'light', palette: { warning: { main: '#7a7a7a', contrastText: '#111111' } } });
    const solid = background(theme, 'warning', 'solid');
    expect(background(theme, 'warning', 'main')).toBe(theme.palette.warning.main);
    expect(solid).not.toBe(theme.palette.warning.main);
    expect(getContrastRatio('#111111', solid)).toBeGreaterThan(getContrastRatio('#111111', theme.palette.warning.main));
  });
});
