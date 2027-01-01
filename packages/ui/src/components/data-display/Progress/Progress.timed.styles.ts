import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { keyframes } from '@mui/material/styles/index.js';

import { getColorFromTheme } from './Progress.styles';
import { timedTrack, type TimedFill } from './Progress.timed';
import { wordHere } from '../../../tokens/words-on-fill';

const fill = keyframes`
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
`;

/** The track and the bar of a linear progress that fills by itself over `fillMs`. */
export const timedFillStyles = (
  theme: Theme,
  { fillMs, paused, track, steps }: TimedFill & { steps?: number },
): CSSObject => {
  if (fillMs === undefined) return {};
  const name = timedTrack(track);

  return {
    ...(name && {
      backgroundColor: name === 'divider' ? theme.palette.divider : getColorFromTheme(theme, name).main,
    }),
    '& .MuiLinearProgress-bar': {
      // The track clips the start; the moving edge is straight, so scaling does not bend it.
      borderRadius: 0,
      transition: 'none',
      animation: `${fill} ${fillMs}ms linear forwards`,
      ...(paused && {
        animationPlayState: 'paused',
        background: wordHere(theme, 'secondary'),
      }),
      '@media (prefers-reduced-motion: reduce)': {
        animationTimingFunction: `steps(${steps})`,
      },
    },
  };
};
