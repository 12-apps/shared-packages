import * as React from 'react';

import type { BoxImageProps } from './BoxImage.types';
import { boxElement } from '../box-element';

/**
 * The layout `Box` as an `<img>`: nothing reset, no lazy loading and no
 * `object-fit`. For a picture sized and fitted by props, use `Image`.
 */
export const BoxImage: React.ForwardRefExoticComponent<BoxImageProps & React.RefAttributes<HTMLImageElement>> = React.forwardRef(
  (props: BoxImageProps, ref: React.Ref<HTMLImageElement>) => boxElement('img', props, ref),
);

BoxImage.displayName = 'BoxImage';
