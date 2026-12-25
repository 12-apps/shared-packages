import Box from '@mui/material/Box/index.js';
import { keyframes, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  CORNER_SEAL_EXIT,
  CORNER_SEAL_IN,
  CORNER_SEAL_LEAVE,
  CORNER_SEAL_SHADOW,
  CORNER_SEAL_TILT_DEG,
  CORNER_SEAL_Z_INDEX,
  cornerSealMotion,
  cornerSealOrigin,
  type CornerSealMotion,
} from './CornerSeal.metrics';
import type { CornerSealNarrow, CornerSealProps } from './CornerSeal.types';
import { resolveTestId } from '../../../platform/test-id';
import { shadowInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { containerIdent } from '../../layout/Box/box-below';

/** Motion only for a reader who has not asked for less: with less, the seal stands still at rest. */
const MOTION = '@media (prefers-reduced-motion: no-preference)';

const REST = `rotate(${CORNER_SEAL_TILT_DEG}deg)`;

const popIn = keyframes`
  from { transform: ${REST} scale(${CORNER_SEAL_IN.fromScale}); opacity: 0; }
  to { transform: ${REST} scale(1); opacity: 1; }
`;

const leave = keyframes`
  to { transform: ${REST} scale(${CORNER_SEAL_LEAVE.toScale}); opacity: 0; }
`;

/** The hop's distances go through the type scale, so the keyframe is the theme's. */
const hop = (theme: Theme) => {
  const { peak, end, peakAt } = CORNER_SEAL_EXIT;
  return keyframes`
    0% { transform: ${REST}; opacity: 1; }
    ${peakAt * 100}% { transform: translateY(${rem(theme, peak.y)}) rotate(${peak.rotateDeg}deg) scale(${peak.scale}); opacity: 1; }
    100% { transform: translate(${rem(theme, end.x)}, ${rem(theme, end.y)}) rotate(${end.rotateDeg}deg) scale(${end.scale}); opacity: 0; }
  `;
};

/** The CSS `animation` of a movement; `none` writes nothing. */
function animationOf(motion: CornerSealMotion, leaveMs: number | undefined, theme: Theme): string | undefined {
  if (motion === 'in') return `${popIn} ${CORNER_SEAL_IN.durationMs}ms cubic-bezier(${CORNER_SEAL_IN.curve.join(',')}) both`;
  if (motion === 'leave') return `${leave} ${leaveMs}ms ease-in forwards`;
  if (motion === 'exit') return `${hop(theme)} ${CORNER_SEAL_EXIT.durationMs}ms ease-in forwards`;
  return undefined;
}

/** `narrow`: the closer left offset, asked of the container's width as `Box`'s `below` asks it. */
function narrowSx(narrow: CornerSealNarrow | undefined, theme: Theme): Record<string, { left: string }> {
  if (narrow === undefined) return {};
  const name = narrow.container === undefined ? '' : `${containerIdent(narrow.container)} `;
  return { [`@container ${name}(width < ${rem(theme, narrow.width)})`]: { left: rem(theme, narrow.left) } };
}

/**
 * A small drawing pinned over its parent's top-left corner, tilted, with a
 * shadow that follows the drawing's outline. The parent is
 * `position="relative"` and must not clip. It takes no pointer, and can pop
 * in, fade out and hop away.
 */
export const CornerSeal: React.FC<CornerSealProps> = ({
  children,
  top,
  left,
  narrow,
  origin,
  phase = 'shown',
  entrance = false,
  popIn: popsIn = true,
  leaveMs,
  decorative = true,
  kind,
  ...testIdProps
}) => {
  const motion = cornerSealMotion({ phase, entrance, popIn: popsIn, leaveMs });
  return (
    <Box
      aria-hidden={decorative ? true : undefined}
      data-testid={resolveTestId(testIdProps)}
      data-seal={kind}
      data-seal-phase={phase}
      data-seal-motion={entrance ? 'auto' : 'none'}
      sx={(theme: Theme) => {
        const animation = animationOf(motion, leaveMs, theme);
        return {
          position: 'absolute',
          top: rem(theme, top),
          left: rem(theme, left),
          zIndex: CORNER_SEAL_Z_INDEX,
          lineHeight: 0,
          pointerEvents: 'none',
          transform: REST,
          transformOrigin: cornerSealOrigin(origin),
          filter: `drop-shadow(${rems(theme, 0, CORNER_SEAL_SHADOW.offsetY, CORNER_SEAL_SHADOW.blur)} ${shadowInk(theme, CORNER_SEAL_SHADOW.alpha)})`,
          // Out of a drag's picture only: Chromium sizes the ghost by the dragged box AND its
          // descendants', so a seal reaching above its card would grow the ghost a strip.
          '&:-webkit-drag': { display: 'none' },
          ...narrowSx(narrow, theme),
          ...(animation === undefined ? {} : { [MOTION]: { animation } }),
        };
      }}
    >
      {children}
    </Box>
  );
};
