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

type Limits = Pick<ImageProps, 'src' | 'width' | 'height' | 'maxWidth' | 'maxHeight'>;

/** Whether the picture is drawn under limits alone: one is set, and no side of the box is. */
const isLimited = ({ width, height, maxWidth, maxHeight }: Limits): boolean =>
  width === undefined && height === undefined && (maxWidth !== undefined || maxHeight !== undefined);

/**
 * The size a limited picture is drawn at: its own, asked from the device and
 * scaled down to the limits. `undefined` until the device answers, when it
 * cannot read the picture, and for a picture with a box of its own.
 */
function useFittedSize(props: Limits): PictureSize | undefined {
  const { src, maxWidth, maxHeight } = props;
  const limited = isLimited(props);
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
  return limited && measured?.src === src ? fitWithin(measured.size, maxWidth, maxHeight) : undefined;
}

type Box = Pick<ImageProps, 'width' | 'height' | 'aspectRatio' | 'maxWidth' | 'maxHeight'>;

/** The box drawn: the one asked for, else the fitted size, else the limits; with none, the parent's width. */
function boxOf({ width, height, aspectRatio, maxWidth, maxHeight }: Box, fitted: PictureSize | undefined) {
  const unsized = aspectRatio === undefined ? ('100%' as const) : undefined;
  return {
    width: width ?? fitted?.width ?? maxWidth ?? unsized,
    height: height ?? fitted?.height ?? maxHeight,
    aspectRatio,
  };
}

/** How a named picture and a decorative one are told to assistive technology. */
function namingOf(alt: string) {
  return isDecorative(alt)
    ? ({ accessible: false, 'aria-hidden': true } as const)
    : ({ alt, accessible: true, 'aria-label': alt, role: 'img' } as const);
}

/**
 * A picture on `react-native`'s `Image`. A device image has no natural size
 * until it loads, so a box with neither `width` nor `aspectRatio` fills its
 * parent's width. Under `maxWidth` or `maxHeight` the picture's own size is
 * asked for, and until it is known the box is the limits themselves.
 * `loading` and `inline` are the web's: a device loads on mount and has no
 * inline layout.
 */
export function Image({ src, alt, fit = IMAGE_DEFAULT_FIT, radius = 'none', onLoad, onError, ...rest }: ImageProps): React.JSX.Element {
  const fitted = useFittedSize({ src, ...rest });
  return (
    <RNImage
      source={{ uri: src }}
      {...namingOf(alt)}
      resizeMode={NATIVE_RESIZE_MODE[fit]}
      onLoad={onLoad}
      onError={onError}
      testID={resolveTestId(rest, IMAGE_TEST_ID)}
      style={{ ...boxOf(rest, fitted), borderRadius: IMAGE_RADIUS[radius], overflow: 'hidden' }}
    />
  );
}

(Image as InlineLevel).inlineLevel = false;
