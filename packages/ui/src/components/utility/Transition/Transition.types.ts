import type { TransitionProps } from '@mui/material/transitions/index.js';

import type { TransitionBaseProps } from './Transition.base';

export type { SlideDirection, TransitionVariant } from './Transition.base';

export interface CustomTransitionProps
  extends Omit<TransitionProps, 'children' | keyof TransitionBaseProps>,
    TransitionBaseProps {}
