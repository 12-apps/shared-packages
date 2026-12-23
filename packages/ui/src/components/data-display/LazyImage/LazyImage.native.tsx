import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { definedProps, LAZY_IMAGE_DEFAULTS, placeholderAxis, isFraction } from './LazyImage.base';
import { Fallback, Loading } from './LazyImage.indicators.native';
import { nativeLength } from './LazyImage.metrics';
import { Picture, type PictureSize } from './LazyImage.picture.native';
import { type ResolvedNativeProps, useLazyImageRequest } from './LazyImage.state.native';
import type { LazyImageProps } from './LazyImage.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import type { InlineLevel } from '../../../platform/inline-level';

type Axis = ViewStyle['width'];

/** A fraction is a share of the parent, as on the web; any other length is as given. */
const axisLength = (value: string | number | undefined): Axis =>
  isFraction(value) ? `${value * 100}%` : nativeLength(value);

/**
 * The box's own size. Set lengths rule, and the box is never wider than the
 * parent (on the web only the `<img>` has `max-width: 100%`, not its
 * container). A picture that loaded gives the box its shape, and its size when
 * neither axis is set. Until then (and behind a `ReactNode` fallback) the box
 * borrows the set axis, or the field height, so the request and what stands for
 * it have somewhere to be. A failure with no fallback leaves only what was set.
 */
function boxStyle(theme: UiTheme, props: ResolvedNativeProps, failed: boolean, size: PictureSize | null): ViewStyle {
  const width = nativeLength(props.width);
  const height = nativeLength(props.height);
  const set: ViewStyle = { width: axisLength(width), height: axisLength(height) };
  if ((width !== undefined && height !== undefined) || (failed && !props.fallback)) return set;
  if (size) {
    const unset = width === undefined && height === undefined;
    return {
      ...set,
      ...(unset ? { width: size.width } : null),
      aspectRatio: size.width / size.height,
    };
  }
  const axes = placeholderAxis<Axis>(width, height, {
    resolve: axisLength,
    field: fieldHeightPx(theme.fieldHeight),
    auto: undefined,
  });
  return { ...axes, aspectRatio: axes.aspectRatio ? 1 : undefined };
}

function LazyImageBox({ props }: { props: ResolvedNativeProps }): React.JSX.Element {
  const theme = useUiTheme();
  const request = useLazyImageRequest(props);
  const [placeholderSize, setPlaceholderSize] = React.useState<PictureSize | null>(null);
  const [fallbackSize, setFallbackSize] = React.useState<PictureSize | null>(null);
  const failed = request.status === 'error';
  // The box keeps the placeholder's shape until the fade over it has ended.
  const shape = (request.showPlaceholder && placeholderSize) || (failed ? fallbackSize : request.size);

  return (
    <View
      testID={props['data-testid']}
      onLayout={request.onLayout}
      style={[
        { maxWidth: '100%', overflow: 'hidden', borderRadius: nativeLength(props.borderRadius) as number | undefined },
        boxStyle(theme, props, failed, shape),
        props.style,
      ]}
    >
      {request.showLoading ? (
        <Loading
          props={props}
          kind={request.loadingState}
          onPlaceholderSize={setPlaceholderSize}
          onPlaceholderError={request.retirePlaceholder}
        />
      ) : null}
      {request.uri !== null && !failed ? (
        <Picture
          uri={request.uri}
          alt={props.alt}
          label={props['aria-label']}
          role={props.role}
          objectFit={props.objectFit}
          testID={`${props['data-testid']}-img`}
          shown={request.status === 'loaded'}
          fadeMs={props.fadeIn ? props.fadeInDuration : 0}
          onLoad={request.handleLoad}
          onError={request.handleError}
        />
      ) : null}
      {failed ? <Fallback props={props} onSize={setFallbackSize} /> : null}
    </View>
  );
}

/**
 * The native `LazyImage`: the web piece's loading states, fade, retry and error
 * fallback on `react-native`'s `Image`. What a device has no equivalent of
 * (`lazy`, `decoding`, `fetchPriority`, …) is in `NATIVE-NOTES.md`.
 */
export const LazyImage = React.memo<LazyImageProps>(function LazyImage(rawProps) {
  const props = { ...LAZY_IMAGE_DEFAULTS, ...definedProps(rawProps) } as ResolvedNativeProps;
  return <LazyImageBox key={`${props.src} ${props.srcSet ?? ''}`} props={props} />;
});

LazyImage.displayName = 'LazyImage';
(LazyImage as InlineLevel).inlineLevel = true;
