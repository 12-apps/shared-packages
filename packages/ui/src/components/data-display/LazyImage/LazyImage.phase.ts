/** The timers both renderers of `LazyImage` run: plain React, no DOM, no react-native. */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { LazyImageBaseProps, LazyImageLoadingState } from './LazyImage.base';

/** A pending timer has to be cancelled on unmount, or it sets state on a dead component. */
export const useTimeoutRef = () => {
  const ref = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      if (ref.current) {
        clearTimeout(ref.current);
      }
    },
    [],
  );

  return ref;
};

/**
 * Whether the placeholder image is up. It is a loading state: only
 * `loadingState="placeholder"` with a `placeholder` set draws it, from mount
 * until the real image settles — its `load` plus the fade, or its final error.
 * A placeholder that fails to load retires at once, as if none were set.
 */
export const usePlaceholderPhase = (
  props: Pick<LazyImageBaseProps, 'src' | 'placeholder'> & { fadeIn: boolean; fadeInDuration: number },
  loadingState: LazyImageLoadingState,
) => {
  const { placeholder, fadeIn, fadeInDuration, src } = props;
  // Only this mode draws a placeholder. Otherwise the real image settling
  // retires the phase at once — batched into the load's own render, with no
  // timer — so a placeholder switched on afterwards never covers a loaded image.
  const active = loadingState === 'placeholder' && Boolean(placeholder);
  const [retired, setRetired] = useState(false);
  const fadeTimeoutRef = useTimeoutRef();

  // FUT-2774 #2: `retired` was set once and never reset, and this hook took
  // no `src` at all — so a mounted instance reused for a NEW image (a
  // carousel swapping `src` rather than remounting) never showed the
  // placeholder again for it. Reset on every `src` change, the same way
  // `useImageSource` already resets `currentSrc`/`isLoading`/`hasError`; drop
  // any fade timer left over from the PREVIOUS image, or it would retire the
  // new placeholder on a schedule that has nothing to do with it.
  useEffect(() => {
    clearTimeout(fadeTimeoutRef.current);
    setRetired(false);
  }, [src, fadeTimeoutRef]);

  const retire = useCallback(() => setRetired(true), []);

  // The real image fades in over the placeholder, so it goes when the fade ends.
  const retireAfterFade = useCallback(() => {
    if (!active || !fadeIn) {
      setRetired(true);
      return;
    }
    clearTimeout(fadeTimeoutRef.current);
    fadeTimeoutRef.current = setTimeout(() => setRetired(true), fadeInDuration);
  }, [active, fadeIn, fadeInDuration, fadeTimeoutRef]);

  return {
    showPlaceholder: active && !retired,
    retirePlaceholder: retire,
    retirePlaceholderAfterFade: retireAfterFade,
  };
};
