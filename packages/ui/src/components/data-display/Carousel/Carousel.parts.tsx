import ArrowBackIosIcon from '@mui/icons-material/ArrowBackIos';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import Box from '@mui/material/Box/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, useTheme } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { withDefaults } from '../../../utils/withDefaults';

import { EN_US_CAROUSEL_COPY } from '../../../en-US.data-display';
import { OnPageTheme } from '../../../provider/PageTheme';
import { heldEdge, heldOpacity } from '../../../tokens/held-line';
import { neutralTones } from '../../../tokens/ink';
import { accentFor, muiSize, rem } from '../../../tokens/scales';

import { focusRing, indicatorAttrs, pillRowOnPhoto, surfaceArrowSx } from './Carousel.look';
import {
  ARROW_ALPHA,
  ARROW_OFFSET,
  ARROWS_DEFAULTS,
  DOT,
  INDICATORS_DEFAULTS,
  LINE,
  NUMBER,
  THUMBNAIL,
  thumbnailSide,
} from './Carousel.metrics';
import { PillIndicator } from './Carousel.pills';
import type {
  CarouselArrowsProps,
  CarouselIndicatorsProps,
  CarouselItem,
  CarouselThumbnailsProps,
} from './Carousel.types';

type IndicatorPosition = NonNullable<CarouselIndicatorsProps['position']>;
type IndicatorVariant = NonNullable<CarouselIndicatorsProps['variant']>;
type Color = NonNullable<CarouselIndicatorsProps['color']>;

/** Fires `onSelect` for the keys a native button would treat as activation. */
const activateOnKey = (onSelect: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onSelect();
  }
};

const INDICATOR_POSITIONS = (theme: Theme): Record<IndicatorPosition, CSSObject> => ({
  // In flow, after the frame: the wrapper that holds both places it.
  below: { position: 'static', justifyContent: 'center', marginTop: theme.spacing(1) },
  top: { top: theme.spacing(2), left: '50%', transform: 'translateX(-50%)' },
  bottom: { bottom: theme.spacing(2), left: '50%', transform: 'translateX(-50%)' },
  left: {
    left: theme.spacing(2),
    top: '50%',
    transform: 'translateY(-50%)',
    flexDirection: 'column',
  },
  right: {
    right: theme.spacing(2),
    top: '50%',
    transform: 'translateY(-50%)',
    flexDirection: 'column',
  },
});

interface IndicatorProps {
  index: number;
  label: string;
  isActive: boolean;
  color: Color;
  /** Drawn over the photo rather than on the page. */
  onPhoto?: boolean;
  onSelect: () => void;
}

const LineIndicator: React.FC<IndicatorProps> = ({ index, label, isActive, color, onSelect }) => {
  const theme = useTheme();

  return (
    <Box
      role="button"
      tabIndex={0}
      {...indicatorAttrs(index, isActive, label)}
      sx={{
        width: rem(theme, isActive ? LINE.activeWidth : LINE.width),
        height: rem(theme, LINE.height),
        backgroundColor: isActive
          ? accentFor(theme, color).main
          : alpha(accentFor(theme, color).main, LINE.idleAlpha),
        borderRadius: 1.5,
        transition: theme.transitions.create(['width', 'background-color']),
        cursor: 'pointer',
      }}
      onClick={onSelect}
      onKeyDown={activateOnKey(onSelect)}
    />
  );
};

const NumberIndicator: React.FC<IndicatorProps> = ({ index, label, isActive, color, onSelect }) => {
  const theme = useTheme();

  return (
    <Box
      role="button"
      tabIndex={0}
      {...indicatorAttrs(index, isActive, label)}
      sx={{
        width: rem(theme, NUMBER.side),
        height: rem(theme, NUMBER.side),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '50%',
        backgroundColor: isActive ? accentFor(theme, color).main : 'transparent',
        color: isActive ? accentFor(theme, color).contrastText : accentFor(theme, color).main,
        border: `1px solid ${accentFor(theme, color).main}`,
        fontSize: rem(theme, NUMBER.fontSize),
        fontWeight: isActive ? 'bold' : 'normal',
        cursor: 'pointer',
        transition: theme.transitions.create(['all']),
      }}
      onClick={onSelect}
      onKeyDown={activateOnKey(onSelect)}
    >
      {index + 1}
    </Box>
  );
};

const DotIndicator: React.FC<IndicatorProps> = ({ index, label, isActive, color, onSelect }) => {
  const theme = useTheme();

  return (
    <IconButton
      size="small"
      {...indicatorAttrs(index, isActive, label)}
      onClick={onSelect}
      sx={{
        p: 0.5,
        color: isActive ? accentFor(theme, color).main : alpha(accentFor(theme, color).main, DOT.idleAlpha),
        transform: `scale(${isActive ? DOT.activeScale : 1})`,
        transition: theme.transitions.create(['transform', 'color']),
      }}
    >
      <FiberManualRecordIcon fontSize="small" />
    </IconButton>
  );
};

const INDICATORS: Record<IndicatorVariant, React.FC<IndicatorProps>> = {
  lines: LineIndicator,
  numbers: NumberIndicator,
  dots: DotIndicator,
  pills: PillIndicator,
};

export const CarouselIndicators: React.FC<CarouselIndicatorsProps> = (props) => {
  const { count, activeIndex, onSelect, position, color, variant, className, style, copy } = withDefaults(
    props,
    INDICATORS_DEFAULTS,
  ) as CarouselIndicatorsProps & Required<Pick<CarouselIndicatorsProps, keyof typeof INDICATORS_DEFAULTS>>;

  const theme = useTheme();
  const Indicator = INDICATORS[variant] ?? DotIndicator;
  const goToSlide = copy?.goToSlide ?? EN_US_CAROUSEL_COPY.goToSlide;

  return (
    <Box
      className={className}
      data-testid="carousel-indicators"
      sx={{
        position: 'absolute',
        display: 'flex',
        // Pills carry their own 24 px target, so their pitch is the target.
        gap: variant === 'pills' ? 0 : 1,
        zIndex: 2,
        ...(variant === 'pills' && position !== 'below' && pillRowOnPhoto(theme)),
        ...(INDICATOR_POSITIONS(theme)[position] ?? INDICATOR_POSITIONS(theme).bottom),
        ...style,
      }}
    >
      {Array.from({ length: count }).map((_, index) => (
        <Indicator
          key={index}
          index={index}
          label={goToSlide(index + 1)}
          isActive={index === activeIndex}
          color={color}
          onPhoto={position !== 'below'}
          onSelect={() => onSelect(index)}
        />
      ))}
    </Box>
  );
};

interface ArrowPaint {
  color: Color;
  /** The hairline round the disc, on a gradient Card. */
  edge?: string;
  /** The glyph of a disabled arrow. */
  off: string;
  isOverlay: boolean;
  /** How opaque one laid over the slide is at rest. */
  rest: number;
  hideOnTouch: boolean;
}

/**
 * All three positions place the arrow the same way; only `overlay` fades it back
 * until hovered, and only `outside` sits it clear of the frame.
 */
const arrowSx = (theme: Theme, { color, edge, off, isOverlay, rest, hideOnTouch }: ArrowPaint): CSSObject => ({
  // A shadow and not a border, which would grow the disc.
  ...(edge && { boxShadow: `0 0 0 ${rem(theme, 1)} ${edge}` }),
  '&:focus-visible': focusRing(theme),
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  zIndex: 3,
  backgroundColor: alpha(theme.palette.background.paper, ARROW_ALPHA.ground),
  color: accentFor(theme, color).main,
  // MUI paints no disc under a disabled one: its glyph lies on what is around the arrow.
  '&:disabled': { opacity: ARROW_ALPHA.disabled, color: off },
  ...(hideOnTouch && { '@media (hover: none) and (pointer: coarse)': { display: 'none' } }),
  ...(isOverlay
    ? {
        opacity: rest,
        '&:hover': { backgroundColor: theme.palette.background.paper, opacity: 1 },
      }
    : { '&:hover': { backgroundColor: theme.palette.background.paper } }),
});

type ResolvedArrows = CarouselArrowsProps & Required<Pick<CarouselArrowsProps, keyof typeof ARROWS_DEFAULTS>>;

/** An arrow's disc, at rest and pointed at. */
const arrowGrounds = ({ palette: { background: { paper } } }: Theme, surface: boolean): string[] => [
  alpha(paper, surface ? ARROW_ALPHA.surfaceGround : ARROW_ALPHA.ground),
  paper,
];

export const CarouselArrows: React.FC<CarouselArrowsProps> = (props) => {
  const resolved = withDefaults(props, ARROWS_DEFAULTS) as ResolvedArrows;
  const around = useTheme();
  const fills = arrowGrounds(around, resolved.variant === 'surface');
  const edge = heldEdge(around, around.palette.background.paper);
  const [disc = ''] = fills;
  const rest = heldOpacity(around, { drawn: edge ?? disc, typed: disc }, ARROW_ALPHA.overlay);
  return (
    <OnPageTheme paper={false} fill={{ fills }}>
      <ArrowPair {...resolved} edge={edge} off={around.palette.action.disabled} rest={rest} />
    </OnPageTheme>
  );
};

const ArrowPair: React.FC<ResolvedArrows & Pick<ArrowPaint, 'edge' | 'off' | 'rest'>> = ({
  copy, onPrev, onNext, position, disabled, disablePrev, disableNext, hideOnTouch, color, size,
  className, style, variant, edge, off, rest,
}) => {
  const theme = useTheme();
  const surface = variant === 'surface';
  const sx = { ...arrowSx(theme, { color, edge, off, isOverlay: position === 'overlay', rest, hideOnTouch: Boolean(hideOnTouch) }), ...(surface && surfaceArrowSx(theme)) };
  const offset = rem(theme, position === 'outside' ? ARROW_OFFSET.outside : ARROW_OFFSET[surface ? 'surface' : 'default']);

  return (
    <Box data-testid="carousel-navigation">
      <IconButton
        onClick={onPrev}
        disabled={disabled || disablePrev}
        size={muiSize(size)}
        className={className}
        aria-label={copy.previous}
        data-testid="carousel-prev-button"
        sx={{ ...sx, left: offset, ...style }}
      >
        {surface ? <ChevronLeftIcon /> : <ArrowBackIosIcon />}
      </IconButton>

      <IconButton
        onClick={onNext}
        disabled={disabled || disableNext}
        aria-label={copy.next}
        size={muiSize(size)}
        className={className}
        data-testid="carousel-next-button"
        sx={{ ...sx, right: offset, ...style }}
      >
        {surface ? <ChevronRightIcon /> : <ArrowForwardIosIcon />}
      </IconButton>
    </Box>
  );
};

const Thumbnail: React.FC<{
  item: CarouselItem;
  index: number;
  isActive: boolean;
  side: number;
  onSelect: () => void;
}> = ({ item, index, isActive, side, onSelect }) => {
  const theme = useTheme();

  return (
    <Box
      onClick={onSelect}
      data-testid={`carousel-thumbnail-${index}`}
      data-active={isActive}
      sx={{
        width: rem(theme, side),
        height: rem(theme, side),
        border: `${rem(theme, THUMBNAIL.border)} solid ${isActive ? theme.palette.primary.main : 'transparent'}`,
        borderRadius: 1,
        overflow: 'hidden',
        cursor: 'pointer',
        opacity: isActive ? 1 : THUMBNAIL.idleOpacity,
        transition: theme.transitions.create(['opacity', 'border-color']),
        '&:hover': { opacity: 1 },
      }}
    >
      {item.image ? (
        <Box
          component="img"
          src={item.image}
          alt={item.alt || item.title}
          sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : (
        // No image to show, so the slide's number stands in for it.
        <Box
          sx={{
            width: '100%',
            height: '100%',
            backgroundColor: neutralTones(theme).track,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Typography variant="caption">{index + 1}</Typography>
        </Box>
      )}
    </Box>
  );
};

/** The strip's own ground, a shade off opaque. */
const thumbnailGround = (theme: Theme): string => alpha(theme.palette.background.paper, THUMBNAIL.groundAlpha);

export const CarouselThumbnails: React.FC<CarouselThumbnailsProps> = ({
  items,
  activeIndex,
  onSelect,
  size = 'sm',
  className,
  style,
}) => {
  const theme = useTheme();
  const side = thumbnailSide(size);

  return (
    <Box
      className={className}
      data-testid="carousel-thumbnails"
      sx={{
        position: 'absolute',
        // Hung below the frame, clear of its own height plus a gap.
        bottom: rem(theme, -side - THUMBNAIL.gapBelowFrame),
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        gap: 1,
        p: 1,
        backgroundColor: thumbnailGround(theme),
        borderRadius: 1,
        ...style,
      }}
    >
      <OnPageTheme paper={false} fill={thumbnailGround(theme)}>
        {items.map((item, index) => (
          <Thumbnail
            key={item.id}
            item={item}
            index={index}
            isActive={index === activeIndex}
            side={side}
            onSelect={() => onSelect(index)}
          />
        ))}
      </OnPageTheme>
    </Box>
  );
};
