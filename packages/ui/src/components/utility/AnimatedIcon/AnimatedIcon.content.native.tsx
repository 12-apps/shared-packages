import * as React from 'react';
import { Animated } from 'react-native';

import type { AnimatedIconBaseProps } from './AnimatedIcon.base';
import { ANIMATED_ICON_KEYFRAMES, MS_PER_SECOND, type Keyframes } from './AnimatedIcon.metrics';
import { moves, opacityOf, transformOf, useKeyframeRun } from './AnimatedIcon.motion.native';
import type { AnimatedIconProps } from './AnimatedIcon.types.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId } from '../../../platform/test-id';

type MovingContentProps = AnimatedIconProps & Required<Pick<AnimatedIconBaseProps, 'variant' | 'duration' | 'delay' | 'loop'>>;

/** What the lap draws now: the turn and the fade. A box with no size of its own has no corner to move. */
const drawn = (keyframes: Keyframes, progress: Animated.Value) => ({
  ...(moves(keyframes, 'transform') && { transform: transformOf(keyframes, progress) }),
  ...(moves(keyframes, 'opacity') && { opacity: opacityOf(keyframes, progress) }),
});

/** `size="content"`: the motion alone, around whatever is inside. It sizes, colours and names nothing. */
export function MovingContent({ variant, duration, delay, loop, children, style, 'aria-label': label, ...rest }: MovingContentProps): React.JSX.Element {
  const keyframes = variant === 'none' ? null : ANIMATED_ICON_KEYFRAMES[variant];
  const moving = !useReducedMotion() && keyframes !== null;
  const { progress, running } = useKeyframeRun(moving, {
    restartOn: variant,
    durationMs: duration * (keyframes?.scale ?? 1) * MS_PER_SECOND,
    delayMs: delay * MS_PER_SECOND,
    loop,
  });
  return (
    <Animated.View style={[keyframes && running ? drawn(keyframes, progress) : null, style]} role={label ? 'img' : undefined} aria-label={label} testID={resolveTestId(rest)}>
      {children}
    </Animated.View>
  );
}
