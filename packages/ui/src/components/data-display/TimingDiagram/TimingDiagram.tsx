import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React, { useMemo } from 'react';

import { phaseShares, recordedPhases } from './timing-diagram-model';
import { frameLines, framePanes, frameWord } from './TimingDiagram.ink';
import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import type { TimingDiagramProps } from './TimingDiagram.types';
import type { TimingViewProps } from './TimingDiagram.views';
import {
  HorizontalView,
  phaseColors,
  StackedView,
  WaterfallView,
} from './TimingDiagram.views';
import { rem } from '../../../tokens/relative';
import { roleGradient } from '../../../tokens/role-paint';

// Styled components
const DiagramContainer = styled(Paper)(({ theme }) => ({
  padding: theme.spacing(M.frame.paddingUnits),
  background: roleGradient(135, ...framePanes(theme)),
  backdropFilter: `blur(${rem(theme, 10)})`,
  WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
  border: `1px solid ${frameLines(theme).border}`,
  borderRadius: theme.shape.borderRadius * M.frame.radiusFactor,
}));

const Legend = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(2),
  marginTop: theme.spacing(2),
  paddingTop: theme.spacing(2),
  borderTop: `1px solid ${frameLines(theme).rule}`,
}));

const LegendItem = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  '& .color': {
    width: rem(theme, M.legend.swatch),
    height: rem(theme, M.legend.swatch),
    borderRadius: rem(theme, M.legend.swatchRadius),
  },
  '& .label': {
    fontSize: rem(theme, M.legend.fontSize),
    color: frameWord(theme, theme.palette.text.secondary),
  },
}));

const VIEWS: Record<string, FC<TimingViewProps>> = {
  waterfall: WaterfallView,
  stacked: StackedView,
  horizontal: HorizontalView,
};

// Main component
export const TimingDiagram: FC<TimingDiagramProps> = ({
  copy,
  data,
  showLabels = true,
  height,
  animated = true,
  showTooltips = true,
  variant = 'waterfall',
}) => {
  const theme = useTheme();
  const percentages = useMemo(() => phaseShares(data), [data]);
  // A phase with no recorded time never happened — an HTTP request has no SSL
  // handshake, for instance — so it gets no bar and no legend entry.
  const phases = recordedPhases(data, copy);
  const View = VIEWS[variant];

  return (
    <DiagramContainer elevation={2} role="region" aria-label={copy.regionLabel} tabIndex={0}>
      <Typography variant="h6" fontWeight="bold" gutterBottom sx={{ color: frameWord(theme, theme.palette.text.primary) }}>
        {copy.heading}
      </Typography>

      {View && (
        <View
          phases={phases}
          percentages={percentages}
          data={data}
          copy={copy}
          animated={animated}
          showLabels={showLabels}
          showTooltips={showTooltips}
          plotHeightPx={height ?? M.waterfall.plotHeight}
        />
      )}

      {showLabels && (
        <Legend>
          {phases.map((phase) => (
            <LegendItem key={phase.key}>
              <Box
                className="color"
                sx={(theme) => ({ backgroundColor: phaseColors(theme)[phase.key] })}
              />
              <Typography className="label">{phase.label}</Typography>
            </LegendItem>
          ))}
        </Legend>
      )}
    </DiagramContainer>
  );
};

// Export default
export default TimingDiagram;
