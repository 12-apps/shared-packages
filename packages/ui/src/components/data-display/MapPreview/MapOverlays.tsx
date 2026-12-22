import { useTheme } from '@mui/material/styles/index.js';
import type { CSSProperties, FC } from 'react';
import React from 'react';

import { HEAT, ROUTE } from './MapPreview.metrics';
import type { HeatmapPoint } from './MapPreview.types';

const OVERLAY_STYLE: CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  zIndex: 1,
};

export interface HeatmapOverlayProps {
  points: HeatmapPoint[];
  /** The drawing's user-space extent — the `viewBox`, not a CSS size. */
  viewBox: { width: number; height: number };
}

// Each point's weight drives both its radius and its opacity, so denser areas
// read hotter where circles overlap.
export const HeatmapOverlay: FC<HeatmapOverlayProps> = ({ points, viewBox }) => {
  const theme = useTheme();
  const { width, height } = viewBox;

  if (points.length === 0) return null;

  return (
    <svg style={OVERLAY_STYLE} viewBox={`0 0 ${width} ${height}`}>
      {points.map((point, index) => (
        <circle
          key={`${point.lat}-${point.lng}-${index}`}
          cx={width / 2 + point.lng * HEAT.unitsPerDegree}
          cy={height / 2 - point.lat * HEAT.unitsPerDegree}
          r={HEAT.maxRadius * point.weight}
          fill={theme.palette.error.main}
          opacity={HEAT.maxOpacity * point.weight}
        />
      ))}
    </svg>
  );
};

export const RouteOverlay: FC<{ color: string }> = ({ color }) => {
  const theme = useTheme();

  return (
    <svg style={OVERLAY_STYLE} viewBox={ROUTE.viewBox}>
      <path
        d={ROUTE.d}
        stroke={color || theme.palette.primary.main}
        strokeWidth={ROUTE.strokeWidth}
        fill="none"
        strokeDasharray={ROUTE.dash}
        opacity={ROUTE.opacity}
      >
        <animate
          attributeName="stroke-dashoffset"
          values={`0;${ROUTE.march.distance}`}
          dur={`${ROUTE.march.ms / 1000}s`}
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
};
