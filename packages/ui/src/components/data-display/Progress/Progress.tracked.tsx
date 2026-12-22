import Box from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { CIRCULAR_VIEWBOX, circularRadius } from './Progress.metrics';
import { getColorFromTheme } from './Progress.styles';
import type { ProgressProps, ProgressTrackColor } from './Progress.types';

export type RootStyling = Pick<ProgressProps, 'className' | 'style' | 'sx'>;

/** What a caller can style the root of the circular variant with. */
export type ArcProps = RootStyling & Pick<ProgressProps, 'classes'>;

// The arc fills the dial and has no box of its own. Inline, because a theme or
// a stylesheet can style MUI's root too, and would move the arc off its track.
const ARC_STYLE: React.CSSProperties = {
  position: 'relative',
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  margin: 0,
  padding: 0,
  border: 0,
  background: 'none',
};

/**
 * Splits what the caller passed between the dial's box and the arc. `classes`
 * goes both ways: MUI puts some of its keys on the root, the rest on the drawing.
 */
export const splitRootStyling = <P extends ArcProps>(
  { className, style, sx, classes, ...own }: P,
  variant: 'determinate' | 'indeterminate',
): { root: RootStyling; arc: ArcProps } => {
  const names = [classes?.root, classes?.[variant], classes?.colorPrimary, className];

  return {
    root: { className: names.filter(Boolean).join(' ') || undefined, style, sx },
    arc: {
      ...own,
      style: ARC_STYLE,
      classes: { ...classes, root: undefined, [variant]: undefined, colorPrimary: undefined },
    },
  };
};

/**
 * The ring behind the arc. MUI 6's `CircularProgress` draws one circle and has
 * no track of its own, so this is a sibling in MUI's own box: outside the
 * progressbar, where neither the spin, the pulse nor the glow reaches it.
 */
export const CircularTrack: React.FC<{ color: ProgressTrackColor; thickness: number; testId: string }> = ({
  color,
  thickness,
  testId,
}) => {
  const theme = useTheme();
  const half = CIRCULAR_VIEWBOX / 2;

  return (
    <Box
      component="svg"
      aria-hidden
      data-testid={testId}
      viewBox={`${half} ${half} ${CIRCULAR_VIEWBOX} ${CIRCULAR_VIEWBOX}`}
      sx={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
    >
      <circle
        cx={CIRCULAR_VIEWBOX}
        cy={CIRCULAR_VIEWBOX}
        r={circularRadius(thickness)}
        fill="none"
        stroke={color === 'divider' ? theme.palette.divider : getColorFromTheme(theme, color).main}
        strokeWidth={thickness}
      />
    </Box>
  );
};

/**
 * The box of a dial with a track. It takes the caller's root styling, so a
 * margin, an offset, a transform or a background acts once on track, arc and
 * centre together. The layer inside keeps the three on one square whatever
 * padding or `display` the caller gives the box.
 */
export const TrackedDial: React.FC<
  React.PropsWithChildren<RootStyling & { diameter: string; testId: string }>
> = ({ diameter, testId, className, style, sx, children }) => (
  <Box
    data-testid={testId}
    className={className}
    style={{ width: diameter, height: diameter, ...style }}
    sx={sx}
  >
    <Box sx={{ position: 'relative', display: 'flex', width: '100%', height: '100%' }}>{children}</Box>
  </Box>
);
