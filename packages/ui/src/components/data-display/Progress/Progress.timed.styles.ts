import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { alpha, keyframes } from '@mui/material/styles/index.js';

import { TRACK_ALPHA } from './Progress.metrics';
import { heldOnTrack } from './Progress.paint';
import { getColorFromTheme, trackPaint } from './Progress.styles';
import { timedTrack, type TimedFill } from './Progress.timed';
import type { ProgressVariant } from './Progress.types';

const fill = keyframes`
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
`;

/** The track and the bar of a linear progress that fills by itself over `fillMs`. */
export const timedFillStyles = (
  theme: Theme,
  { fillMs, paused, track, steps, variant, color }: TimedFill & { steps?: number; variant?: ProgressVariant; color: string },
): CSSObject => {
  if (fillMs === undefined) return {};
  const name = timedTrack(track);
  const palette = getColorFromTheme(theme, color);
  const ground = name ? trackPaint(theme, name) : alpha(palette.main, TRACK_ALPHA);
  const held = heldOnTrack(theme, ground);

  return {
    backgroundColor: ground,
    '& .MuiLinearProgress-bar': {
      // A gradient and a glass bar mix their colours with what lies under them: they keep their own.
      ...(variant === 'linear' && { backgroundColor: held(palette.main) }),
      // The track clips the start; the moving edge is straight, so scaling does not bend it.
      borderRadius: 0,
      transition: 'none',
      animation: `${fill} ${fillMs}ms linear forwards`,
      ...(paused && {
        animationPlayState: 'paused',
        background: held(theme.palette.text.secondary),
      }),
      '@media (prefers-reduced-motion: reduce)': {
        animationTimingFunction: `steps(${steps})`,
      },
    },
  };
};
