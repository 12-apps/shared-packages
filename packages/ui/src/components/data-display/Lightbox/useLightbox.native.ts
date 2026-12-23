import * as React from 'react';
import { Image } from 'react-native';

import type { LightboxBaseProps, LightboxRef } from './Lightbox.base';
import {
  autoplayInterval,
  clampIndex,
  isImageItem,
  landingIndex,
  zoomedIn as oneStepIn,
  zoomedOut as oneStepOut,
} from './Lightbox.logic';
import type { LIGHTBOX_DEFAULTS } from './Lightbox.metrics';
import type { SwipeDirection } from '../../../utils/swipe';

export type ResolvedLightboxProps = LightboxBaseProps & Required<Pick<LightboxBaseProps, keyof typeof LIGHTBOX_DEFAULTS>>;

/** The open item and its zoom, which a page turn puts back to 1x. */
function useGallery(items: ResolvedLightboxProps['items'], startIndex: number, loop: boolean) {
  const count = items.length;
  const [view, setView] = React.useState(() => ({ index: startIndex, zoom: 1 }));

  // It starts outside the list, or the list shrank under it: the nearest one is shown.
  const index = clampIndex(view.index, count);
  if (index !== view.index) setView({ index, zoom: 1 });

  const goTo = React.useCallback(
    (target: number) => {
      if (count > 0) setView({ index: landingIndex(target, count, loop), zoom: 1 });
    },
    [count, loop],
  );
  // Steps from the latest index, so two calls in one tick are two steps. Past an end nothing changes, not the zoom either.
  const step = React.useCallback(
    (by: number) =>
      setView((from) => {
        const to = count > 0 ? landingIndex(from.index + by, count, loop) : from.index;
        return to === from.index ? from : { index: to, zoom: 1 };
      }),
    [count, loop],
  );
  const next = React.useCallback(() => step(1), [step]);
  const prev = React.useCallback(() => step(-1), [step]);

  const zoomIn = React.useCallback(() => setView((from) => ({ ...from, zoom: oneStepIn(from.zoom) })), []);
  const zoomOut = React.useCallback(() => setView((from) => ({ ...from, zoom: oneStepOut(from.zoom) })), []);
  const resetZoom = React.useCallback(() => setView((from) => ({ ...from, zoom: 1 })), []);

  return { index, zoom: view.zoom, goTo, next, prev, zoomIn, zoomOut, resetZoom };
}

type Gallery = ReturnType<typeof useGallery>;

/** Runs while the viewer is open and has somewhere to go; every page turn starts the wait again. */
function useAutoplay({ isOpen, autoplay, items }: ResolvedLightboxProps, { index, next }: Gallery) {
  const canPlay = Boolean(isOpen && autoplay && items.length > 1);
  const [wantsToPlay, setPlaying] = React.useState(canPlay);
  React.useEffect(() => setPlaying(canPlay), [canPlay]);

  const isPlaying = canPlay && wantsToPlay;
  // A number, so a host that writes `autoplay={{ interval }}` in its JSX does not restart the wait on each render.
  const interval = autoplayInterval(autoplay);
  React.useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setTimeout(next, interval);
    return () => clearTimeout(timer);
  }, [isPlaying, interval, index, next]);

  const stop = React.useCallback(() => setPlaying(false), []);
  const toggle = React.useCallback(() => setPlaying((playing) => !playing), []);
  return { isPlaying, stop, toggle };
}

/** Fetches the photos a step away while the viewer is open, each once; one that failed is asked for again. */
function useNeighbours({ isOpen, items, loop }: ResolvedLightboxProps, index: number): void {
  const fetched = React.useRef(new Set<string>());
  const srcAt = (target: number): string | undefined => {
    const item = items[loop ? landingIndex(target, items.length, true) : target];
    return isImageItem(item) ? item.src : undefined;
  };
  const current = srcAt(index);
  const before = srcAt(index - 1);
  const after = srcAt(index + 1);

  React.useEffect(() => {
    if (!isOpen) return;
    for (const src of [after, before]) {
      if (!src || src === current || fetched.current.has(src)) continue;
      fetched.current.add(src);
      Image.prefetch(src).catch(() => fetched.current.delete(src));
    }
  }, [isOpen, current, before, after]);
}

/** Everything the viewer does, in the order it depends on itself: paging and zoom, then autoplay, then the ways out. */
export function useLightbox(props: ResolvedLightboxProps, ref: React.ForwardedRef<LightboxRef>) {
  const { items, startIndex, loop, zoomable, onClose } = props;
  const gallery = useGallery(items, startIndex, loop);
  const { stop, isPlaying, toggle } = useAutoplay(props, gallery);
  useNeighbours(props, gallery.index);

  const item = items[gallery.index];
  // A photo that did not come has nothing to zoom, as a video has not, and a zoom would hold the swipes.
  const [photoFailed, setPhotoFailed] = React.useState(false);
  const canZoom = zoomable && isImageItem(item) && !photoFailed;
  const zoom = canZoom ? gallery.zoom : 1;
  const { goTo, next, prev, resetZoom } = gallery;
  const onFailedChange = React.useCallback(
    (failed: boolean) => {
      setPhotoFailed(failed);
      // Its zoom goes with it, as on a page turn: another photo may come in its place.
      if (failed) resetZoom();
    },
    [resetZoom],
  );

  const close = React.useCallback(() => {
    stop();
    onClose();
  }, [stop, onClose]);

  React.useImperativeHandle(ref, () => ({ open: (index = 0) => goTo(index), close, next, prev, goTo }), [goTo, close, next, prev]);

  const onSwipe = (direction: SwipeDirection): void => {
    const answers: Partial<Record<SwipeDirection, () => void>> = { left: next, right: prev, down: close };
    answers[direction]?.();
  };

  return { ...gallery, item, canZoom, zoom, isZoomedIn: zoom > 1, isPlaying, togglePlaying: toggle, close, onSwipe, onFailedChange };
}

export type LightboxState = ReturnType<typeof useLightbox>;
