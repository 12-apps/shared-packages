import type { StyleProp, ViewStyle } from 'react-native';

import type {
  CarouselArrowsBaseProps,
  CarouselBaseProps,
  CarouselIndicatorsBaseProps,
  CarouselThumbnailsBaseProps,
} from './Carousel.base';

export type { CarouselItem } from './Carousel.base';

/** React Native's own `style`, last on the element it names; there is no `className`. */
interface NativeStyling {
  style?: StyleProp<ViewStyle>;
}

/** The native `Carousel`: the shared contract, its `style` on the frame. */
export interface CarouselProps extends CarouselBaseProps, NativeStyling {}
export interface CarouselIndicatorsProps extends CarouselIndicatorsBaseProps, NativeStyling {}
export interface CarouselArrowsProps extends CarouselArrowsBaseProps, NativeStyling {}
export interface CarouselThumbnailsProps extends CarouselThumbnailsBaseProps, NativeStyling {}
