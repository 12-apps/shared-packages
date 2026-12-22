import * as React from 'react';
import { Image as RNImage } from 'react-native';

import { IMAGE_DEFAULT_FIT, IMAGE_RADIUS, IMAGE_TEST_ID, isDecorative, NATIVE_RESIZE_MODE } from './Image.metrics';
import type { ImageProps } from './Image.types.native';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * A picture on `react-native`'s `Image`. A device image has no natural size
 * until it loads, so a box with neither `width` nor `aspectRatio` fills its
 * parent's width.
 */
export function Image({
  src,
  alt,
  width,
  height,
  aspectRatio,
  fit = IMAGE_DEFAULT_FIT,
  radius = 'none',
  onLoad,
  onError,
  ...ids
}: ImageProps): React.JSX.Element {
  const decorative = isDecorative(alt);
  return (
    <RNImage
      source={{ uri: src }}
      alt={decorative ? undefined : alt}
      accessible={!decorative}
      aria-label={decorative ? undefined : alt}
      aria-hidden={decorative ? true : undefined}
      role={decorative ? undefined : 'img'}
      resizeMode={NATIVE_RESIZE_MODE[fit]}
      onLoad={onLoad}
      onError={onError}
      testID={resolveTestId(ids, IMAGE_TEST_ID)}
      style={{
        width: width ?? (aspectRatio === undefined ? '100%' : undefined),
        height,
        aspectRatio,
        borderRadius: IMAGE_RADIUS[radius],
        overflow: 'hidden',
      }}
    />
  );
}

(Image as InlineLevel).inlineLevel = false;
