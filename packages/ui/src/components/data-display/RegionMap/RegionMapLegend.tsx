import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { rem } from '../../../tokens/relative';

import { REGION_MAP_METRICS } from './RegionMap.metrics';
import type { RegionMapCopy } from './RegionMap.types';

const M = REGION_MAP_METRICS.legend;

/** What the hatch, the dashed circle and the dot mean — in words. */
export function RegionMapLegend({
  copy,
  outermostMetres,
  showCenter,
  theme,
  testId,
}: {
  copy: RegionMapCopy;
  outermostMetres: number | null;
  showCenter: boolean;
  theme: Theme;
  testId: string;
}): React.JSX.Element {
  const swatch = rem(theme, M.swatch);
  const { palette } = theme;
  const stripe = rem(theme, M.stripe);
  return (
    <Box
      data-testid={`${testId}-legend`}
      sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mt: 1, alignItems: 'center' }}
    >
      <LegendItem text={copy.legendExcluded}>
        <Box
          component="span"
          sx={{
            width: swatch,
            height: swatch,
            border: 1,
            borderColor: 'text.secondary',
            borderRadius: 0.5,
            background: `repeating-linear-gradient(135deg, ${palette.text.secondary} 0 ${stripe}, ${alpha(palette.text.primary, REGION_MAP_METRICS.hatch.groundAlpha)} ${stripe} ${rem(theme, M.stripePitch)})`,
          }}
        />
      </LegendItem>
      {outermostMetres !== null && (
        <LegendItem text={copy.legendCircle(outermostMetres)}>
          <Box
            component="span"
            sx={{
              width: swatch,
              height: swatch,
              borderWidth: stripe,
              borderStyle: 'dashed',
              borderColor: 'info.main',
              borderRadius: '50%',
            }}
          />
        </LegendItem>
      )}
      {showCenter && (
        <LegendItem text={copy.legendCenter}>
          <Box
            component="span"
            sx={{ width: rem(theme, M.dot), height: rem(theme, M.dot), bgcolor: 'primary.main', borderRadius: '50%' }}
          />
        </LegendItem>
      )}
    </Box>
  );
}

function LegendItem({ text, children }: { text: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      {children}
      <Typography component="span" variant="caption" color="text.secondary">
        {text}
      </Typography>
    </Box>
  );
}
