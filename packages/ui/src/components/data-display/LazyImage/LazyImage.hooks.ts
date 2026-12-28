import { useTheme } from '@mui/material/styles/index.js';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { definedProps, LAZY_IMAGE_DEFAULTS } from './LazyImage.base';
import { usePlaceholderPhase, useTimeoutRef } from './LazyImage.phase';

import { remPx } from '../../../tokens/relative';

import type { LazyImageProps, LazyImageState } from './LazyImage.types';

type LazyImageDefaultedKeys =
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
  | 'sx'
  | 'role'
  | 'data-testid';

export type ResolvedLazyImageProps = LazyImageProps &
  Required<Pick<LazyImageProps, LazyImageDefaultedKeys>>;

const WEB_DEFAULTS: Pick<LazyImageProps, LazyImageDefaultedKeys> = { ...LAZY_IMAGE_DEFAULTS, sx: {} };

export const resolveLazyImageProps = (props: LazyImageProps): ResolvedLazyImageProps =>
  ({ ...WEB_DEFAULTS, ...definedProps(props) }) as ResolvedLazyImageProps;

// Props this component consumes itself. Anything else the caller passed is an
// ordinary <img> attribute and is forwarded untouched.
const OWN_PROPS = new Set([
  'src', 'alt', 'width', 'height', 'placeholder', 'fallback', 'loadingState',
  'showSpinner', 'objectFit', 'objectPosition', 'borderRadius', 'lazy', 'rootMargin',
  'threshold', 'fadeIn', 'fadeInDuration', 'onLoad', 'onError', 'onLoadStart',
  'retryOnError', 'maxRetries', 'retryDelay', 'decoding', 'loading', 'fetchPriority',
  'skeletonProps', 'spinnerProps', 'sx', 'className', 'data-testid', 'aria-label',
  'aria-describedby', 'role', 'placeholderAlt', 'fallbackAlt',
]);

export const imgPassThrough = (props: ResolvedLazyImageProps): Record<string, unknown> =>
  Object.fromEntries(Object.entries(props).filter(([key]) => !OWN_PROPS.has(key)));

/**
 * Flips `isVisible` the first time the container nears the viewport, then stops
 * observing. Does nothing when `lazy` is off — the caller wants the request now.
 */
const useVisibility = (
  props: ResolvedLazyImageProps,
  containerRef: React.RefObject<HTMLDivElement | null>,
  isVisible: boolean,
  onVisible: () => void,
) => {
  const { lazy, src, threshold, onLoadStart } = props;
  const theme = useTheme();
  // `IntersectionObserver` takes px or %, never rem: the default reach is 100
  // design px, measured through the theme so it moves with the root.
  const rootMargin = props.rootMargin ?? `${remPx(theme, 100)}px`;

  useEffect(() => {
    if (!lazy || isVisible) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            onVisible();
            onLoadStart?.();
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin, threshold },
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      if (containerRef.current) {
        observer.unobserve(containerRef.current);
      }
    };
  }, [lazy, src, rootMargin, threshold, isVisible, onLoadStart, onVisible, containerRef]);
};

/**
 * The real image's state, and when it is requested: at once when not lazy,
 * else the first time the container nears the viewport. The main <img> only
 * ever carries the real src — a placeholder is drawn by its own element, so its
 * load and error are never the image's.
 */
const useImageSource = (
  props: ResolvedLazyImageProps,
  containerRef: React.RefObject<HTMLDivElement | null>,
) => {
  const { src, lazy } = props;
  const [state, setState] = useState<LazyImageState>({
    isLoading: true,
    hasError: false,
    isVisible: !lazy, // If not lazy, load immediately
    retryCount: 0,
    currentSrc: lazy ? null : src,
  });
  // FUT-2774 #1: the last `src` PROP this hook has already requested — as
  // opposed to `state.currentSrc`, which a retry deliberately diverges from
  // `src` (its cache-busting query string) without a NEW image having
  // arrived. Comparing the effect's guard against `src` itself let a retry's
  // own state update immediately retrigger this effect, which overwrote the
  // cache-busted value back to the plain `src` before the browser ever
  // re-requested it — so `retryOnError` silently never re-fetched anything.
  const requestedSrcRef = useRef<string | null>(lazy ? null : src);
  // `handleImageError` (in `useLazyImage`) owns the retry timer itself, but
  // it schedules against THIS src's identity: read together, the two hooks
  // can tell a timeout meant for an image that is no longer the current one
  // apart from one that still is (FUT-2774, src-changing-mid-retry).
  const retryTimeoutRef = useTimeoutRef();

  const markVisible = useCallback(() => {
    requestedSrcRef.current = src;
    setState((prev) => ({ ...prev, isVisible: true, currentSrc: src }));
  }, [src]);
  useVisibility(props, containerRef, state.isVisible, markVisible);

  // Load image when it becomes visible, or when `src` itself changes to a
  // genuinely new value — never when only `state.currentSrc` has (a retry).
  useEffect(() => {
    if (!state.isVisible || !src || requestedSrcRef.current === src) {
      return;
    }

    // A retry scheduled for the PREVIOUS src must not land on this one: left
    // pending, its stale `setTimeout` would fire later and overwrite this
    // fresh `currentSrc` with `${oldSrc}?retry=N` — cache-busting an image
    // nothing asked for again, and never re-syncing back (FUT-2774).
    clearTimeout(retryTimeoutRef.current);
    requestedSrcRef.current = src;
    setState((prev) => ({
      ...prev,
      currentSrc: src,
      isLoading: true,
      hasError: false,
      retryCount: 0,
    }));
  }, [state.isVisible, src, retryTimeoutRef]);

  return { state, setState, requestedSrcRef, retryTimeoutRef };
};

/**
 * Owns whether the real image has been requested yet and how it went: the
 * observer above, the load/error handlers, the retry timer, and how long the
 * placeholder stays up.
 */
export const useLazyImage = (props: ResolvedLazyImageProps) => {
  const { src, loadingState, showSpinner } = props;
  const { onLoad, onError, retryOnError, maxRetries, retryDelay } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const { state, setState, requestedSrcRef, retryTimeoutRef } = useImageSource(props, containerRef);

  // Handle deprecated showSpinner prop
  const effectiveLoadingState = showSpinner ? 'spinner' : loadingState;
  const { showPlaceholder, retirePlaceholder, retirePlaceholderAfterFade } = usePlaceholderPhase(
    props,
    effectiveLoadingState,
  );

  const handleImageLoad = useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      setState((prev) => ({ ...prev, isLoading: false, hasError: false, retryCount: 0 }));
      retirePlaceholderAfterFade();
      onLoad?.(event);
    },
    [onLoad, retirePlaceholderAfterFade],
  );

  const handleImageError = useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      if (!retryOnError || state.retryCount >= maxRetries) {
        setState((prev) => ({ ...prev, isLoading: false, hasError: true }));
        retirePlaceholder();
        onError?.(event);
        return;
      }

      retryTimeoutRef.current = setTimeout(() => {
        // Belt and suspenders alongside `useImageSource`'s own cancel-on-src-
        // change: if `src` moved on since this timeout was scheduled, this
        // retry is for an image that is no longer live at all — applying it
        // would cache-bust the WRONG `<img>` (FUT-2774).
        if (requestedSrcRef.current !== src) {
          return;
        }
        setState((prev) => ({
          ...prev,
          retryCount: prev.retryCount + 1,
          currentSrc: `${src}?retry=${prev.retryCount + 1}`, // Force reload with cache buster
        }));
      }, retryDelay);
    },
    [onError, retryOnError, state.retryCount, maxRetries, retryDelay, src, retirePlaceholder, requestedSrcRef, retryTimeoutRef],
  );

  return {
    state,
    containerRef,
    effectiveLoadingState,
    handleImageLoad,
    handleImageError,
    handlePlaceholderError: retirePlaceholder,
    showImage: Boolean(state.currentSrc) && !state.hasError,
    // In placeholder mode the placeholder outlasts `isLoading`: it stays under
    // the real image until the fade has ended.
    showLoading: effectiveLoadingState === 'placeholder' ? showPlaceholder : state.isLoading,
    showPlaceholder,
  };
};
