import { styled } from '@mui/material/styles/index.js';
import type { JSX } from 'react';

import { animationFor } from './AnimatedIcon.styles';
import type { AnimatedIconProps } from './AnimatedIcon.types';

type Motion = Required<Pick<AnimatedIconProps, 'variant' | 'duration' | 'delay' | 'loop'>>;

const Moving = styled('span', { shouldForwardProp: (prop) => prop !== 'motion' })<{ motion: Motion }>(({ theme, motion }) => ({
  display: 'inline-flex',
  animation: animationFor(theme, motion.variant, motion.duration, motion.delay, motion.loop),
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}));

interface MovingContentProps extends Motion, Pick<AnimatedIconProps, 'children' | 'aria-label' | 'className' | 'style' | 'dataTestId'> {}

/** `size="content"`: the motion alone, around whatever is inside. It sizes, colours and names nothing. */
export function MovingContent({ variant, duration, delay, loop, children, dataTestId, 'aria-label': label, className, style }: MovingContentProps): JSX.Element {
  return (
    <Moving motion={{ variant, duration, delay, loop }} className={className} style={style} role={label ? 'img' : undefined} aria-label={label} data-testid={dataTestId}>
      {children}
    </Moving>
  );
}
