import type { CSSProperties } from 'react';

import type {
  CarouselArrowsBaseProps,
  CarouselBaseProps,
  CarouselIndicatorsBaseProps,
  CarouselThumbnailsBaseProps,
} from './Carousel.base';

export type { CarouselItem } from './Carousel.base';

/** What only the web's parts take, over the neutral contract. */
interface WebStyling {
  className?: string;
  style?: CSSProperties;
}

export interface CarouselProps extends CarouselBaseProps, WebStyling {}

export interface CarouselIndicatorsProps extends CarouselIndicatorsBaseProps, WebStyling {}

export interface CarouselArrowsProps extends CarouselArrowsBaseProps, WebStyling {}

export interface CarouselThumbnailsProps extends CarouselThumbnailsBaseProps, WebStyling {}
