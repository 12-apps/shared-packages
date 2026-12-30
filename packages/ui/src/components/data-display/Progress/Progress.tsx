import Box from '@mui/material/Box/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import LinearProgress from '@mui/material/LinearProgress/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { DECORATIVE_ARIA, progressLabelText, resolveProgressProps } from './Progress.helpers';
import {
  circularLineCap,
  circularTrackColor,
  diameterSteps,
} from './Progress.metrics';
import {
  barEmphasisStyles,
  barVariantStyles,
  circularEmphasisStyles,
  getColorFromTheme,
  getSizeStyles,
  pulseAnimation,
} from './Progress.styles';
import type { TimedFill } from './Progress.timed';
import { timedFillStyles } from './Progress.timed.styles';
import { CircularTrack, TrackedDial, splitRootStyling, type ArcProps } from './Progress.tracked';
import type {
  ProgressBaseProps,
  ProgressProps,
  ProgressSize,
  ProgressVariant,
} from './Progress.types';
import { useFillPlace } from './use-fill-place';
import { rem, rems } from '../../../tokens/relative';
import { wordHere } from '../../../tokens/words-on-fill';

const StyledLinearProgress = styled(LinearProgress, {
  shouldForwardProp: (prop) =>
    ![
      'customVariant',
      'customSize',
      'customColor',
      'glow',
      'pulse',
      'fillMs',
      'paused',
      'track',
      'steps',
    ].includes(prop as string),
})<TimedFill & {
  steps?: number;
  customVariant?: ProgressVariant;
  customSize?: ProgressSize;
  customColor?: string;
  glow?: boolean;
  pulse?: boolean;
}>(({ theme, customVariant, customSize, customColor = 'primary', glow, pulse, ...timed }) => {
  const colorPalette = getColorFromTheme(theme, customColor);
  const sizeStyles = getSizeStyles(customSize);

  return [
    {
      height: rem(theme, sizeStyles.heightPx),
      borderRadius: rem(theme, sizeStyles.heightPx / 2),
      backgroundColor: alpha(colorPalette.main, 0.1),

      '& .MuiLinearProgress-bar': {
        borderRadius: 'inherit',
        transition: 'all 0.3s ease',
        ...barVariantStyles(theme, customVariant, colorPalette),
        ...barEmphasisStyles(theme, colorPalette, glow, pulse),
      },
    },
    timedFillStyles(theme, timed),
  ];
});

const StyledCircularProgress = styled(CircularProgress, {
  shouldForwardProp: (prop) =>
    !['customColor', 'glow', 'pulse', 'lineCap', 'tracked'].includes(prop as string),
})<{
  customColor?: string;
  glow?: boolean;
  pulse?: boolean;
  lineCap?: 'round';
  tracked?: boolean;
}>(({ theme, customColor = 'primary', glow, pulse, lineCap, tracked }) => {
  const colorPalette = getColorFromTheme(theme, customColor);

  return {
    color: colorPalette.main,
    ...circularEmphasisStyles(theme, colorPalette, glow, pulse),
    // The drawing fills its box, as the track does.
    ...(tracked && { '& .MuiCircularProgress-svg': { width: '100%', height: '100%' } }),
    ...(lineCap && { '& .MuiCircularProgress-circle': { strokeLinecap: lineCap } }),
  };
});

const SegmentedProgress: React.FC<{
  value?: number;
  segments: number;
  color: string;
  size: ProgressSize;
  glow: boolean;
  pulse: boolean;
  dataTestId?: string;
}> = ({ value = 0, segments, color, size, glow, pulse, dataTestId }) => {
  const theme = useTheme();
  const colorPalette = getColorFromTheme(theme, color);
  const sizeStyles = getSizeStyles(size);
  const filledSegments = Math.floor((value / 100) * segments);

  return (
    <Box sx={{ display: 'flex', gap: 0.5, width: '100%' }} data-testid={`${dataTestId}-segments-container`}>
      {Array.from({ length: segments }, (_, index) => (
        <Box
          key={index}
          data-testid={`${dataTestId}-segment-${index}`}
          sx={{
            flex: 1,
            height: rem(theme, sizeStyles.heightPx),
            // In `sx` a numeric radius is a multiple of `shape.borderRadius` — relative already.
            borderRadius: sizeStyles.heightPx / 2,
            backgroundColor:
              index < filledSegments ? colorPalette.main : alpha(colorPalette.main, 0.1),
            transition: 'all 0.3s ease',
            ...(glow &&
              index < filledSegments && {
                boxShadow: `${rems(theme, 0, 0, 6, 1)} ${alpha(colorPalette.main, 0.4)}`,
              }),
            ...(pulse &&
              index < filledSegments && {
                animation: `${pulseAnimation} 2s infinite`,
              }),
          }}
        />
      ))}
    </Box>
  );
};

interface ViewProps {
  size: ProgressSize;
  color: string;
  glow: boolean;
  pulse: boolean;
  showLabel: boolean;
  displayValue: number;
  displayLabel: string;
  /** Absent means indeterminate — the bar animates rather than reporting progress. */
  value?: number;
  dataTestId: string;
}

const ProgressLabel: React.FC<{ size: ProgressSize; label: string; testId: string }> = ({
  size,
  label,
  testId,
}) => (
  <Typography
    variant="caption"
    sx={{
      display: 'block',
      textAlign: 'center',
      mt: 1,
      fontSize: getSizeStyles(size).fontSize,
      fontWeight: 600,
    }}
    data-testid={testId}
  >
    {label}
  </Typography>
);

/** The caller's content, or the label, over the dial's middle; `diameter` sizes it to a dial at the start. */
const DialCentre: React.FC<
  Pick<ViewProps, 'size' | 'showLabel' | 'displayLabel' | 'value' | 'dataTestId'> &
    Pick<ProgressBaseProps, 'centerContent'> & { diameter?: string }
> = ({ size, showLabel, displayLabel, value, dataTestId, centerContent, diameter }) => {
  if (centerContent == null && (!showLabel || value === undefined)) return null;

  return (
    <Box
      data-testid={centerContent != null ? `${dataTestId}-center` : undefined}
      sx={{
        top: 0,
        ...(diameter
          ? { insetInlineStart: 0, width: diameter, height: diameter }
          : { left: 0, bottom: 0, right: 0 }),
        position: 'absolute',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {centerContent ?? <Typography
        variant="caption"
        component="div"
        sx={{ color: (theme) => wordHere(theme, 'secondary'), fontSize: getSizeStyles(size).fontSize, fontWeight: 600 }}
        data-testid={`${dataTestId}-label`}
      >
        {displayLabel}
      </Typography>}
    </Box>
  );
};

/**
 * The arc's colour as an attribute too, as the track and the native arc have
 * it. MUI draws the circle and takes no props for it; its CSS paints it alike.
 */
const strokeArc =
  (stroke: string) =>
  (root: HTMLElement | null): void =>
    root?.querySelector('circle')?.setAttribute('stroke', stroke);

type CircularProps = Pick<ProgressBaseProps, 'circularSize' | 'centerContent' | 'track' | 'roundCap'> & {
  thickness: number;
};

const CircularView = React.forwardRef<HTMLDivElement, ViewProps & CircularProps & ArcProps>(
  (
    {
      size,
      color,
      glow,
      pulse,
      showLabel,
      displayValue,
      displayLabel,
      value,
      dataTestId,
      thickness,
      circularSize,
      centerContent,
      track,
      roundCap,
      ...props
    },
    ref,
  ) => {
    const theme = useTheme();
    const steps = diameterSteps(circularSize);
    const diameter =
      steps === null
        ? rem(theme, Number(circularSize) || getSizeStyles(size).circularSizePx)
        : theme.spacing(steps);
    const trackColor = circularTrackColor(track);
    const variant = value !== undefined ? 'determinate' : 'indeterminate';
    const { root, arc } = splitRootStyling(props, variant);
    // Alone in a wrapper its parent stretched, a dial that neither the caller
    // nor the theme styles sits at the start: the centre is laid over the dial,
    // not over the wrapper.
    const themed = theme.components?.MuiCircularProgress !== undefined;
    const isStyled = themed || Object.values(root).some(Boolean);
    const bar = {
      variant,
      value: displayValue,
      thickness,
      customColor: color,
      glow,
      pulse,
      lineCap: circularLineCap(roundCap, value),
      ref: strokeArc(getColorFromTheme(theme, color).main),
      'data-testid': `${dataTestId}-circular`,
    } as const;
    const label = { size, showLabel, displayLabel, value, dataTestId, centerContent };

    return (
      <Box ref={ref} sx={{ position: 'relative', display: 'inline-flex' }} data-testid={dataTestId}>
        {trackColor ? (
          <TrackedDial {...root} diameter={diameter} testId={`${dataTestId}-dial`}>
            <CircularTrack color={trackColor} thickness={thickness} testId={`${dataTestId}-track`} />
            <StyledCircularProgress {...bar} size="100%" tracked {...arc} />
            <DialCentre {...label} />
          </TrackedDial>
        ) : (
          <>
            <StyledCircularProgress {...bar} size={diameter} {...props} />
            <DialCentre {...label} diameter={isStyled ? undefined : diameter} />
          </>
        )}
      </Box>
    );
  },
);

CircularView.displayName = 'ProgressCircularView';

const SegmentedView = React.forwardRef<HTMLDivElement, ViewProps & { segments: number }>(
  (
    { size, color, glow, pulse, showLabel, displayValue, displayLabel, dataTestId, segments, value: _value, ...props },
    ref,
  ) => (
    <Box ref={ref} sx={{ width: '100%' }} data-testid={dataTestId} {...props}>
      <SegmentedProgress
        value={displayValue}
        segments={segments}
        color={color}
        size={size}
        glow={glow}
        pulse={pulse}
        dataTestId={dataTestId}
      />
      {showLabel && (
        <ProgressLabel size={size} label={displayLabel} testId={`${dataTestId}-label`} />
      )}
    </Box>
  ),
);

SegmentedView.displayName = 'ProgressSegmentedView';

const LinearView = React.forwardRef<HTMLDivElement, ViewProps & TimedFill & { variant: ProgressVariant }>(
  (
    { size, color, glow, pulse, showLabel, displayValue, displayLabel, value, dataTestId, variant, fillMs, paused, track, ...props },
    ref,
  ) => {
    const timed = useFillPlace(fillMs);

    return (
      <Box ref={ref} sx={{ width: '100%' }} data-testid={dataTestId}>
        <StyledLinearProgress
          ref={timed.ref}
          steps={timed.steps}
          variant={value !== undefined || fillMs !== undefined ? 'determinate' : 'indeterminate'}
          value={displayValue}
          customVariant={variant}
          customSize={size}
          customColor={color}
          glow={glow}
          pulse={pulse}
          data-testid={`${dataTestId}-linear`}
          fillMs={fillMs}
          paused={paused}
          track={track}
          // The bar draws the time and reports no value.
          {...(fillMs !== undefined && { 'aria-hidden': true, 'aria-valuenow': undefined })}
          {...props}
        />
        {showLabel && (
          <ProgressLabel size={size} label={displayLabel} testId={`${dataTestId}-label`} />
        )}
      </Box>
    );
  },
);

LinearView.displayName = 'ProgressLinearView';

export const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  (rawProps, ref) => {
    const {
      variant,
      size,
      color,
      glow,
      pulse,
      showLabel,
      label,
      centerContent,
      segments,
      thickness,
      circularSize,
      track,
      roundCap,
      fillMs,
      paused,
      decorative,
      value,
      dataTestId,
      testID,
      ...props
    } = resolveProgressProps(rawProps);
    const displayValue = value || 0;
    const shared = {
      size,
      color,
      glow,
      pulse,
      showLabel,
      displayValue,
      displayLabel: progressLabelText(label, showLabel, displayValue),
      value,
      // `testID` is React Native's spelling of the same id and names the
      // component too; `data-testid` is left in `props`, on its way to the
      // element the caller means to address, where it has always landed.
      dataTestId: testID ?? dataTestId,
      ...props,
      ...(decorative && DECORATIVE_ARIA),
    };

    if (variant === 'circular') {
      return (
        <CircularView
          ref={ref}
          {...shared}
          thickness={thickness}
          circularSize={circularSize}
          centerContent={centerContent}
          track={track}
          roundCap={roundCap}
        />
      );
    }

    if (variant === 'segmented') {
      return <SegmentedView ref={ref} {...shared} segments={segments} />;
    }

    return (
      <LinearView ref={ref} {...shared} variant={variant} fillMs={fillMs} paused={paused} track={track} />
    );
  },
);

Progress.displayName = 'Progress';
