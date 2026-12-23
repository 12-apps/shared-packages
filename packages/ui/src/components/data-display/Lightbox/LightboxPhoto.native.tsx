import * as React from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  type ImageLoadEvent,
  type LayoutChangeEvent,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import { PANEL, PHOTO_BOX } from './Lightbox.metrics';
import { wordsInk } from './Lightbox.paint.native';
import { Icon } from '../../../icons/Icon.native';
import type { IconName } from '../../../icons/paths.generated';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

type TestId = (suffix: string) => string;

interface Size {
  width: number;
  height: number;
}
interface Point {
  x: number;
  y: number;
}

/** How far a finger moves, in dp, before it is a drag and not a tap. */
const TAP_SLOP = 8;
/** Two taps this close together, in ms, are a double tap. */
const DOUBLE_TAP_MS = 300;
/** What stands in for a photo or a video. */
const STAND_IN_GLYPH = 64;

const useNativeDriver = Platform.OS !== 'web';
// In a browser the page would take the drag that pans the photo.
const webTouch = (Platform.OS === 'web' ? { touchAction: 'pinch-zoom', userSelect: 'none' } : null) as ViewStyle | null;

/**
 * How far a photo may be moved from the middle, each way: until its own edge
 * meets the edge of the box it was fitted in, and not at all on a side where it
 * still fits. Before the photo's size is known it is taken to fill the box.
 */
export function panLimit(box: Size, photo: Size | null, zoom: number): Point {
  const fit = photo ? Math.min(box.width / photo.width, box.height / photo.height) : 1;
  const { width, height } = photo ?? box;
  const room = (length: number, boxLength: number): number => Math.max(0, (length * fit * zoom - boxLength) / 2);
  return { x: room(width, box.width), y: room(height, box.height) };
}

const hold = ({ x, y }: Point, limit: Point): Point => ({
  x: Math.max(-limit.x, Math.min(limit.x, x)),
  y: Math.max(-limit.y, Math.min(limit.y, y)),
});

/** A device tells the photo's size; react-native-web hands over the browser's own event, whose target is the `img`. */
function loadedSize({ nativeEvent }: ImageLoadEvent): Size | null {
  const { source, target } = nativeEvent as unknown as {
    source?: Size;
    target?: { naturalWidth?: number; naturalHeight?: number };
  };
  const width = source?.width ?? target?.naturalWidth;
  const height = source?.height ?? target?.naturalHeight;
  return width && height ? { width, height } : null;
}

/** The photo's scale and place: a zoom step moves both, a finger moves the place, a rotation holds it inside again. */
function useZoomAndPan(zoom: number, duration: number) {
  const [scale] = React.useState(() => new Animated.Value(zoom));
  const [place] = React.useState(() => new Animated.ValueXY());
  const at = React.useRef<Point>({ x: 0, y: 0 });
  const box = React.useRef<Size>({ width: 0, height: 0 });
  const photo = React.useRef<Size | null>(null);

  const panTo = React.useCallback(
    (to: Point) => {
      at.current = hold(to, panLimit(box.current, photo.current, zoom));
      place.setValue(at.current);
    },
    [zoom, place],
  );

  React.useEffect(() => {
    at.current = hold(at.current, panLimit(box.current, photo.current, zoom));
    const move = { duration, easing: Easing.ease, useNativeDriver };
    const animation = Animated.parallel(
      [Animated.timing(scale, { toValue: zoom, ...move }), Animated.timing(place, { toValue: at.current, ...move })],
      // `panTo` ends the move of the place, and the scale still has its step to finish.
      { stopTogether: false },
    );
    animation.start();
    return () => animation.stop();
  }, [zoom, duration, scale, place]);

  const onLayout = ({ nativeEvent }: LayoutChangeEvent): void => {
    const { width, height } = nativeEvent.layout;
    box.current = { width, height };
    panTo(at.current);
  };
  const onSize = React.useCallback((size: Size | null) => {
    photo.current = size;
  }, []);

  return { style: { transform: [...place.getTranslateTransform(), { scale }] }, at, panTo, onLayout, onSize };
}

interface TouchInput {
  onDoubleTap: () => void;
  at: React.RefObject<Point>;
  panTo: (to: Point) => void;
}

/**
 * One finger on the photo. Two taps are a double tap, and a drag pans it as far
 * as `panLimit` lets it: nowhere at 1x, where the drag belongs to the swipe on the view around, which
 * takes the touch from here.
 */
function usePhotoTouch(input: TouchInput) {
  // Read as the finger moves, so a zoom step never rebuilds the responder under it.
  const latest = React.useRef(input);
  React.useLayoutEffect(() => {
    latest.current = input;
  });

  const [handlers] = React.useState(() => {
    let from: Point = { x: 0, y: 0 };
    let isTap = false;
    let lastTapAt: number | null = null;

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        from = latest.current.at.current;
        isTap = true;
      },
      onPanResponderStart: (_event, { numberActiveTouches }) => {
        if (numberActiveTouches > 1) isTap = false;
      },
      onPanResponderMove: (_event, { dx, dy }) => {
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= TAP_SLOP) isTap = false;
        latest.current.panTo({ x: from.x + dx, y: from.y + dy });
      },
      onPanResponderRelease: ({ nativeEvent: { timestamp } }) => {
        const isSecondTap = isTap && lastTapAt !== null && timestamp - lastTapAt < DOUBLE_TAP_MS;
        lastTapAt = isTap && !isSecondTap ? timestamp : null;
        if (isSecondTap) latest.current.onDoubleTap();
      },
    }).panHandlers;
  });
  return handlers;
}

/** A glyph and words where a picture cannot be drawn. */
function StandIn({ glyph, label, testID }: { glyph: IconName; label: string; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={testID} role="img" accessible aria-label={label} style={styles.standIn}>
      <Icon name={glyph} size={STAND_IN_GLYPH} color={wordsInk(theme)} />
      <Text style={[muiTypeStyle(theme, 'body1'), styles.standInWords, { color: wordsInk(theme) }]}>{label}</Text>
    </View>
  );
}

/** The build has no player: a video is named, and shown to be one. */
export const LightboxVideo = ({ label, testId }: { label: string; testId: TestId }): React.JSX.Element => (
  <StandIn glyph="PlayArrow" label={label} testID={testId('video')} />
);

export interface LightboxPhotoProps {
  src: string;
  label: string;
  zoom: number;
  /** How long a zoom step takes to show, in ms. */
  duration: number;
  testId: TestId;
  onDoubleTap: () => void;
  /** `true` when the photo does not come, `false` once it is no longer the one shown. */
  onFailedChange: (failed: boolean) => void;
}

/** One photo, from its spinner to what is said when it does not come. A new photo is a new one of these. */
export function LightboxPhoto({ src, label, zoom, duration, testId, onDoubleTap, onFailedChange }: LightboxPhotoProps): React.JSX.Element {
  const [status, setStatus] = React.useState<'loading' | 'loaded' | 'failed'>('loading');
  const theme = useUiTheme();
  const { style, at, panTo, onLayout, onSize } = useZoomAndPan(zoom, duration);
  const touch = usePhotoTouch({ onDoubleTap, at, panTo });

  // The same functions on every render: react-native-web loads the photo again when one changes.
  const onLoad = React.useCallback(
    (event: ImageLoadEvent) => {
      onSize(loadedSize(event));
      setStatus('loaded');
    },
    [onSize],
  );
  const onError = React.useCallback(() => setStatus('failed'), []);

  // Before the paint, so the zoom buttons go and come with the picture.
  React.useLayoutEffect(() => {
    if (status !== 'failed') return undefined;
    onFailedChange(true);
    return () => onFailedChange(false);
  }, [status, onFailedChange]);

  if (status === 'failed') return <StandIn glyph="BrokenImage" label={label} testID={testId('image')} />;
  return (
    <>
      <View {...touch} onLayout={onLayout} style={[styles.box, webTouch]}>
        <Animated.View testID={testId('image')} style={[styles.fill, style]}>
          <Image
            source={{ uri: src }}
            resizeMode="contain"
            fadeDuration={0}
            role="img"
            accessible
            aria-label={label}
            onLoad={onLoad}
            onError={onError}
            style={styles.fill}
          />
        </Animated.View>
      </View>
      {status === 'loading' && (
        <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, styles.loading]}>
          <ActivityIndicator testID={testId('loading')} size={Platform.OS === 'ios' ? 'large' : 40} color={wordsInk(theme)} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  box: { width: PHOTO_BOX.width, height: PHOTO_BOX.height },
  fill: { width: '100%', height: '100%' },
  loading: { alignItems: 'center', justifyContent: 'center' },
  standIn: { maxWidth: PANEL.captionMaxWidth, alignItems: 'center', gap: PANEL.stripGap },
  standInWords: { textAlign: 'center' },
});
