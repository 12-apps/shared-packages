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

// One candidate: a URL with no space (commas inside it stay, around it they do
// not), then whatever it says before the next comma.
const CANDIDATE = /[\s,]*(\S*[^\s,])(?:,+|([^,]*))/g;
const DESCRIPTOR = /^(?:(\d+(?:\.\d+)?)([wx]))?$/;

/** The readable candidates; one with no descriptor is `1x`, and the first of two alike wins. */
const candidatesOf = (srcSet: string): Candidate[] =>
  Array.from(srcSet.matchAll(CANDIDATE)).flatMap(([, uri, rest = '']) => {
    const read = DESCRIPTOR.exec(rest.trim());
    return read ? [{ uri: uri as string, size: Number(read[1] ?? 1), unit: (read[2] ?? 'x') as Candidate['unit'] }] : [];
  }).filter((one, index, all) => all.findIndex(({ size, unit }) => size === one.size && unit === one.unit) === index);

/**
 * The `srcSet` file for a box `width` dp wide at `density` pixels per dp: the
 * smallest that covers it, else the largest. As in a browser, `src` is the `1x`
 * of a density list that names none, and a list with nothing readable leaves it.
 */
export function pickSource(src: string, srcSet: string, width: number, density: number): string {
  const listed = candidatesOf(srcSet);
  if (src && !listed.some(({ size, unit }) => unit === 'w' || size === 1)) listed.push({ uri: src, size: 1, unit: 'x' });
  const candidates = listed.sort((a, b) => a.size - b.size);
  const needed = (unit: Candidate['unit']): number => (unit === 'w' ? Math.ceil(width * density) : density);
  const chosen = candidates.find(({ size, unit }) => size >= needed(unit)) ?? candidates.at(-1);
  return chosen?.uri ?? src;
}
