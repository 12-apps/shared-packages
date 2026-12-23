import type React from 'react';

import type { LazyImageBaseProps } from './LazyImage.base';

export type { LazyImageLoadingState, LazyImageObjectFit, LazyImageState } from './LazyImage.base';

export interface LazyImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, keyof LazyImageBaseProps | 'onLoad' | 'onError'>,
    LazyImageBaseProps {
  /**
   * Callback when image loads successfully
   */
  onLoad?: (event: React.SyntheticEvent<HTMLImageElement>) => void;

  /**
   * Callback when image fails to load
   */
  onError?: (event: React.SyntheticEvent<HTMLImageElement>) => void;

  /**
   * Inline CSS for the `<img>` (its `style`), not MUI's `sx`: theme values and
   * nested selectors such as `'&:hover'` do not apply. The image's box clips
   * anything painted outside the image, such as a shadow, so put those on a
   * wrapping element. While a placeholder is up (`loadingState="placeholder"`),
   * the image is laid over it, so its `position`, `inset`, `width` and `height`
   * are fixed until the placeholder retires; the rest applies throughout.
   */
  sx?: React.CSSProperties;

  /**
   * CSS class name
   */
  className?: string;
}
