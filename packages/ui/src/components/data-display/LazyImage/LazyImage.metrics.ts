/** The numbers and pure rules of the native `LazyImage`. No MUI, no react-native. */
import type { LazyImageLength, LazyImageObjectFit } from './LazyImage.base';

/**
 * `react-native` `resizeMode` for each fit. `center` shrinks a picture larger
 * than its box and never grows a smaller one: CSS `scale-down`, and the
 * nearest there is to `none`.
 */
export const LAZY_IMAGE_RESIZE_MODE: Readonly<Record<LazyImageObjectFit, 'cover' | 'contain' | 'stretch' | 'center'>> =
  Object.freeze({
    cover: 'cover',
    contain: 'contain',
    fill: 'stretch',
    none: 'center',
    'scale-down': 'center',
  });

/** The spinner's size and padding (spacing units), as the web overlay draws them. */
export const LAZY_IMAGE_SPINNER = Object.freeze({ size: 40, padding: 1, ground: 0.8 });

const PERCENT = /^\d+(?:\.\d+)?%$/;

/** A length React Native can lay out: dp or a percentage. Any other CSS length is unset. */
export const nativeLength = (value: LazyImageLength): number | `${number}%` | undefined => {
  if (typeof value === 'number') return value;
  return value !== undefined && PERCENT.test(value) ? (value as `${number}%`) : undefined;
};

/** The retry's cache buster, kept valid for a source that already has a query. */
export const retryUri = (uri: string, attempt: number): string =>
  attempt === 0 ? uri : `${uri}${uri.includes('?') ? '&' : '?'}retry=${attempt}`;

interface Candidate {
  uri: string;
  size: number;
  unit: 'w' | 'x';
}

// One candidate: a URL with no space (it may hold commas), then its descriptor.
const CANDIDATE = /(\S+)\s+(\d+(?:\.\d+)?)([wx])\s*(?:,|$)/g;

const candidatesOf = (srcSet: string): Candidate[] =>
  Array.from(srcSet.matchAll(CANDIDATE), ([, uri, size, unit]) => ({
    uri: uri as string,
    size: Number(size),
    unit: unit as Candidate['unit'],
  })).sort((a, b) => a.size - b.size);

/**
 * The `srcSet` file for a box `width` dp wide at `density` pixels per dp: the
 * smallest that covers it, else the largest. A `srcSet` that is one bare URL is
 * that file; any other with no readable candidate leaves `src`.
 */
export function pickSource(src: string, srcSet: string, width: number, density: number): string {
  const candidates = candidatesOf(srcSet);
  const needed = (unit: Candidate['unit']): number => (unit === 'w' ? Math.ceil(width * density) : density);
  const chosen = candidates.find(({ size, unit }) => size >= needed(unit)) ?? candidates.at(-1);
  return chosen?.uri ?? (/^\S+$/.test(srcSet.trim()) ? srcSet.trim() : src);
}
