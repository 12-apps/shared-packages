/**
 * `resolveFieldEdgeOnAll` / `groundFieldEdge` — a control's resting edge at 3:1
 * against EVERY ground it can sit on, not only its own surface (FUT-6181).
 *
 * The fixtures that matter are the ones whose page is not their paper: a
 * `SettingToggle` row has no surface, so its switch track is drawn on the page
 * ground, and a paper-only edge measured 2.98:1 on a cream page and 2.20:1 on
 * a maroon one. The stock themes (page === paper) pin that nothing moves where
 * the page is the paper.
 */
import { createTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { darken, decomposeColor, getContrastRatio, lighten } from '../color';
import { fieldEdge, groundFieldEdge } from '../field-edge';
import { resolveContrast } from '../contrast.core';
import { resolveFieldEdge, resolveFieldEdgeOnAll } from '../field-edge.core';
import { createUiTheme } from '../theme';

/** What the default theme asks of a boundary. */
const MIN_UI_CONTRAST = resolveContrast().nonText;

/** A host theme whose page is tinted while its cards stay on the stock paper. */
const tinted = (mode: 'light' | 'dark', page: string): Theme =>
  createTheme({ palette: { mode, background: { default: page } } });

/** A staff-style theme: opaque hairline dividers, and a page darker than the card in dark mode. */
const opaqueHairline = (mode: 'light' | 'dark'): Theme =>
  createTheme({
    palette:
      mode === 'light'
        ? { mode, divider: '#D7DDD5', background: { default: '#F4F6F3', paper: '#F4F6F3' } }
        : { mode, divider: '#3B453A', background: { default: '#1C231C', paper: '#283127' } },
  });

/** WCAG contrast with unrounded luminance: what a pixel reading gives (`getContrastRatio` rounds). */
function screenContrast(first: string, second: string): number {
  const luminance = (colour: string): number => {
    const [r = 0, g = 0, b = 0] = decomposeColor(colour)
      .values.slice(0, 3)
      .map((value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [x, y] = [luminance(first), luminance(second)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const THEMES: ReadonlyArray<[string, Theme]> = [
  ['stock light', createTheme({ palette: { mode: 'light' } })],
  ['stock dark', createTheme({ palette: { mode: 'dark' } })],
  ['tinted light page (#fdf8f2 under #fff cards)', tinted('light', '#fdf8f2')],
  ['tinted dark page (#5e1113 under #121212 cards)', tinted('dark', '#5e1113')],
  ['opaque hairline, light', opaqueHairline('light')],
  ['opaque hairline, dark', opaqueHairline('dark')],
];

describe.each(THEMES)('groundFieldEdge, %s', (_name, theme) => {
  const { paper, default: page } = theme.palette.background;
  const edge = groundFieldEdge(theme);

  it('clears 3:1 against the card (background.paper)', () => {
    expect(getContrastRatio(edge, paper)).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });

  it('clears 3:1 against the page (background.default), read off the screen', () => {
    expect(screenContrast(edge, page)).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });

  it('is never fainter on the card than the paper-only edge', () => {
    expect(getContrastRatio(edge, paper)).toBeGreaterThanOrEqual(getContrastRatio(fieldEdge(theme), paper));
  });
});

describe('groundFieldEdge where nothing should move', () => {
  it.each(THEMES.filter(([name]) => !name.startsWith('tinted')))(
    'is the paper-only edge, byte for byte, for %s',
    (_name, theme) => {
      expect(groundFieldEdge(theme)).toBe(fieldEdge(theme));
    },
  );

  it.each(['light', 'dark'] as const)('is the paper-only edge for the native %s theme (createUiTheme)', (mode) => {
    const { palette } = createUiTheme({ mode });
    expect(resolveFieldEdgeOnAll(palette.divider, [palette.background.paper, palette.background.default], MIN_UI_CONTRAST)).toBe(
      resolveFieldEdge(palette.divider, palette.background.paper, MIN_UI_CONTRAST),
    );
  });
});

describe('resolveFieldEdgeOnAll where the page is the paper, on any paper', () => {
  it('is resolveFieldEdge, byte for byte, where the paper-only tone is 3.000 rounded and under it unrounded', () => {
    // #2e2e2e on #457f86: the walk once ran here and crossed the paper to rgb(211, 211, 211).
    expect(resolveFieldEdgeOnAll('#2e2e2e', ['#457f86', '#457f86'], MIN_UI_CONTRAST)).toBe(resolveFieldEdge('#2e2e2e', '#457f86', MIN_UI_CONTRAST));
  });

  it('is resolveFieldEdge for every page-is-paper pair of a sweep of papers and dividers', () => {
    const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
    const dividers = ['#2e2e2e', 'rgba(0, 0, 0, 0.12)', 'rgba(255, 255, 255, 0.12)', '#e0e0e0', '#3b453a', '#d7ddd5'];
    // A fixed lattice over the RGB cube, so the sweep is the same on every run.
    for (let n = 0; n < 0x1000000; n += 0x0a3d71) {
      const paper = hex(n);
      for (const divider of dividers) {
        expect(resolveFieldEdgeOnAll(divider, [paper, paper], MIN_UI_CONTRAST)).toBe(resolveFieldEdge(divider, paper, MIN_UI_CONTRAST));
      }
    }
  });

  it('walks on the seed side of a mid-tone paper: a dark seed darkens to clear a darker page', () => {
    // The paper-only tone (#2e2e2e) fails the darker page, so the walk runs; it once
    // took a mid-tone paper's lightness as its direction and crossed to a light grey.
    expect(screenContrast('#2e2e2e', '#3a6a70')).toBeLessThan(MIN_UI_CONTRAST);
    const edge = resolveFieldEdgeOnAll('#2e2e2e', ['#457f86', '#3a6a70'], MIN_UI_CONTRAST);

    expect(screenContrast(edge, '#000000')).toBeLessThan(screenContrast('#2e2e2e', '#000000'));
    expect(screenContrast(edge, '#457f86')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
    expect(screenContrast(edge, '#3a6a70')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });
});

describe('resolveFieldEdgeOnAll when the seed side cannot clear the page', () => {
  it.each([
    ['#808080', '#000000'],
    ['#c8792c', '#4f001c'],
  ])('crosses to the other side of %s to clear the page %s', (paper, page) => {
    const edge = resolveFieldEdgeOnAll('#2e2e2e', [paper, page], MIN_UI_CONTRAST);

    expect(screenContrast(edge, paper)).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
    expect(screenContrast(edge, page)).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });

  it('reads the paper off the screen once a different page counts: 2.996 on it walks on', () => {
    const [paper, page] = ['#71847f', '#ee1c73'];
    const edge = resolveFieldEdgeOnAll('#e0e0e0', [paper, page], MIN_UI_CONTRAST);

    expect(screenContrast(edge, paper)).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
    expect(screenContrast(edge, page)).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });
});

describe('groundFieldEdge on a page painted outside the palette (uiSurfaces.page)', () => {
  /** One adopter's platform theme: stock paper and default, the page painted on body and stated as `page`. */
  const paintedPage = (mode: 'light' | 'dark', page: string): Theme =>
    createTheme({ palette: { mode }, uiSurfaces: { page } });

  it('measures the stated page: the same tones as a page set in the palette', () => {
    expect(groundFieldEdge(paintedPage('light', '#fdf8f2'))).toBe(groundFieldEdge(tinted('light', '#fdf8f2')));
    expect(groundFieldEdge(paintedPage('dark', '#5e1113'))).toBe(groundFieldEdge(tinted('dark', '#5e1113')));
    expect(screenContrast(groundFieldEdge(paintedPage('light', '#fdf8f2')), '#fdf8f2')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
    expect(screenContrast(groundFieldEdge(paintedPage('dark', '#5e1113')), '#5e1113')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });

  it('is the paper-only edge where the stated page is the paper', () => {
    const theme = createTheme({ palette: { mode: 'light' }, uiSurfaces: { page: '#ffffff' } });
    expect(groundFieldEdge(theme)).toBe(fieldEdge(theme));
  });
});

describe('resolveFieldEdgeOnAll on a tinted page', () => {
  it('lands on the reviewed tones: a neutral grey, not one tinted by the page', () => {
    expect(groundFieldEdge(tinted('light', '#fdf8f2'))).toBe('rgb(143, 143, 143)');
    expect(groundFieldEdge(tinted('dark', '#5e1113'))).toBe('rgb(121, 121, 121)');
  });

  it('stops at the NEAREST passing tone: one fine step fainter fails the page, read off the screen', () => {
    // The seeds the walk starts from: each stock divider flattened on its paper.
    const lightFainter = darken('rgb(224, 224, 224)', 0.35);
    const darkFainter = lighten('rgb(46, 46, 46)', 0.35);

    expect(lightFainter).toBe('rgb(145, 145, 145)');
    expect(darkFainter).toBe('rgb(119, 119, 119)');
    expect(screenContrast(lightFainter, '#fdf8f2')).toBeLessThan(MIN_UI_CONTRAST);
    // The rounded ratio calls this one 3.000; the screen gives 2.996.
    expect(getContrastRatio(darkFainter, '#5e1113')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
    expect(screenContrast(darkFainter, '#5e1113')).toBeLessThan(MIN_UI_CONTRAST);
    expect(screenContrast(groundFieldEdge(tinted('dark', '#5e1113')), '#5e1113')).toBeGreaterThanOrEqual(
      MIN_UI_CONTRAST,
    );
  });

  it('keeps the first surface its 3:1 when the grounds straddle mid-grey and no tone clears both', () => {
    // Under 3:1 against white needs a luminance over 0.3; 3:1 against #4a4a4a needs
    // one over 0.355 or under zero. No tone exists.
    const edge = resolveFieldEdgeOnAll('rgba(0, 0, 0, 0.12)', ['#ffffff', '#4a4a4a'], MIN_UI_CONTRAST);

    expect(edge).toBe(resolveFieldEdge('rgba(0, 0, 0, 0.12)', '#ffffff', MIN_UI_CONTRAST));
    expect(getContrastRatio(edge, '#ffffff')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });

  it('clears both grounds when they straddle mid-grey far enough apart', () => {
    const edge = resolveFieldEdgeOnAll('rgba(0, 0, 0, 0.12)', ['#ffffff', '#000000'], MIN_UI_CONTRAST);

    expect(getContrastRatio(edge, '#ffffff')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
    expect(getContrastRatio(edge, '#000000')).toBeGreaterThanOrEqual(MIN_UI_CONTRAST);
  });
});
