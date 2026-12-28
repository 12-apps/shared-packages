import type { ImageLoadEventData, ImageErrorEventData, NativeSyntheticEvent, StyleProp, ViewStyle } from 'react-native';

import type { LazyImageBaseProps } from './LazyImage.base';

export type {
  LazyImageBaseProps,
  LazyImageLoadingState,
  LazyImageObjectFit,
  LazyImageState,
} from './LazyImage.base';

/** The native `LazyImage`: the shared contract, React Native's events and `style`. */
export interface LazyImageProps extends LazyImageBaseProps {
  onLoad?: (event: NativeSyntheticEvent<ImageLoadEventData>) => void;
  onError?: (event: NativeSyntheticEvent<ImageErrorEventData>) => void;
  /** The box the picture sits in. */
  style?: StyleProp<ViewStyle>;
}
