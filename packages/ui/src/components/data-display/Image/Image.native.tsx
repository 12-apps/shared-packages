import * as React from 'react';
import { Image as RNImage } from 'react-native';

import {
  fitWithin,
  IMAGE_DEFAULT_FIT,
  IMAGE_RADIUS,
  IMAGE_TEST_ID,
  isDecorative,
  NATIVE_RESIZE_MODE,
  type PictureSize,
} from './Image.metrics';
import type { ImageProps } from './Image.types.native';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * A picture on `react-native`'s `Image`. A device image has no natural size
 * until it loads, so a box with neither `width` nor `aspectRatio` fills its
 * parent's width. Under `maxWidth` or `maxHeight` the picture's own size is
 * asked for, and until it is known the box is the limits themselves.
 */
export function Image({
  src,
  alt,
  width,
  height,
  aspectRatio,
  maxWidth,
  maxHeight,
  fit = IMAGE_DEFAULT_FIT,
  radius = 'none',
  // The web's two: a device loads on mount and has no inline layout.
  loading: _loading,
  inline: _inline,
  onLoad,
  onError,
  ...ids
}: ImageProps): React.JSX.Element {
  const decorative = isDecorative(alt);
  const limited = (maxWidth !== undefined || maxHeight !== undefined) && width === undefined && height === undefined;
  const [measured, setMeasured] = React.useState<{ src: string; size: PictureSize } | null>(null);
  React.useEffect(() => {
    if (!limited) return undefined;
    let current = true;
    RNImage.getSize(
      src,
      (naturalWidth, naturalHeight) => {
        if (current && naturalWidth > 0 && naturalHeight > 0) {
          setMeasured({ src, size: { width: naturalWidth, height: naturalHeight } });
        }
      },
      // A picture that cannot be read keeps the box of its limits; `onError` reports it.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [limited, src]);
  const fitted = limited && measured?.src === src ? fitWithin(measured.size, maxWidth, maxHeight) : undefined;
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
        width: width ?? fitted?.width ?? maxWidth ?? (aspectRatio === undefined ? '100%' : undefined),
        height: height ?? fitted?.height ?? maxHeight,
        aspectRatio,
        borderRadius: IMAGE_RADIUS[radius],
        overflow: 'hidden',
      }}
    />
  );
}

(Image as InlineLevel).inlineLevel = false;
