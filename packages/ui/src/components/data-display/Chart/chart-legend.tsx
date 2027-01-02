import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { sxRem } from '../../../tokens/relative';

export interface ChartLegendContentProps {
  payload?: Array<{ value?: string | number; color?: string; payload?: { strokeDasharray?: string | number } }>;
}

/**
 * A legend entry's mark: the colour square, or — for a series drawn DASHED
 * (FUT-145, a comparison period) — a short dashed rule, so the legend tells the
 * two lines apart by more than their colour.
 */
function legendSwatchSx(color: string | undefined, dashed: boolean): SxProps<Theme> {
  const ink = color ?? 'currentColor';
  if (dashed) {
    return { width: sxRem(16), height: 0, borderTopWidth: sxRem(2), borderTopStyle: 'dashed', borderTopColor: ink, flexShrink: 0 };
  }
  return { width: sxRem(10), height: sxRem(10), borderRadius: sxRem(2), backgroundColor: color, flexShrink: 0 };
}

/** The rows of a legend, its names in `word`. */
export const LegendNames = ({ payload, word }: ChartLegendContentProps & { word: string }): React.ReactElement | null => {
  if (!payload || payload.length === 0) return null;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, pt: 1 }}>
      {payload.map((entry, index) => (
        <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box
            component="span"
            data-legend-dashed={entry.payload?.strokeDasharray ? 'true' : undefined}
            sx={legendSwatchSx(entry.color, Boolean(entry.payload?.strokeDasharray))}
          />
          <Typography variant="caption" sx={{ color: word }}>
            {entry.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};
