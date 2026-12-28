import type { RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { ScrollAreaScrollToTop, ScrollAreaSharedProps } from './ScrollArea.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { ScrollAreaVariant, ScrollOrientation } from './ScrollArea.base';

/**
 * A size on a device: a number is dp, or a share of the parent when it is 1 or
 * less (but not 0), as on the web. CSS units have no meaning here.
 */
export type ScrollAreaSize = number | 'auto' | `${number}%`;

/** What native adds, and what it types its own way. */
export interface ScrollAreaNativeOwnProps {
  /** The view that scrolls: the vertical one when `orientation` is `both`. */
  scrollRef?: RefObject<ScrollView | null>;
  width?: ScrollAreaSize;
  height?: ScrollAreaSize;
  /** Maximum height before scrolling is enabled. */
  maxHeight?: ScrollAreaSize;
  /** Maximum width before scrolling is enabled. */
  maxWidth?: ScrollAreaSize;
  /** Fired while the content moves. With `both`, one event carries both positions. */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Room around the content, in steps of the theme's spacing. */
  contentPadding?: number;
  /** Places the area in its parent. */
  style?: StyleProp<ViewStyle>;
}

/**
 * The native `ScrollArea`. The scrollbar's look (`scrollbarSize`,
 * `scrollbarColor`, `scrollbarTrackColor`, `autoHide`, `autoHideDelay`),
 * `className` and `sx` are web-only.
 */
export type ScrollAreaProps = ScrollAreaSharedProps &
  ScrollAreaScrollToTop &
  ScrollAreaNativeOwnProps &
  TestIdProps &
  Omit<ViewProps, keyof ScrollAreaSharedProps | keyof ScrollAreaNativeOwnProps | keyof TestIdProps>;
