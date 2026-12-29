import type { BrandPalette, BrandPaletteMode } from '../brand-palette.types';

/** What the tests of a solved palette are asked over: named pairs that are hard to solve, and a thousand drawn by a fixed seed. */

export type Pair = readonly [primary: string, secondary: string];

export const MODES: readonly BrandPaletteMode[] = ['light', 'dark'];

/** Pale, deep, vivid, earthy, grey, near white, near black, one hue beside a grey, and the two ends. */
const NAMED: readonly Pair[] = [
  ['#F8D7A8', '#CDE7F0'],
  ['#1B263B', '#0D1B2A'],
  ['#FF1744', '#2979FF'],
  ['#8D7B68', '#A4907C'],
  ['#808080', '#B0B0B0'],
  ['#FCFCFC', '#F7F7F2'],
  ['#0A0A0A', '#141414'],
  ['#1E9E4A', '#3A3A3A'],
  ['#F5B800', '#3A3A3A'],
  ['#FFFFCC', '#99FFCC'],
  ['#000000', '#FFFFFF'],
  ['#FFFFFF', '#000000'],
];

/** The state of the generator after `state`, and the fraction it draws from it. */
const drawn = (state: number): number => {
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** `count` colours spread over the whole cube, the same on every run. */
const spread = (count: number): string[] => {
  const channels = Array.from({ length: count * 3 }, (_, i) => drawn((20261228 + 0x6d2b79f5 * (i + 1)) | 0));
  const digits = channels.map((channel) => Math.floor(channel * 256).toString(16).padStart(2, '0').toUpperCase());
  return Array.from({ length: count }, (_, i) => `#${digits.slice(i * 3, i * 3 + 3).join('')}`);
};

const colours = spread(2000);

export const GENERATED: readonly Pair[] = Array.from({ length: 1000 }, (_, i) => [colours[i * 2] ?? '', colours[i * 2 + 1] ?? '']);
export const PAIRS: readonly Pair[] = [...NAMED, ...GENERATED];

/** Every string and number of `value` by its path. */
export const flat = (value: object, path = ''): [path: string, value: unknown][] =>
  Object.entries(value).flatMap(([key, inner]): [string, unknown][] => {
    const own = path + key;
    return typeof inner === 'object' && inner !== null ? flat(inner as object, `${own}.`) : [[own, inner]];
  });

/** `palette` in eight digits (FNV-1a over its tokens in the order of their paths): what only this package states is left out. */
export const digestOf = (palette: Partial<BrandPalette>): string => {
  const { contrast: _contrast, uiPalette: _uiPalette, belowDeclared: _belowDeclared, ...tokens } = palette;
  const lines = flat(tokens).filter(([path]) => !path.endsWith('.outline')).map(([path, value]) => `${path}=${String(value)}`).sort();
  const hash = [...lines.join('\n')].reduce((state, letter) => Math.imul(state ^ letter.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5);
  return hash.toString(16).padStart(8, '0');
};
