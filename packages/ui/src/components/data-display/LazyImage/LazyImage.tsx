import Box from '@mui/material/Box/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import { styled, useTheme, type Theme } from '@mui/material/styles/index.js';
import React from 'react';
import { Skeleton } from '../../layout/Skeleton';
import {
  emptyToUnset,
  isFraction,
  orDefault,
  placeholderAxis,
  type LazyImageLength as Length,
  type ResolvedAxes,
} from './LazyImage.base';
import { imgPassThrough, resolveLazyImageProps, useLazyImage, type ResolvedLazyImageProps } from './LazyImage.hooks';
import type { LazyImageProps } from './LazyImage.types';
import { EN_US_LAZY_IMAGE_LABELS } from '../../../copy/en-US.lazy-image';
import { sheen } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { fieldHeight } from '../../../tokens/field-height';
import { statedMark, statedWord } from '../../../tokens/words-on-fill';

const ImageContainer = styled(Box)(() => ({
  position: 'relative',
  display: 'inline-block',
  overflow: 'hidden',
}));

const StyledImage = styled('img')<{
  fadeIn?: boolean;
  fadeInDuration?: number;
  isLoaded?: boolean;
}>(({ fadeIn, fadeInDuration = 300, isLoaded }) => ({
  display: 'block',
  maxWidth: '100%',
  height: 'auto',
  opacity: fadeIn ? (isLoaded ? 1 : 0) : 1,
  transition: fadeIn ? `opacity ${fadeInDuration}ms ease-in-out` : 'none',
}));

/** The spinner's own ground: it may stand over a photo or a dark page. */
const spinnerGround = (theme: Theme): string => sheen(theme, 0.8);

const SpinnerOverlay = styled(Box)(({ theme }) => ({
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: spinnerGround(theme),
  borderRadius: '50%',
  padding: theme.spacing(1),
}));

const FallbackContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: theme.palette.action.disabledBackground,
  color: statedWord(theme, theme.palette.text.secondary, [theme.palette.action.disabledBackground]),
  width: '100%',
  height: '100%',
  position: 'absolute',
  top: 0,
  left: 0,
}));

/** A length prop as React `style` and MUI's `Skeleton` read it: a number is design px. */
const styleLength = (theme: Theme, value: Length): string | undefined =>
  typeof value === 'number' ? rem(theme, value) : value;

/**
 * A length prop as `sx` reads it on a width or height: a number of 1 or less is
 * a fraction of the parent, and that stays so; any other number is design px.
 */
const sxLength = (theme: Theme, value: Length): string | undefined =>
  isFraction(value) ? `${value * 100}%` : styleLength(theme, value);

/**
 * A width or height for what is drawn inside the container. The container alone
 * takes a fraction, so everything in it fills it: a percentage here is measured
 * against the container and would stack (FUT-2666). Otherwise the same as `styleLength`.
 */
const innerLength = (theme: Theme, value: Length): string | undefined =>
  isFraction(value) ? '100%' : styleLength(theme, value);

/** A length, already resolved to CSS — {@link innerLength} or {@link sxLength}. */
type LengthResolver = (theme: Theme, value: Length) => string | undefined;

/** A resolved axis pair, as CSS. */
type AxisPair = ResolvedAxes<string | undefined>;

/** {@link placeholderAxis} in CSS: the theme's field height, and `'auto'` for the axis CSS derives. */
const cssPlaceholderAxis = (theme: Theme, width: Length, height: Length, resolve: LengthResolver): AxisPair =>
  placeholderAxis(width, height, {
    resolve: (value) => resolve(theme, value),
    field: fieldHeight(theme),
    auto: 'auto',
  });

/**
 * `ImageContainer`'s own axis: the ordinary `orDefault(...,'auto')` in every
 * state, except a ReactNode `fallback` while showing — the one case where
 * the container is the only thing that CAN fix its own collapse
 * (`FallbackContainer` is `position: absolute`, never feeding shrink-to-fit).
 */
const containerAxisFor = (theme: Theme, props: ResolvedLazyImageProps, hasError: boolean): AxisPair => {
  const { width, height, fallback } = props;
  const needsPlaceholderSize = hasError && Boolean(fallback) && typeof fallback !== 'string';
  return needsPlaceholderSize
    ? cssPlaceholderAxis(theme, width, height, sxLength)
    : { width: sxLength(theme, orDefault(width, 'auto')), height: sxLength(theme, orDefault(height, 'auto')) };
};

/** The box the image occupies, as CSS, shared by the real image and every stand-in for it. */
interface BoxMetrics {
  width?: string;
  height?: string;
  objectFit: NonNullable<LazyImageProps['objectFit']>;
  objectPosition: string;
  borderRadius?: string;
}

interface IndicatorProps {
  props: ResolvedLazyImageProps;
  metrics: BoxMetrics;
}

const SkeletonIndicator: React.FC<IndicatorProps> = ({ props }) => {
  const theme = useTheme();
  // FUT-2805: replaces the old literal `'100%'`/`'auto'` fallbacks, which
  // collapsed to 0 in a shrink-to-fit `ImageContainer` with nothing to
  // resolve against.
  const { width, height, aspectRatio } = cssPlaceholderAxis(theme, props.width, props.height, innerLength);
  return (
    <Skeleton
      // FUT-2774 #5: `skeletonProps.variant` was typed but never read — the
      // variant was hard-coded regardless of what a caller passed.
      variant={props.skeletonProps.variant ?? 'rectangular'}
      width={width}
      height={height}
      style={aspectRatio ? { aspectRatio } : undefined}
      // FUT-2774 #5: `||` reads a caller's `false` the same as "unset", so
      // `skeletonProps.animation={false}` could never turn the animation off.
      animation={props.skeletonProps.animation ?? 'pulse'}
      intensity={props.skeletonProps.intensity}
      borderRadius={styleLength(theme, props.borderRadius)}
      data-testid={`${props['data-testid']}-skeleton`}
    />
  );
};

const SpinnerIndicator: React.FC<IndicatorProps> = ({ props }) => {
  const theme = useTheme();
  const { spinnerProps } = props;

  return (
    <SpinnerOverlay>
      <CircularProgress
        // FUT-2774 #5: `||` read `spinnerProps.size`/`thickness` of `0` the
        // same as unset — the same class of bug FUT-2669 fixed for
        // `width`/`height`, missed here.
        size={styleLength(theme, spinnerProps.size ?? 40)}
        thickness={spinnerProps.thickness ?? 4}
        sx={{ color: statedMark(theme, spinnerProps.color || theme.palette.primary.main, [spinnerGround(theme)]) }}
        data-testid={`${props['data-testid']}-spinner`}
      />
    </SpinnerOverlay>
  );
};

/**
 * The placeholder sits in the box's flow and gives the box its size: the box's
 * own when one is set, the placeholder's when not. The real image is drawn over
 * it (`OVER_PLACEHOLDER`) until it has faded in. Its load and error are not the
 * image's, so neither reaches the caller; a failing one just retires.
 */
const PlaceholderIndicator: React.FC<IndicatorProps & { onError: () => void }> = ({
  props,
  metrics,
  onError,
}) => {
  if (!props.placeholder) return null;

  return (
    <StyledImage
      src={props.placeholder}
      alt={props.placeholderAlt ?? EN_US_LAZY_IMAGE_LABELS.loadingAlt(props.alt)}
      style={metrics}
      decoding={props.decoding}
      loading={props.lazy ? 'lazy' : props.loading}
      onError={onError}
      data-testid={`${props['data-testid']}-placeholder`}
    />
  );
};

const LoadingIndicator: React.FC<
  IndicatorProps & { kind: NonNullable<LazyImageProps['loadingState']>; onPlaceholderError: () => void }
> = ({ kind, onPlaceholderError, ...rest }) => {
  switch (kind) {
    case 'skeleton':
      return <SkeletonIndicator {...rest} />;
    case 'spinner':
      return <SpinnerIndicator {...rest} />;
    case 'placeholder':
      return <PlaceholderIndicator {...rest} onError={onPlaceholderError} />;
    default:
      return null;
  }
};

/**
 * The real image while the placeholder is up: laid over it and cropped by
 * `objectFit`, so the box never grows to hold both. It takes the flow back
 * when the placeholder goes.
 */
const OVER_PLACEHOLDER: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
};

const ErrorFallback: React.FC<IndicatorProps> = ({ props, metrics }) => {
  const theme = useTheme();
  const { alt, fallback, width, height, borderRadius } = props;
  const testId = props['data-testid'];

  if (!fallback) return null;

  if (typeof fallback === 'string') {
    return (
      <StyledImage
        src={fallback}
        alt={props.fallbackAlt ?? EN_US_LAZY_IMAGE_LABELS.fallbackAlt(alt)}
        style={metrics}
        fadeIn={false}
        isLoaded={true}
        data-testid={`${testId}-fallback`}
      />
    );
  }

  return (
    <FallbackContainer
      sx={{
        // FUT-2774 #4 (see `emptyToUnset`); the collapse is fixed by
        // `LazyImage` giving `ImageContainer` ITSELF a size now
        // (`containerAxisFor`) — this `position: absolute` box just fills it.
        width: innerLength(theme, emptyToUnset(width)),
        height: innerLength(theme, orDefault(height, 'auto')),
        borderRadius: styleLength(theme, borderRadius),
      }}
      data-testid={`${testId}-fallback`}
    >
      {fallback}
    </FallbackContainer>
  );
};

/**
 * LazyImage component with enhanced features for optimized image loading
 * Supports lazy loading, placeholders, error handling, and various loading states
 */
export const LazyImage = React.memo<LazyImageProps>(function LazyImage(rawProps) {
  const props = resolveLazyImageProps(rawProps);
  const theme = useTheme();
  const {
    state,
    containerRef,
    effectiveLoadingState,
    handleImageLoad,
    handleImageError,
    handlePlaceholderError,
    showImage,
    showLoading,
    showPlaceholder,
  } = useLazyImage(props);

  const { width, height, borderRadius, alt } = props;
  const testId = props['data-testid'];
  const metrics: BoxMetrics = {
    // FUT-2774 #4 (see `emptyToUnset`): `metrics` also sizes the REAL `<img>`,
    // where an unset width means "the image's own intrinsic size" —
    // `brand-link.tsx`'s logo relies on exactly that. `height`'s `'auto'`
    // fallback has no such live case to protect: a percentage height against
    // an auto-height containing block computes to `auto` regardless, so
    // sharing `SkeletonIndicator`'s fallback changes nothing observable.
    width: innerLength(theme, emptyToUnset(width)),
    height: innerLength(theme, orDefault(height, 'auto')),
    objectFit: props.objectFit,
    objectPosition: props.objectPosition,
    borderRadius: styleLength(theme, borderRadius),
  };

  const containerAxis = containerAxisFor(theme, props, state.hasError);

  return (
    <ImageContainer
      ref={containerRef}
      className={props.className}
      sx={{
        width: containerAxis.width,
        height: containerAxis.height,
        aspectRatio: containerAxis.aspectRatio,
        // The same px length the image gets (`metrics`): in `sx` a bare number
        // would be a multiple of `shape.borderRadius`, and this box clips (FUT-2656).
        borderRadius: metrics.borderRadius,
      }}
      data-testid={testId}
    >
      {showLoading && (
        <LoadingIndicator
          kind={effectiveLoadingState}
          props={props}
          metrics={metrics}
          onPlaceholderError={handlePlaceholderError}
        />
      )}

      {showImage && (
        <StyledImage
          src={state.currentSrc || undefined}
          alt={alt}
          onLoad={handleImageLoad}
          onError={handleImageError}
          fadeIn={props.fadeIn}
          fadeInDuration={props.fadeInDuration}
          isLoaded={!state.isLoading}
          decoding={props.decoding}
          loading={props.lazy ? 'lazy' : props.loading}
          style={{ ...metrics, ...props.sx, ...(showPlaceholder && OVER_PLACEHOLDER) }}
          aria-label={props['aria-label'] || alt}
          aria-describedby={props['aria-describedby']}
          role={props.role}
          data-testid={`${testId}-img`}
          {...imgPassThrough(props)}
        />
      )}

      {state.hasError && <ErrorFallback props={props} metrics={metrics} />}
    </ImageContainer>
  );
});

LazyImage.displayName = 'LazyImage';
