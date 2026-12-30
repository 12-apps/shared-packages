import * as React from 'react';
import { Image, View, type ImageLoadEvent } from 'react-native';

import type { StageShape } from './MediaStage.base';
import { BACKDROP_BLEED, BACKDROP_BLUR, BACKDROP_BRIGHTNESS, BACKDROP_DOWNSCALE, shapeOf, STAGE_IMAGE_TEST_ID } from './MediaStage.metrics';
import type { StageImageProps } from './MediaStage.types.native';
import { appSight } from './screen-sight.native';
import { FILL, sightStyle, spokenAs } from './stage-view.native';
import { createStallClock } from './stall-clock';
import { useAttempt, useLatest } from './use-attempt';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';
import { MEDIA_GROUND } from '../../../tokens/media-ground';

/** The web's blur after its scale-up: a device blurs the bitmap once, at its full size. */
const BLUR_RADIUS = BACKDROP_BLUR * BACKDROP_DOWNSCALE * BACKDROP_BLEED;

/** The web's `StageImage` on a device: React Native's own `Image`. */
export function StageImage(props: StageImageProps): React.JSX.Element {
  return <ImageAttempt key={props.src} {...props} />;
}

(StageImage as InlineLevel).inlineLevel = false;

/** One source's load: its first word, an error or a stall, and whether it is over. */
function useImageLoad({ src, stallSeconds, onLoad, onFail }: StageImageProps) {
  const [loaded, setLoaded] = React.useState(false);
  const { over, fail } = useAttempt(onFail);
  const latest = useLatest({ onLoad, stallSeconds });

  const waiting = !loaded && !over;
  React.useLayoutEffect(() => {
    if (!waiting) return undefined;
    if (src === '') {
      fail('error');
      return undefined;
    }
    const clock = createStallClock(appSight, () => (latest.current.stallSeconds ?? 0) * 1000, () => fail('stall'));
    clock.arm();
    return clock.dispose;
  }, [waiting, src, fail, latest]);
  const succeed = ({ nativeEvent }: ImageLoadEvent): void => {
    setLoaded(true);
    // React Native Web, which draws the native stories, sends the browser's event: no source in it.
    const source: Partial<StageShape> | undefined = nativeEvent.source;
    latest.current.onLoad?.(shapeOf(source?.width ?? 0, source?.height ?? 0));
  };
  return { over, fail, succeed };
}

function ImageAttempt(props: StageImageProps): React.JSX.Element {
  const { src, fit, alt, hidden, treatment = 'plain', stallSeconds: _stall, onLoad: _load, onFail: _fail, ...ids } = props;
  const { over, fail, succeed } = useImageLoad(props);

  const backdrop = treatment === 'backdrop';
  return (
    <View testID={resolveTestId(ids, STAGE_IMAGE_TEST_ID)} pointerEvents="none" {...spokenAs(backdrop ? undefined : alt)} style={[FILL, sightStyle(hidden === true || over)]}>
      {over || src === '' ? null : (
        <Image
          source={{ uri: src }}
          resizeMode={backdrop ? 'cover' : fit}
          blurRadius={backdrop ? BLUR_RADIUS : undefined}
          onLoad={succeed}
          onError={() => fail('error')}
          style={FILL}
        />
      )}
      {backdrop ? <View style={[FILL, { backgroundColor: MEDIA_GROUND, opacity: 1 - BACKDROP_BRIGHTNESS }]} /> : null}
    </View>
  );
}
