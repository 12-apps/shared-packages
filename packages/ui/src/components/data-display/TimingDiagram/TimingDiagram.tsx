import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme, type Theme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React, { useMemo } from 'react';

import { phaseShares, recordedPhases } from './timing-diagram-model';
import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import type { TimingDiagramProps } from './TimingDiagram.types';
import type { TimingViewProps } from './TimingDiagram.views';
import {
  HorizontalView,
  phaseColors,
  StackedView,
  WaterfallView,
} from './TimingDiagram.views';
import { OnPageTheme } from '../../../provider/PageTheme';
import { pageAround } from '../../../tokens/page-around';
import { rem } from '../../../tokens/relative';

// Styled components
/** The frosted frame, from its first corner to the last. */
const frameFills = (theme: Theme): string[] => [M.frame.paperAlpha, 0.8].map((share) => alpha(theme.palette.background.paper, share));

const DiagramContainer = styled(Paper)(({ theme }) => ({
  color: theme.palette.text.primary,
  padding: theme.spacing(M.frame.paddingUnits),
  background: `linear-gradient(135deg, ${frameFills(theme).join(', ')})`,
  backdropFilter: `blur(${rem(theme, 10)})`,
  WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
  border: `1px solid ${alpha(theme.palette.divider, M.frame.borderAlpha)}`,
  borderRadius: theme.shape.borderRadius * M.frame.radiusFactor,
})) as typeof Paper;

const Legend = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(2),
  marginTop: theme.spacing(2),
  paddingTop: theme.spacing(2),
  borderTop: `1px solid ${alpha(theme.palette.divider, M.rule.alpha)}`,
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
    color: theme.palette.text.secondary,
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
  const percentages = useMemo(() => phaseShares(data), [data]);
  // A phase with no recorded time never happened — an HTTP request has no SSL
  // handshake, for instance — so it gets no bar and no legend entry.
  const phases = recordedPhases(data, copy);
  const View = VIEWS[variant];
  const around = useTheme();

  return (
    <OnPageTheme paper={false} fill={pageAround(around) ? { fills: frameFills(around) } : undefined}>
    <DiagramContainer component="div" elevation={2} role="region" aria-label={copy.regionLabel} tabIndex={0}>
      <Typography variant="h6" fontWeight="bold" gutterBottom>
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
    </OnPageTheme>
  );
};

// Export default
export default TimingDiagram;
