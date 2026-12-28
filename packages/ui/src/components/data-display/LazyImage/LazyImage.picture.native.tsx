/** One picture of the native `LazyImage`: an `Image` filling the box, faded in when asked. */
import * as React from 'react';
import {
  Animated,
  Easing,
  Image as RNImage,
  Platform,
  StyleSheet,
  type ImageErrorEventData,
  type ImageLoadEventData,
  type NativeSyntheticEvent,
} from 'react-native';

import type { LazyImageObjectFit } from './LazyImage.base';
import { LAZY_IMAGE_RESIZE_MODE } from './LazyImage.metrics';

export interface PictureSize {
  width: number;
  height: number;
}

interface LoadedEvent {
  nativeEvent?: { source?: PictureSize; target?: { naturalWidth?: number; naturalHeight?: number } };
}

/** A web event may still hold the DOM image it came from. */
const domSize = (target: { naturalWidth?: number; naturalHeight?: number } | null | undefined) => ({
  width: target?.naturalWidth ?? 0,
  height: target?.naturalHeight ?? 0,
});

/**
 * The loaded file's own size: React Native reports it as `source`. A browser's
 * event often holds neither that nor the image, and the answer is then `null`.
 */
export function pictureSize(event: unknown): PictureSize | null {
  const native = (event as LoadedEvent | undefined)?.nativeEvent;
  const { width, height } = native?.source ?? domSize(native?.target);
  return width > 0 && height > 0 ? { width, height } : null;
}

export interface PictureProps {
  uri: string;
  alt: string;
  /** Names the picture for a screen reader over `alt`. */
  label?: string;
  objectFit: LazyImageObjectFit;
  role?: string;
  testID: string;
  /** Hidden until this is true, then faded in over `fadeMs`. */
  shown: boolean;
  fadeMs: number;
  onLoad?: (event: NativeSyntheticEvent<ImageLoadEventData>) => void;
  onError?: (event: NativeSyntheticEvent<ImageErrorEventData>) => void;
}

function useFade(shown: boolean, fadeMs: number): Animated.Value {
  // No fade to make: visible from the start, loaded or not.
  const target = shown || fadeMs === 0 ? 1 : 0;
  const [opacity] = React.useState(() => new Animated.Value(target));
  React.useEffect(() => {
    const animation = Animated.timing(opacity, {
      toValue: target,
      duration: fadeMs,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, target, fadeMs]);
  return opacity;
}

/** An empty name marks the picture decorative, as `alt=""` does on the web. */
const nameProps = (name: string, role: string | undefined) =>
  name.trim() === ''
    ? ({ accessible: false, 'aria-hidden': true } as const)
    : ({ accessible: true, alt: name, 'aria-label': name, role: role as 'img' | undefined } as const);

/**
 * One handler identity for the picture's whole life. react-native-web starts
 * the request again when `onLoad` or `onError` changes, so a fresh closure per
 * render would fetch the picture for ever.
 */
function useStableHandler<E>(handler: ((event: E) => void) | undefined): (event: E) => void {
  const latest = React.useRef(handler);
  React.useLayoutEffect(() => {
    latest.current = handler;
  });
  return React.useCallback((event: E) => latest.current?.(event), []);
}

export function Picture({ uri, alt, label, objectFit, role, testID, shown, fadeMs, onLoad, onError }: PictureProps) {
  const opacity = useFade(shown, fadeMs);
  const handleLoad = useStableHandler(onLoad);
  const handleError = useStableHandler(onError);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <RNImage
        source={{ uri }}
        {...nameProps(label || alt, role)}
        resizeMode={LAZY_IMAGE_RESIZE_MODE[objectFit]}
        // The fade is `useFade`'s; Android would add its own 300 ms one.
        fadeDuration={0}
        onLoad={handleLoad}
        onError={handleError}
        testID={testID}
        style={styles.fill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
