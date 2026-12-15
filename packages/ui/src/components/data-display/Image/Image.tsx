import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { IMAGE_DEFAULT_FIT, IMAGE_RADIUS, IMAGE_TEST_ID, isDecorative } from './Image.metrics';
import type { ImageProps } from './Image.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

/**
 * A picture: an `<img>` sized, fitted and rounded from neutral props. Sizes
 * are design px, drawn through the theme's type scale as every ui size is.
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
  const theme = useTheme();
  const decorative = isDecorative(alt);
  const length = (px: number | undefined): string | undefined => (px === undefined ? undefined : rem(theme, px));
  return (
    <img
      src={src}
      alt={decorative ? '' : alt}
      aria-hidden={decorative ? true : undefined}
      loading="lazy"
      decoding="async"
      onLoad={onLoad}
      onError={onError}
      data-testid={resolveTestId(ids, IMAGE_TEST_ID)}
      style={{
        display: 'block',
        maxWidth: '100%',
        objectFit: fit,
        borderRadius: radius === 'full' ? '50%' : rem(theme, IMAGE_RADIUS[radius]),
        aspectRatio,
        width: length(width),
        height: height === undefined && aspectRatio === undefined ? 'auto' : length(height),
      }}
    />
  );
}
