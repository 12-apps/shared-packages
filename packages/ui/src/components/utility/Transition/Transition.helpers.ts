import type { Theme } from '@mui/material/styles/index.js';

import { pickDuration, pickEasing } from './Transition.base';
import type { CustomTransitionProps, TransitionVariant } from './Transition.types';

type Duration = NonNullable<CustomTransitionProps['duration']>;
type Easing = NonNullable<CustomTransitionProps['easing']>;

/** An explicit `duration` wins in either form; otherwise the variant picks one. */
export const transitionDuration = (
  theme: Theme,
  variant: TransitionVariant,
  duration?: Duration,
): Duration => pickDuration(theme.transitions.duration, variant, duration);

/** As above: an explicit `easing` wins, otherwise the variant picks one. */
export const transitionEasing = (
  theme: Theme,
  variant: TransitionVariant,
  easing?: Easing,
): Easing => pickEasing(theme.transitions.easing, variant, easing);
