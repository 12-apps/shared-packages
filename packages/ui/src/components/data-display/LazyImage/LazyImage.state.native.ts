/**
 * The real picture's request: which file, how it went, and its retries. It
 * lives in a component keyed by the source, so a recycled row starts clean: the
 * previous picture is gone, and its late answer has nowhere to land.
 */
import * as React from 'react';
import {
  Image as RNImage,
  PixelRatio,
  type ImageErrorEventData,
  type ImageLoadEventData,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { LazyImageDefaultedKeys } from './LazyImage.base';
import { nativeLength, pickSource, retryUri } from './LazyImage.metrics';
import { usePlaceholderPhase, useTimeoutRef } from './LazyImage.phase';
import { pictureSize, type PictureSize } from './LazyImage.picture.native';
import type { LazyImageProps } from './LazyImage.types.native';

export type ResolvedNativeProps = LazyImageProps & Required<Pick<LazyImageProps, LazyImageDefaultedKeys>>;

/**
 * The file to ask for, or `null` while a `srcSet` box has not been measured. A
 * box with no width of its own takes the file's, so it asks for the largest.
 * The measured width only grows: a smaller box keeps the file it has.
 */
function useChosenUri({ src, srcSet, width }: ResolvedNativeProps) {
  const [measured, setMeasured] = React.useState(0);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    setMeasured((previous) => Math.max(previous, next));
  }, []);
  if (!srcSet) return { uri: src || null, onLayout: undefined };
  const boxWidth = nativeLength(width) === undefined ? Number.POSITIVE_INFINITY : measured;
  const uri = boxWidth > 0 ? pickSource(src, srcSet, boxWidth, PixelRatio.get()) : null;
  return { uri, onLayout };
}

interface Request {
  status: 'loading' | 'loaded' | 'error';
  attempt: number;
  size: PictureSize | null;
}

export function useLazyImageRequest(props: ResolvedNativeProps) {
  const { lazy, onLoad, onError, onLoadStart, retryOnError, maxRetries, retryDelay, showSpinner } = props;
  const loadingState = showSpinner ? 'spinner' : props.loadingState;
  const [request, setRequest] = React.useState<Request>({ status: 'loading', attempt: 0, size: null });
  const retryTimer = useTimeoutRef();
  const phase = usePlaceholderPhase(props, loadingState);
  const { uri, onLayout } = useChosenUri(props);

  // As on the web, only a lazy image announces that its request has started.
  const announced = React.useRef(false);
  React.useEffect(() => {
    if (!lazy || !uri || announced.current) return;
    announced.current = true;
    onLoadStart?.();
  }, [lazy, uri, onLoadStart]);

  const requested = uri === null ? null : retryUri(uri, request.attempt);

  const handleLoad = (event: NativeSyntheticEvent<ImageLoadEventData>): void => {
    // Read now: the event is not ours to keep for the state updater.
    const size = pictureSize(event);
    setRequest((previous) => ({ ...previous, status: 'loaded', size }));
    if (!size && requested) {
      RNImage.getSize(requested, (width, height) => setRequest((previous) => ({ ...previous, size: { width, height } })));
    }
    phase.retirePlaceholderAfterFade();
    onLoad?.(event);
  };

  const handleError = (event: NativeSyntheticEvent<ImageErrorEventData>): void => {
    if (retryOnError && request.attempt < maxRetries) {
      clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(
        () => setRequest((previous) => ({ ...previous, status: 'loading', attempt: previous.attempt + 1 })),
        retryDelay,
      );
      return;
    }
    setRequest((previous) => ({ ...previous, status: 'error' }));
    phase.retirePlaceholder();
    onError?.(event);
  };

  return {
    ...request,
    uri: requested,
    loadingState,
    showPlaceholder: phase.showPlaceholder,
    retirePlaceholder: phase.retirePlaceholder,
    showLoading: loadingState === 'placeholder' ? phase.showPlaceholder : request.status === 'loading',
    handleLoad,
    handleError,
    onLayout,
  };
}
