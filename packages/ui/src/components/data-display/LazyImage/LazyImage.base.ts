/**
 * The half of `LazyImage` both renderers share: the props with no renderer in
 * them, their defaults, and the sizing rules. No MUI, no react-native.
 */
import type * as React from 'react';

export type LazyImageObjectFit = 'fill' | 'contain' | 'cover' | 'none' | 'scale-down';
export type LazyImageLoadingState = 'skeleton' | 'spinner' | 'placeholder' | 'none';
export type LazyImageLength = number | string | undefined;

export interface LazyImageState {
  isLoading: boolean;
  hasError: boolean;
  isVisible: boolean;
  retryCount: number;
  currentSrc: string | null;
}

export interface LazyImageBaseProps {
  /**
   * Image source URL
   */
  src: string;

  /** Candidate files by width (`url 320w, url 640w`) or density (`url 2x`), as on `<img>`. */
  srcSet?: string;

  /** The `<img>` `sizes`. Native measures its own box instead. */
  sizes?: string;

  /**
   * Alternative text for the image (required for accessibility)
   */
  alt: string;

  /**
   * The placeholder image's `alt` while the real one loads. Defaults to
   * `UI_LABELS['en-US'].lazyImage.loadingAlt(alt)`, i.e. `<alt> (loading)`.
   */
  placeholderAlt?: string;

  /**
   * The string `fallback` image's `alt` after the real one failed. Defaults to
   * `UI_LABELS['en-US'].lazyImage.fallbackAlt(alt)`, i.e. `<alt> (fallback)`.
   */
  fallbackAlt?: string;

  /**
   * Width of the image. A number above 1 is design px, scaled with the theme's
   * type scale. A number above 0 and up to 1 is a fraction of the
   * container's parent, as in `sx`: `0.5` is `50%`. The container takes it and
   * the image, its skeleton and its fallback fill the container.
   * A string is any CSS length and passes through untouched.
   *
   * Left unset, the real (loaded) image sizes itself naturally — but the
   * loading skeleton and a `ReactNode` `fallback` never leave BOTH axes
   * unresolved: an unset axis borrows the one that IS set (a square
   * placeholder) when it is a DEFINITE length; a RELATIVE one (a fraction, or
   * a `%` string) squares up through CSS `aspectRatio` instead, since copying
   * a percentage onto the other axis would measure against the wrong box.
   * With neither set, both take the theme's field height (FUT-2805; see
   * `LazyImage.md`'s own note for the exact rule).
   */
  width?: number | string;

  /**
   * Height of the image. A number above 1 is design px, scaled with the theme's
   * type scale. A number above 0 and up to 1 is a fraction of the
   * container's parent, as in `sx`: `0.5` is `50%`. The container takes it and
   * the image, its skeleton and its fallback fill the container. A fractional
   * height takes effect only when the parent has a definite height.
   * A string is any CSS length and passes through untouched.
   *
   * Left unset, the real (loaded) image sizes itself naturally (`'auto'`) —
   * the loading skeleton and a `ReactNode` `fallback` follow `width`'s own
   * note instead (FUT-2805).
   */
  height?: number | string;

  /**
   * A low-resolution image URL shown while the real image loads. Only
   * `loadingState="placeholder"` draws it; under any other loading state it is
   * ignored. It shows from mount, lazy or not, until the real image has loaded
   * and faded in (at once when `fadeIn` is off) or has finally failed. The real
   * image is drawn over it and cropped by `objectFit`, so the box takes the
   * placeholder's shape until the fade ends. A placeholder that fails to load is
   * dropped, as if none were set, and is never reported to `onError`; neither
   * does its load reach `onLoad`.
   *
   * Give LazyImage a `width` (or `"100%"`) in placeholder mode: with none, the
   * placeholder shows at its own, usually tiny, size.
   */
  placeholder?: string;

  /**
   * Fallback image URL or component to show on error
   */
  fallback?: string | React.ReactNode;

  /**
   * Loading state type
   * - 'skeleton': Shows a skeleton loader
   * - 'spinner': Shows a loading spinner
   * - 'placeholder': Shows the `placeholder` image, in the box's flow, until the
   *   real image has faded in over it; nothing when no `placeholder` is set.
   *   Set a `width` (or `"100%"`), or the placeholder shows at its own size.
   * - 'none': No loading indicator
   *
   * `placeholder` applies only to 'placeholder'.
   * @default 'skeleton'
   */
  loadingState?: LazyImageLoadingState;

  /**
   * Whether to show a loading spinner overlay
   * @deprecated Use loadingState="spinner" instead
   */
  showSpinner?: boolean;

  /**
   * Object fit CSS property
   * @default 'cover'
   */
  objectFit?: LazyImageObjectFit;

  /**
   * Object position CSS property
   * @default 'center'
   */
  objectPosition?: string;

  /**
   * Border radius: a number is design px, scaled with the theme's type scale,
   * and rounds the image, its clipping box, its skeleton and its fallback alike;
   * a string is any CSS length and passes through untouched.
   */
  borderRadius?: number | string;

  /**
   * Whether to enable lazy loading
   * @default true
   */
  lazy?: boolean;

  /**
   * Intersection Observer margin for lazy loading
   * @default '100px'
   */
  rootMargin?: string;

  /**
   * Intersection Observer threshold
   * @default 0
   */
  threshold?: number | number[];

  /**
   * Whether to enable fade-in animation on load
   * @default true
   */
  fadeIn?: boolean;

  /**
   * Duration of fade-in animation in milliseconds
   * @default 300
   */
  fadeInDuration?: number;

  /**
   * Callback when image starts loading (becomes visible)
   */
  onLoadStart?: () => void;

  /**
   * Whether to retry loading on error
   * @default false
   */
  retryOnError?: boolean;

  /**
   * Number of retry attempts
   * @default 3
   */
  maxRetries?: number;

  /**
   * Delay between retry attempts in milliseconds
   * @default 1000
   */
  retryDelay?: number;

  /**
   * Whether to decode the image asynchronously
   * @default true
   */
  decoding?: 'async' | 'sync' | 'auto';

  /**
   * Loading priority hint
   * @default 'auto'
   */
  loading?: 'eager' | 'lazy';

  /**
   * Fetch priority for resource loading
   */
  fetchPriority?: 'high' | 'low' | 'auto';

  /**
   * Custom skeleton props (when loadingState is 'skeleton')
   */
  skeletonProps?: {
    animation?: 'pulse' | 'wave' | false;
    variant?: 'rectangular' | 'circular';
    intensity?: 'low' | 'medium' | 'high';
  };

  /**
   * Custom spinner props (when loadingState is 'spinner')
   */
  spinnerProps?: {
    size?: number | string;
    color?: string;
    thickness?: number;
  };

  /**
   * Test ID for automated testing
   */
  'data-testid'?: string;

  /**
   * ARIA label for accessibility
   */
  'aria-label'?: string;

  /**
   * ARIA described by for accessibility
   */
  'aria-describedby'?: string;

  /**
   * Role attribute for accessibility
   */
  role?: string;
}

export type LazyImageDefaultedKeys =
  | 'height'
  | 'loadingState'
  | 'objectFit'
  | 'objectPosition'
  | 'lazy'
  | 'threshold'
  | 'fadeIn'
  | 'fadeInDuration'
  | 'retryOnError'
  | 'maxRetries'
  | 'retryDelay'
  | 'decoding'
  | 'skeletonProps'
  | 'spinnerProps'
  | 'role'
  | 'data-testid';

export const LAZY_IMAGE_DEFAULTS = {
  height: 'auto',
  loadingState: 'skeleton',
  objectFit: 'cover',
  objectPosition: 'center',
  lazy: true,
  threshold: 0,
  fadeIn: true,
  fadeInDuration: 300,
  retryOnError: false,
  maxRetries: 3,
  retryDelay: 1000,
  decoding: 'async',
  skeletonProps: {},
  spinnerProps: {},
  role: 'img',
  // FUT-2774 #3: with no default, every derived id (`${testId}-img`, …) read
  // literally as `"undefined-img"` for a caller that omitted it — and every
  // such instance on a page collided on the same ids.
  'data-testid': 'lazy-image',
} satisfies Pick<LazyImageBaseProps, LazyImageDefaultedKeys>;

// Strips explicitly-undefined props before the merge, so `lazy={undefined}` still
// falls back to the default exactly as a destructuring default would.
export const definedProps = <P extends object>(props: P): Partial<P> =>
  Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as Partial<P>;

/**
 * A width or height above 0 and up to 1 is a fraction of the container's parent, as in `sx`.
 * A negative number is no fraction: it stays a (negative, so invalid) length.
 */
export const isFraction = (value: LazyImageLength): value is number =>
  typeof value === 'number' && value > 0 && value <= 1;

/**
 * A width or height with its default. Only an unset or empty size takes it: `0`
 * is a size, which `||` read as unset (FUT-2669), and `sx` reads `''` as `0%`.
 */
export const orDefault = (value: LazyImageLength, fallback: number | string): number | string =>
  value === undefined || value === '' ? fallback : value;

/**
 * A width/height as `metrics` and the `ReactNode` `ErrorFallback` read it
 * (FUT-2774 #4): an explicit empty string is normalized to "as if unset"
 * rather than mapped to a component-wide default. Unlike `SkeletonIndicator`
 * (a content-less box with nothing else to size by, hence its own deliberate
 * `'100%'`/`'auto'` fallback), these draw the real image or a `ReactNode`
 * fallback — both have their own intrinsic size, so leaving an unset width
 * unset lets it size naturally (`brand-link.tsx`'s logo relies on exactly
 * this: an unset width capped by its own `sx.maxWidth`).
 */
export const emptyToUnset = (value: LazyImageLength): LazyImageLength => (value === '' ? undefined : value);

// A number + `%`, a (small/large/dynamic) viewport unit, or a container-query
// unit, anywhere in a string, even nested in `calc()`/`min()`/`max()`/`clamp()`.
const RELATIVE_LENGTH_UNIT = /[\d.]+(?:%|[dsl]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max))(?![a-zA-Z])/;
// RELATIVE: {@link isFraction}, or that unit anywhere — borrowing it onto the
// OTHER axis re-creates this collapse (all these units square, `LazyImage.md`).
const isRelativeLength = (value: LazyImageLength): boolean =>
  isFraction(value) || (typeof value === 'string' && RELATIVE_LENGTH_UNIT.test(value));

/** A resolved axis pair; `aspectRatio` is set when the OTHER axis comes from the ratio, not a length. */
export interface ResolvedAxes<T> {
  width: T;
  height: T;
  aspectRatio?: string;
}

/**
 * The unset-axis DEFAULT for a PLACEHOLDER only (skeleton, `ReactNode`
 * fallback) — never the real image (an unset width sizes it naturally;
 * `brand-link.tsx`'s logo relies on that). Decision (FUT-2805): an unset axis
 * borrows the set one (a square); neither set, both take the theme's field
 * height (`field`); both set stays unchanged. A RELATIVE single axis
 * ({@link isRelativeLength}) cannot borrow the same way: it keeps its value
 * and squares up via `aspectRatio: '1 / 1'`, the other axis explicitly `auto`
 * (on the web never `undefined` — `Skeleton`'s own default, a fixed `40`,
 * would silently win otherwise).
 */
export function placeholderAxis<T>({
  width,
  height,
  resolve,
  field,
  auto,
}: {
  width: LazyImageLength;
  height: LazyImageLength;
  resolve: (value: LazyImageLength) => T;
  field: T;
  auto: T;
}): ResolvedAxes<T> {
  const w = emptyToUnset(width);
  // `height` always arrives defaulted to the literal `'auto'` when unset
  // (`LAZY_IMAGE_DEFAULTS`) — indistinguishable from an explicit `"auto"`,
  // and no distinction is needed: both mean "no fixed height requested".
  const h = height === 'auto' ? undefined : emptyToUnset(height);

  if (w === undefined && h === undefined) return { width: field, height: field };
  if (h === undefined) {
    if (isRelativeLength(w)) return { width: resolve(w), height: auto, aspectRatio: '1 / 1' };
    const resolved = resolve(w);
    return { width: resolved, height: resolved };
  }
  if (w === undefined) {
    if (isRelativeLength(h)) return { width: auto, height: resolve(h), aspectRatio: '1 / 1' };
    const resolved = resolve(h);
    return { width: resolved, height: resolved };
  }
  return { width: resolve(w), height: resolve(h) };
}
