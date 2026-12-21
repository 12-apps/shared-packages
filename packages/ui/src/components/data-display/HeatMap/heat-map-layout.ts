/**
 * The web's heat-map layout (FUT-4063): the shared decision, fed the theme's
 * rem scale and what the figures MEASURE in the table's own font.
 */
import { useTheme } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import React from 'react';

import { remPx } from '../../../tokens/relative';
import { heatMapLayout, type HeatMapData, type HeatMapLayout } from './heat-map-layout.base';
import { createTextMeasure } from './heat-map-measure';

/** How the grid is drawn at the container's measured width (0 until it has one). */
export function useHeatMapLayout(
  ref: React.RefObject<HTMLDivElement | null>,
  width: number,
  data: HeatMapData,
): HeatMapLayout {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });
  const element = ref.current;
  const measure = React.useMemo(() => createTextMeasure(element), [element, width]);
  return heatMapLayout(
    data,
    { available: width, narrow },
    {
      scale: (px) => remPx(theme, px),
      measure,
      boldWeight: theme.typography.fontWeightBold as number,
      mediumWeight: theme.typography.fontWeightMedium as number,
    },
  );
}
