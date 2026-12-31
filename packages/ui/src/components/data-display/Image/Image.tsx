import { useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { IMAGE_DEFAULT_FIT, IMAGE_RADIUS, IMAGE_TEST_ID, isDecorative } from './Image.metrics';
import type { ImageProps } from './Image.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

type Box = Pick<ImageProps, 'width' | 'height' | 'aspectRatio' | 'maxWidth' | 'maxHeight' | 'radius' | 'inline'>;

/** The `<img>`'s box: its size or its limits, its corner, and whether it takes a line of its own. */
function boxStyle(theme: Theme, { width, height, aspectRatio, maxWidth, maxHeight, radius = 'none', inline }: Box): React.CSSProperties {
  const length = (px: number | undefined): string | undefined => (px === undefined ? undefined : rem(theme, px));
  return {
    display: inline ? undefined : 'block',
    maxWidth: maxWidth === undefined ? '100%' : length(maxWidth),
    maxHeight: length(maxHeight),
    borderRadius: radius === 'full' ? '50%' : rem(theme, IMAGE_RADIUS[radius]),
    aspectRatio,
    width: length(width),
    height: height === undefined && aspectRatio === undefined ? 'auto' : length(height),
  };
}

/** A lazy picture waits and decodes off the main thread; an eager one is a plain `<img>`, fetched and decoded as the browser does unasked. */
const FETCHING = {
  lazy: { loading: 'lazy', decoding: 'async' },
  eager: {},
} as const;

/**
 * A picture: an `<img>` sized, fitted and rounded from neutral props. Sizes
 * are design px, drawn through the theme's type scale as every ui size is.
 */
export function Image({ src, alt, fit = IMAGE_DEFAULT_FIT, loading = 'lazy', onLoad, onError, ...rest }: ImageProps): React.JSX.Element {
  const theme = useTheme();
  const decorative = isDecorative(alt);
  return (
    <img
      src={src}
      alt={decorative ? '' : alt}
      aria-hidden={decorative ? true : undefined}
      {...FETCHING[loading]}
      onLoad={onLoad}
      onError={onError}
      data-testid={resolveTestId(rest, IMAGE_TEST_ID)}
      style={{ ...boxStyle(theme, rest), objectFit: fit }}
    />
  );
}
