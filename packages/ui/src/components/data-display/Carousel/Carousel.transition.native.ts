import * as React from 'react';
import { Animated, Easing, Platform, type ViewStyle } from 'react-native';

import type { CarouselBaseProps } from './Carousel.base';

type Animation = NonNullable<CarouselBaseProps['animation']>;

interface Turn {
  active: number;
  /** The slide going away, drawn under the new one until the turn ends. */
  leaving: number | null;
  /** 0 to 1; a new value per turn, so the new slide's first frame is already at its start. */
  progress: Animated.Value;
}

/** One page turn at a time: nothing moves on mount, only when the slide changes. */
export function useSlideTurn(activeIndex: number, duration: number): Turn {
  const [turn, setTurn] = React.useState<Turn>(() => ({
    active: activeIndex,
    leaving: null,
    progress: new Animated.Value(1),
  }));

  if (turn.active !== activeIndex) {
    setTurn(
      duration === 0
        ? { active: activeIndex, leaving: null, progress: new Animated.Value(1) }
        : { active: activeIndex, leaving: turn.active, progress: new Animated.Value(0) },
    );
  }

  const { progress, leaving } = turn;
  const turning = leaving !== null;
  React.useEffect(() => {
    if (!turning) return undefined;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start(({ finished }) => {
      if (finished) setTurn((current) => (current.progress === progress ? { ...current, leaving: null } : current));
    });
    return () => animation.stop();
  }, [turning, progress, duration]);

  return turn;
}

export interface TrackSize {
  width: number;
  height: number;
}

/**
 * How the new slide comes in. As on the web, `slide` drops from the top edge
 * and `flip` comes from the right one: neither renderer has a real flip.
 */
export const enteringStyle = (
  animation: Animation,
  progress: Animated.Value,
  { width, height }: TrackSize,
): Animated.WithAnimatedObject<ViewStyle> => {
  const from = (offset: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] });
  if (animation === 'fade') return { opacity: progress };
  if (animation === 'zoom') return { transform: [{ scale: progress }] };
  if (animation === 'flip') return { transform: [{ translateX: from(width) }] };
  return { transform: [{ translateY: from(-height) }] };
};
