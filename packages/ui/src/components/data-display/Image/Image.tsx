import * as React from 'react';

import { IMAGE_DEFAULT_FIT, IMAGE_RADIUS, IMAGE_TEST_ID, isDecorative } from './Image.metrics';
import type { ImageProps } from './Image.types';
import { resolveTestId } from '../../../platform/test-id';

/** A picture: an `<img>` sized, fitted and rounded from neutral props. */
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
    <img
      src={src}
      alt={decorative ? '' : alt}
      aria-hidden={decorative ? true : undefined}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      onLoad={onLoad}
      onError={onError}
      data-testid={resolveTestId(ids, IMAGE_TEST_ID)}
      style={{
        display: 'block',
        maxWidth: '100%',
        objectFit: fit,
        borderRadius: IMAGE_RADIUS[radius],
        aspectRatio,
        height: height === undefined && aspectRatio === undefined ? 'auto' : height,
      }}
    />
  );
}
