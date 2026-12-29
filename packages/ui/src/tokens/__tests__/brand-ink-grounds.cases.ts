import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { READS_FOR_SURE } from './any-seed';
import { exactSeen } from './measure';
import { alpha, blend, decomposeColor } from '../color';
import { resolveContrast } from '../contrast.core';
import { createUiTheme, type UiTheme } from '../theme';

/** One ink a surface draws, and every colour of the paint right under it. */
export interface Drawn {
  what: string;
  ink: string;
  fills: readonly string[];
  /** The opacity of the whole, ink and fill, where it has one. */
  opacity?: number;
}

export const BRANDS = ['primary', 'secondary'] as const;

/** `color` as it shows over an opaque `under`. */
const laid = (color: string, under: string): string => {
  if (color === 'transparent') return under;
  const share = decomposeColor(color).values[3] ?? 1;
  return share >= 1 ? color : blend(under, alpha(color, 1), share);
};

/**
 * What is wrong with `drawn`, or nothing. It is read on every stop, over each of `behind`. Asked of
 * it is the theme's number, or what the brand's ink reads on its own solid where a host stated one under it, or
 * the better absolute where neither reads.
 */
const faultOf = (theme: UiTheme, onSolid: number, behind: readonly string[], { what, ink, fills, opacity = 1 }: Drawn): string | undefined => {
  const lowest = (color: string): number =>
    Math.min(...fills.flatMap((fill) => behind.map((under) => {
      const ground = laid(fill, under);
      return exactSeen(blend(under, laid(color, ground), opacity), blend(under, ground, opacity));
    })));
  const asked = Math.min(resolveContrast(theme.contrast).brand, onSolid, Math.max(lowest('#000000'), lowest('#ffffff')));
  return lowest(ink) * READS_FOR_SURE < asked ? `${what}: ${ink} on ${fills.join(' to ')} reads ${lowest(ink).toFixed(2)}, asked ${asked.toFixed(2)}` : undefined;
};

const PAIRS: ReadonlyArray<readonly [string, string] | undefined> = [
  undefined,
  ['#d8337b', '#8d709c'],
  ['#e1276d', '#ec54c0'],
  ['#808080', '#808080'],
  ['#6465f1', '#6465f1'],
  ['#fdf3d8', '#1b2a4a'],
];

const COMPONENTS = join(__dirname, '../../components');
const SOURCE = /\.tsx?$/;
const NOT_PAINT = /\.(test|cases|stories)\.|__tests__/;
const READS_AN_INK = /contrastText|(solidRole|solidGround|brandPaint|controlPaint|brandRamp|inkAcross|inkOnFill)\(/;
const MIXES_A_GROUND = /(gradient|alpha|blend)\(|glass/;

/** The component files that read an ink made for one solid and also paint something that is not one. */
const mixedReaders = (native: boolean): string[] =>
  // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the real tree is the subject
  readdirSync(COMPONENTS, { recursive: true, encoding: 'utf8' })
    .filter((file) => SOURCE.test(file) && !NOT_PAINT.test(file) && /\.native\./.test(file) === native)
    .filter((file) => {
      // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the real tree is the subject
      const source = readFileSync(join(COMPONENTS, file), 'utf8');
      return READS_AN_INK.test(source) && MIXES_A_GROUND.test(source);
    })
    .map((file) => file.split('/').at(-1) ?? file)
    .sort();

/**
 * A brand's `contrastText` is chosen for the brand's own `main`, and for nothing else (FUT-8028).
 * `drawnBy` paints every variant of the components that put a brand under something else; `apart` says
 * why each other file that could is right as it is. A new file of the kind is in neither, and fails.
 */
export function brandInkGroundCases(renderer: 'web' | 'native', drawnBy: (theme: UiTheme, fill?: string) => readonly Drawn[], measured: readonly string[], apart: Readonly<Record<string, string>>): void {
  describe(`an ink is read from the ground it stands on, ${renderer} (FUT-8028)`, () => {
    const THEMES = (['light', 'dark'] as const).flatMap((mode) => PAIRS.map((pair) => [mode, pair?.join(' ') ?? 'default', pair] as const));

    it.each(THEMES)('%s, %s', (mode, _, pair) => {
      const theme = createUiTheme({ mode, ...(pair && { palette: { primary: pair[0], secondary: pair[1] } }) });
      const onSolid = Math.min(...BRANDS.map((brand) => exactSeen(theme.palette[brand].contrastText, theme.palette[brand].main)));
      const drawn = drawnBy(theme);
      expect(drawn.length).toBeGreaterThan(20);
      expect(drawn.flatMap((each) => faultOf(theme, onSolid, [theme.palette.background.default, theme.palette.background.paper], each) ?? [])).toEqual([]);
    });

    it.each(THEMES)('inside a filled Box, %s, %s', (mode, _, pair) => {
      const theme = createUiTheme({ mode, ...(pair && { palette: { primary: pair[0], secondary: pair[1] } }) });
      const onSolid = Math.min(...BRANDS.map((brand) => exactSeen(theme.palette[brand].contrastText, theme.palette[brand].main)));
      const faults = [...BRANDS.map((brand) => theme.palette[brand].main), '#000000', '#ffffff'].flatMap((fill) =>
        drawnBy(theme, fill).flatMap((each) => faultOf(theme, onSolid, [fill], each) ?? []).map((fault) => `on ${fill}: ${fault}`));
      expect(faults).toEqual([]);
    });

    it('every file that reads an ink made for a solid and paints another ground is measured here, or says why not', () => {
      expect(mixedReaders(renderer === 'native')).toEqual([...measured, ...Object.keys(apart)].sort());
    });
  });
}
