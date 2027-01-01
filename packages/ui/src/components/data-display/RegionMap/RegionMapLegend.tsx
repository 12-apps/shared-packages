import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { rem } from '../../../tokens/relative';

import { aroundInk } from './RegionMap.ink';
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
  const ink = aroundInk(theme);
  const line = rem(theme, M.line);
  return (
    <Box
      data-testid={`${testId}-legend`}
      sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mt: 1, alignItems: 'center' }}
    >
      <LegendItem ink={ink.quiet} text={copy.legendExcluded}>
        <Box
          component="span"
          sx={{
            width: swatch,
            height: swatch,
            border: 1,
            borderColor: ink.line,
            borderRadius: 0.5,
            background: `repeating-linear-gradient(135deg, ${ink.line} 0 ${line}, ${ink.hatch} ${line} ${rem(theme, M.linePitch)})`,
          }}
        />
      </LegendItem>
      {outermostMetres !== null && (
        <LegendItem ink={ink.quiet} text={copy.legendCircle(outermostMetres)}>
          <Box
            component="span"
            sx={{
              width: swatch,
              height: swatch,
              borderWidth: line,
              borderStyle: 'dashed',
              borderColor: ink.circle,
              borderRadius: '50%',
            }}
          />
        </LegendItem>
      )}
      {showCenter && (
        <LegendItem ink={ink.quiet} text={copy.legendCenter}>
          <Box
            component="span"
            sx={{ width: rem(theme, M.dot), height: rem(theme, M.dot), bgcolor: ink.pin, borderRadius: '50%' }}
          />
        </LegendItem>
      )}
    </Box>
  );
}

function LegendItem({ text, ink, children }: { text: string; ink: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      {children}
      <Typography component="span" variant="caption" color={ink}>
        {text}
      </Typography>
    </Box>
  );
}
