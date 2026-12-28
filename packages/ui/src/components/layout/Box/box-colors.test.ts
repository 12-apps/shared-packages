import { describe, expect, it } from 'vitest';

import { background, borderColorOf, contentTheme, wordsAsTyped } from './box-colors';
import { alpha, blend, getContrastRatio } from '../../../tokens/color';
import { isAsTyped, surfaceAround } from '../../../tokens/page-around';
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

  it.each(['transparent', 'selected', 'hover'] as const)('is the one around where %s lets the ground show', (bg) => {
    for (const theme of [page, typed]) expect(contentTheme(theme, { bg })).toBe(theme);
  });

  it('is one theme per page however deep, states no ground, and is no longer as typed on a Card\'s', () => {
    expect([wordsAsTyped(page), wordsAsTyped(typed)].every((theme) => theme === typed)).toBe(true);
    expect(surfaceAround(typed)).toBeUndefined();
    expect([isAsTyped(typed), isAsTyped({ ...typed, grounds: ['#ffffff'] })]).toEqual([true, false]);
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
