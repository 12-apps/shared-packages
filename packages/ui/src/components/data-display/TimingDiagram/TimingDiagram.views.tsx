import Box from '@mui/material/Box/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import type { FC, ReactElement } from 'react';
import React from 'react';

import { carriesLabel, formatTime, PHASE_INK, type Phase, type PhaseKey } from './timing-diagram-model';
import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import type { TimingData } from './TimingDiagram.types';
import type { TimingDiagramCopy } from '../../../copy';
import { themeContrast } from '../../../tokens/contrast';
import { inkOn, losesOn } from '../../../tokens/hold-contrast';
import { inkPair, onMedia, sheen, uiInk } from '../../../tokens/ink';
import { inkOver } from '../../../tokens/ink-over';
import { surfaceAround } from '../../../tokens/page-around';
import { markInk, wordInk } from '../../../tokens/palette-role';
import { rem, rems } from '../../../tokens/relative';

// Each phase's colour, from the theme's named timing set (`uiInk`).
export const phaseColors = (theme: Theme): Record<PhaseKey, string> => {
  const phases = uiInk(theme).timingPhases;
  const drawn = (key: PhaseKey): string => markInk(theme, phases[PHASE_INK[key]]);
  return {
    dns: drawn('dns'),
    connect: drawn('connect'),
    ssl: drawn('ssl'),
    request: drawn('request'),
    response: drawn('response'),
  };
};

export interface TimingViewProps {
  phases: Phase[];
  percentages: Record<PhaseKey, number>;
  data: TimingData;
  copy: TimingDiagramCopy;
  animated: boolean;
  showLabels: boolean;
  showTooltips: boolean;
  /** The waterfall's plot height in design px — drawn through `rem`. */
  plotHeightPx: number;
}

const colorOf = (theme: Theme, phase: Phase): string => phaseColors(theme)[phase.key];
const widthOf = (percentages: Record<PhaseKey, number>, phase: Phase): number =>
  percentages[phase.key];

// Waterfall and stacked both offer the same hover explanation of a segment; only
// whether tooltips are on at all varies.
const withTooltip = (
  phase: Phase,
  enabled: boolean,
  element: ReactElement,
): ReactElement =>
  enabled ? (
    <Tooltip
      key={phase.key}
      title={`${phase.label}: ${formatTime(phase.value)}`}
      placement="top"
      role="tooltip"
      aria-describedby={`tooltip-${phase.key}`}
    >
      {element}
    </Tooltip>
  ) : (
    element
  );

/** How much of a bar's colour is left at its far end. */
const BAR_END = { waterfall: 0.8, stacked: 0.85 } as const;

/** The time on a bar whose far end lets the ground through: as given, unless a surface's moved grounds leave it short and worse there. */
const barWord = (theme: Theme, bar: string, given: string, end: number): string => {
  const around = surfaceAround(theme);
  if (!around) return given;
  const over = (grounds: readonly string[]): string[] => grounds.flatMap((ground) => [bar, alpha(bar, end)].map((stop) => inkOn(stop, ground)));
  const moved = { grounds: over(around.grounds), typedOn: over(around.typedOn) };
  const { text } = themeContrast(theme);
  return losesOn(given, moved, text) ? inkOver(moved.grounds, given, text, inkPair(theme)) : given;
};

const WaterfallContainer = styled(Box)(({ theme }) => ({
  position: 'relative',
  width: '100%',
  marginTop: theme.spacing(2),
}));

const WaterfallBar = styled(Box, {
  shouldForwardProp: (prop) =>
    !['phaseColor', 'offset', 'widthPct', 'animated'].includes(prop as string),
})<{
  phaseColor: string;
  offset: number;
  widthPct: number;
  animated: boolean;
}>(({ theme, phaseColor, offset, widthPct, animated }) => ({
  position: 'absolute',
  height: rem(theme, M.waterfall.barHeight),
  left: `${offset}%`,
  width: `${widthPct}%`,
  background: `linear-gradient(90deg, ${phaseColor} 0%, ${alpha(phaseColor, BAR_END.waterfall)} 100%)`,
  borderRadius: theme.shape.borderRadius,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: barWord(theme, phaseColor, theme.palette.getContrastText(phaseColor), BAR_END.waterfall),
  fontSize: rem(theme, M.waterfall.fontSize),
  fontWeight: 500,
  boxShadow: `${rems(theme, 0, M.waterfall.shadow.offsetY, M.waterfall.shadow.blurRadius)} ${alpha(phaseColor, M.waterfall.shadow.alpha)}`,
  transition: animated ? 'all 0.5s ease' : 'none',
  animation: animated ? 'slideIn 0.5s ease' : 'none',
  '@keyframes slideIn': {
    from: {
      transform: `translateX(${rem(theme, M.waterfall.slide.fromX)})`,
      opacity: 0,
    },
    to: {
      transform: 'translateX(0)',
      opacity: 1,
    },
  },
  '&:hover': {
    transform: `translateY(${rem(theme, -2)})`,
    boxShadow: `${rems(theme, 0, 4, 12)} ${alpha(phaseColor, 0.5)}`,
    zIndex: 10,
  },
}));

const TimelineAxis = styled(Box)(({ theme }) => ({
  display: 'flex',
  justifyContent: 'space-between',
  marginTop: theme.spacing(1),
  paddingTop: theme.spacing(1),
  borderTop: `1px solid ${alpha(theme.palette.divider, M.rule.alpha)}`,
}));

const TimeLabel = styled(Typography)(({ theme }) => ({
  fontSize: rem(theme, M.waterfall.axisFontSize),
  color: theme.palette.text.secondary,
  fontWeight: 500,
}));

export const WaterfallView: FC<TimingViewProps> = ({
  phases,
  percentages,
  data,
  animated,
  showLabels,
  showTooltips,
  plotHeightPx,
}) => {
  const theme = useTheme();
  // Each bar starts where the previous one ended, so the row reads as a timeline.
  let offset = 0;

  return (
    <WaterfallContainer style={{ height: rem(theme, plotHeightPx + M.waterfall.axisRoom) }} data-variant="waterfall">
      {phases.map((phase, index) => {
        const width = widthOf(percentages, phase);
        const currentOffset = offset;
        offset += width;

        return withTooltip(
          phase,
          showTooltips,
          <WaterfallBar
            key={phase.key}
            data-testid={`timing-segment-${phase.key}`}
            phaseColor={colorOf(theme, phase)}
            offset={currentOffset}
            widthPct={width}
            animated={animated}
            data-animated={animated.toString()}
            style={{
              top: rem(theme, index * M.waterfall.step),
              width: `${width}%`,
              left: `${currentOffset}%`,
            }}
          >
            {showLabels && carriesLabel(width) && (
              <span data-testid="timing-label">{formatTime(phase.value)}</span>
            )}
          </WaterfallBar>,
        );
      })}
      <TimelineAxis style={{ marginTop: rem(theme, plotHeightPx) }}>
        <TimeLabel>0ms</TimeLabel>
        <TimeLabel>{formatTime(data.total / 2)}</TimeLabel>
        <TimeLabel>{formatTime(data.total)}</TimeLabel>
      </TimelineAxis>
    </WaterfallContainer>
  );
};

const StackedBar = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'animated',
})<{ animated: boolean }>(({ theme, animated }) => ({
  display: 'flex',
  width: '100%',
  height: rem(theme, M.stacked.barHeight),
  borderRadius: theme.shape.borderRadius,
  overflow: 'hidden',
  boxShadow: theme.shadows[2],
  ...(animated && {
    '& > div': {
      animation: 'expandWidth 0.8s ease',
    },
    '@keyframes expandWidth': {
      from: { width: 0 },
      to: { width: '100%' },
    },
  }),
}));

const StackedSegment = styled(Box, {
  shouldForwardProp: (prop) => !['phaseColor', 'widthPct'].includes(prop as string),
})<{ phaseColor: string; widthPct: number }>(({ theme, phaseColor, widthPct }) => ({
  width: `${widthPct}%`,
  background: `linear-gradient(135deg, ${phaseColor} 0%, ${alpha(phaseColor, BAR_END.stacked)} 100%)`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: barWord(theme, phaseColor, onMedia(theme), BAR_END.stacked),
  fontSize: rem(theme, M.stacked.fontSize),
  fontWeight: 600,
  position: 'relative',
  transition: 'all 0.3s ease',
  '&:hover': {
    filter: 'brightness(1.1)',
    zIndex: 1,
  },
}));

export const StackedView: FC<TimingViewProps> = ({
  phases,
  percentages,
  data,
  copy,
  animated,
  showLabels,
  showTooltips,
}) => {
  const theme = useTheme();
  return (
    <Box data-variant="stacked">
      <StackedBar animated={animated} data-animated={animated.toString()}>
        {phases.map((phase) => {
          const width = widthOf(percentages, phase);

          return withTooltip(
            phase,
            showTooltips,
            <StackedSegment
              key={phase.key}
              data-testid={`timing-segment-${phase.key}`}
              phaseColor={colorOf(theme, phase)}
              widthPct={width}
              style={{ width: `${width}%` }}
            >
              {showLabels && carriesLabel(width) && (
                <span data-testid="timing-label">{formatTime(phase.value)}</span>
              )}
            </StackedSegment>,
          );
        })}
      </StackedBar>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
        <Typography variant="caption" color="text.secondary">
          0ms
        </Typography>
        <Typography variant="caption" color="text.secondary" fontWeight="bold">
          {copy.total(formatTime(data.total))}
        </Typography>
      </Box>
    </Box>
  );
};

const HorizontalBar = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1),
  marginTop: theme.spacing(2),
}));

const HorizontalSegment = styled(Box, {
  shouldForwardProp: (prop) => !['phaseColor', 'widthPct', 'animated'].includes(prop as string),
})<{
  phaseColor: string;
  widthPct: number;
  animated: boolean;
}>(({ theme, phaseColor, animated }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(2),
  '& .label': {
    minWidth: rem(theme, M.horizontal.labelMinWidth),
    fontSize: rem(theme, M.horizontal.fontSize),
    fontWeight: 500,
    color: theme.palette.text.secondary,
  },
  '& .bar': {
    flex: 1,
    height: rem(theme, M.horizontal.barHeight),
    borderRadius: theme.shape.borderRadius,
    background: `linear-gradient(90deg, ${phaseColor} 0%, ${alpha(phaseColor, 0.7)} 100%)`,
    position: 'relative',
    overflow: 'hidden',
    boxShadow: `${rems(theme, 0, M.horizontal.shadow.offsetY, M.horizontal.shadow.blurRadius)} ${alpha(phaseColor, M.horizontal.shadow.alpha)}`,
    ...(animated && {
      '&::after': {
        content: '""',
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: `linear-gradient(90deg, transparent 0%, ${sheen(theme, M.horizontal.sheen.alpha)} 50%, transparent 100%)`,
        animation: 'shimmer 2s infinite',
      },
      '@keyframes shimmer': {
        from: { transform: 'translateX(-100%)' },
        to: { transform: 'translateX(100%)' },
      },
    }),
  },
  '& .value': {
    minWidth: rem(theme, M.horizontal.valueMinWidth),
    textAlign: 'right',
    fontSize: rem(theme, M.horizontal.fontSize),
    fontWeight: 600,
    color: wordInk(theme, phaseColor),
  },
}));

export const HorizontalView: FC<TimingViewProps> = ({
  phases,
  percentages,
  data,
  copy,
  animated,
}) => {
  const theme = useTheme();

  return (
    <HorizontalBar data-variant="horizontal">
      {phases.map((phase) => (
        <HorizontalSegment
          key={phase.key}
          data-testid={`timing-segment-${phase.key}`}
          phaseColor={colorOf(theme, phase)}
          widthPct={widthOf(percentages, phase)}
          animated={animated}
          data-animated={animated.toString()}
        >
          <Typography className="label">{phase.label}</Typography>
          <Box className="bar" style={{ width: `${percentages[phase.key]}%` }} />
          <Typography className="value" data-testid="timing-label">
            {formatTime(phase.value)}
          </Typography>
        </HorizontalSegment>
      ))}
      <Box sx={{ mt: 2, pt: 2, borderTop: `1px solid ${alpha(theme.palette.divider, M.rule.alpha)}` }}>
        <Typography variant="body2" fontWeight="bold" sx={{ color: wordInk(theme, theme.palette.primary.main) }}>
          {copy.totalTime(formatTime(data.total))}
        </Typography>
      </Box>
    </HorizontalBar>
  );
};
