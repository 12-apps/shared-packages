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

/** react-native-web reports the DOM image the event came from. */
const domSize = ({ naturalWidth = 0, naturalHeight = 0 }: { naturalWidth?: number; naturalHeight?: number } = {}) => ({
  width: naturalWidth,
  height: naturalHeight,
});

/** The loaded file's own size: React Native reports it as `source`. */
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
  const [opacity] = React.useState(() => new Animated.Value(shown || fadeMs === 0 ? 1 : 0));
  React.useEffect(() => {
    const animation = Animated.timing(opacity, {
      toValue: shown || fadeMs === 0 ? 1 : 0,
      duration: fadeMs,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, shown, fadeMs]);
  return opacity;
}

/** An empty name marks the picture decorative, as `alt=""` does on the web. */
const nameProps = (name: string, role: string | undefined) =>
  name.trim() === ''
    ? ({ accessible: false, 'aria-hidden': true } as const)
    : ({ accessible: true, alt: name, 'aria-label': name, role: role as 'img' | undefined } as const);

export function Picture({ uri, alt, label, objectFit, role, testID, shown, fadeMs, onLoad, onError }: PictureProps) {
  const opacity = useFade(shown, fadeMs);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <RNImage
        source={{ uri }}
        {...nameProps(label || alt, role)}
        resizeMode={LAZY_IMAGE_RESIZE_MODE[objectFit]}
        onLoad={onLoad}
        onError={onError}
        testID={testID}
        style={styles.fill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
