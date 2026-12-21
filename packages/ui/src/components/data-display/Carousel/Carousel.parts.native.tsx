import * as React from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import type { CarouselBaseProps, CarouselIndicatorsBaseProps, CarouselItem } from './Carousel.base';
import {
  ARROW_ALPHA,
  ARROW_OFFSET,
  ARROWS_DEFAULTS,
  COUNTER_SCRIM_ALPHA,
  DOT,
  INDICATORS_DEFAULTS,
  LINE,
  NUMBER,
  PILL,
  PILL_ON_PHOTO,
  THUMBNAIL,
  thumbnailSide,
} from './Carousel.metrics';
import type { CarouselArrowsProps, CarouselIndicatorsProps, CarouselThumbnailsProps } from './Carousel.types.native';
import { EN_US_CAROUSEL_COPY } from '../../../en-US.data-display';
import { Icon } from '../../../icons/Icon.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK, WHITE } from '../../../tokens/shadow';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';
import { withDefaults } from '../../../utils/withDefaults';

/** MUI's small icon button: a 20 px glyph in 4 px of padding, its disc two thirds of it. */
const DOT_TARGET = 28;
const DOT_SIDE = 40 / 3;

const ARROW_ICON = 24;
const ARROW_SIDES: Record<SizeValue, number> = { xs: 34, sm: 34, md: 40, lg: 48, xl: 48 };

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', zIndex: 2 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  number: { borderWidth: 1 },
  arrow: { position: 'absolute', top: '50%', zIndex: 3 },
  counter: { position: 'absolute', zIndex: 2 },
  counterText: { fontWeight: '600', color: WHITE },
  thumbnails: { position: 'absolute', alignSelf: 'center', flexDirection: 'row' },
  thumbnail: { borderWidth: THUMBNAIL.border, overflow: 'hidden' },
  fill: { flex: 1 },
});

interface MarkProps {
  index: number;
  isActive: boolean;
  accent: UiPaletteColor;
  /** Drawn over the photo rather than on the page. */
  onPhoto: boolean;
}

function LineMark({ isActive, accent }: MarkProps): React.JSX.Element {
  return (
    <View
      style={{
        width: isActive ? LINE.activeWidth : LINE.width,
        height: LINE.height,
        borderRadius: LINE.height / 2,
        backgroundColor: isActive ? accent.main : alpha(accent.main, LINE.idleAlpha),
      }}
    />
  );
}

function NumberMark({ index, isActive, accent }: MarkProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      style={[
        styles.middle,
        styles.number,
        {
          width: NUMBER.side,
          height: NUMBER.side,
          borderRadius: NUMBER.side / 2,
          borderColor: accent.main,
          backgroundColor: isActive ? accent.main : 'transparent',
        },
      ]}
    >
      <Text
        style={{
          fontFamily: theme.typography.fontFamily,
          fontSize: NUMBER.fontSize,
          fontWeight: isActive ? 'bold' : 'normal',
          color: isActive ? accent.contrastText : accent.main,
        }}
      >
        {index + 1}
      </Text>
    </View>
  );
}

function DotMark({ isActive, accent }: MarkProps): React.JSX.Element {
  return (
    <View
      style={{
        width: DOT_SIDE,
        height: DOT_SIDE,
        borderRadius: DOT_SIDE / 2,
        backgroundColor: isActive ? accent.main : alpha(accent.main, DOT.idleAlpha),
        transform: [{ scale: isActive ? DOT.activeScale : 1 }],
      }}
    />
  );
}

/** Ink on the page; light on the scrim chip over a photo. */
const pillColour = (theme: UiTheme, isActive: boolean, onPhoto: boolean): string => {
  const ink = onPhoto ? WHITE : theme.palette.text.primary;
  return isActive ? ink : alpha(ink, onPhoto ? PILL_ON_PHOTO.idleAlpha : PILL.idleAlpha);
};

function PillMark({ isActive, onPhoto }: MarkProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      style={{
        width: isActive ? PILL.activeWidth : PILL.width,
        height: PILL.height,
        borderRadius: PILL.radius,
        backgroundColor: pillColour(theme, isActive, onPhoto),
      }}
    />
  );
}

type IndicatorVariant = NonNullable<CarouselIndicatorsBaseProps['variant']>;

/** Each look: its mark, the box a finger hits, and how far past it a tap still counts. */
const INDICATORS: Record<IndicatorVariant, { Mark: React.FC<MarkProps>; target: ViewStyle; hitSlop?: number }> = {
  lines: { Mark: LineMark, target: { height: LINE.height }, hitSlop: 10 },
  numbers: { Mark: NumberMark, target: { width: NUMBER.side, height: NUMBER.side } },
  dots: { Mark: DotMark, target: { width: DOT_TARGET, height: DOT_TARGET } },
  pills: { Mark: PillMark, target: { width: PILL.target, height: PILL.target } },
};

type IndicatorPosition = NonNullable<CarouselIndicatorsBaseProps['position']>;

const indicatorPlace = (theme: UiTheme, position: IndicatorPosition): ViewStyle => {
  const edge = theme.spacing(2);
  const column: ViewStyle = { position: 'absolute', top: '50%', transform: [{ translateY: '-50%' }], flexDirection: 'column' };
  switch (position) {
    // In flow, after the frame: the wrapper that holds both places it.
    case 'below':
      return { justifyContent: 'center', marginTop: theme.spacing(1) };
    case 'top':
      return { position: 'absolute', alignSelf: 'center', top: edge };
    case 'left':
      return { ...column, left: edge };
    case 'right':
      return { ...column, right: edge };
    default:
      return { position: 'absolute', alignSelf: 'center', bottom: edge };
  }
};

/** Pills over the photo sit on a scrim chip so they hold contrast on any picture. */
const pillChip = (theme: UiTheme): ViewStyle => ({
  backgroundColor: alpha(BLACK, PILL_ON_PHOTO.scrimAlpha),
  borderRadius: theme.spacing(2),
  paddingHorizontal: theme.spacing(0.5),
});

const activeData = (active: boolean): object => ({ dataSet: { active } });

export function CarouselIndicators(props: CarouselIndicatorsProps): React.JSX.Element {
  const { count, activeIndex, onSelect, position, color, variant, copy, style } = withDefaults(
    props,
    INDICATORS_DEFAULTS,
  ) as CarouselIndicatorsProps & Required<Pick<CarouselIndicatorsProps, keyof typeof INDICATORS_DEFAULTS>>;
  const theme = useUiTheme();
  const { Mark, target, hitSlop } = INDICATORS[variant] ?? INDICATORS.dots;
  const goToSlide = copy?.goToSlide ?? EN_US_CAROUSEL_COPY.goToSlide;
  const onPhoto = position !== 'below';
  const pills = variant === 'pills';

  return (
    <View
      testID="carousel-indicators"
      // Pills carry their own 24 px target, so their pitch is the target.
      style={[styles.row, { gap: pills ? 0 : theme.spacing(1) }, pills && onPhoto && pillChip(theme), indicatorPlace(theme, position), style]}
    >
      {Array.from({ length: count }, (_, index) => {
        const isActive = index === activeIndex;
        return (
          <Pressable
            key={index}
            testID={`carousel-indicator-${index}`}
            role="button"
            aria-label={goToSlide(index + 1)}
            accessibilityState={{ selected: isActive }}
            hitSlop={hitSlop ? { top: hitSlop, bottom: hitSlop } : undefined}
            onPress={() => onSelect(index)}
            {...activeData(isActive)}
            style={[styles.middle, target]}
          >
            <Mark index={index} isActive={isActive} accent={theme.palette[color]} onPhoto={onPhoto} />
          </Pressable>
        );
      })}
    </View>
  );
}

interface ArrowProps {
  side: 'left' | 'right';
  label: string;
  testID: string;
  disabled: boolean;
  onPress: () => void;
  look: ViewStyle;
  ink: string;
  /** At rest; a press brings it to 1. */
  opacity: number;
  style: CarouselArrowsProps['style'];
}

function Arrow({ side, label, testID, disabled, onPress, look, ink, opacity, style }: ArrowProps): React.JSX.Element {
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.arrow,
        styles.middle,
        look,
        { opacity: disabled ? ARROW_ALPHA.disabled : pressed ? 1 : opacity },
        style,
      ]}
    >
      <Icon name={side === 'left' ? 'ChevronLeft' : 'ChevronRight'} size={ARROW_ICON} color={ink} />
    </Pressable>
  );
}

export function CarouselArrows(props: CarouselArrowsProps): React.JSX.Element | null {
  const { copy, onPrev, onNext, position, disabled, disablePrev, disableNext, hideOnTouch, color, size, variant, style } =
    withDefaults(props, ARROWS_DEFAULTS) as CarouselArrowsProps &
      Required<Pick<CarouselArrowsProps, keyof typeof ARROWS_DEFAULTS>>;
  const theme = useUiTheme();
  // A phone or a tablet is the touch-only device this is about.
  if (hideOnTouch) return null;

  const surface = variant === 'surface';
  const diameter = ARROW_SIDES[size];
  const offset = position === 'outside' ? ARROW_OFFSET.outside : ARROW_OFFSET[surface ? 'surface' : 'default'];
  const look: ViewStyle = {
    width: diameter,
    height: diameter,
    borderRadius: diameter / 2,
    transform: [{ translateY: -diameter / 2 }],
    backgroundColor: alpha(theme.palette.background.paper, surface ? ARROW_ALPHA.surfaceGround : ARROW_ALPHA.ground),
  };
  const shared = {
    ink: surface ? theme.palette.text.primary : theme.palette[color].main,
    opacity: position === 'overlay' && !surface ? ARROW_ALPHA.overlay : 1,
    style,
  };

  return (
    // No box of its own: the arrows are placed against the frame, as on the web.
    <View testID="carousel-navigation" pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 3 }]}>
      <Arrow
        {...shared}
        side="left"
        label={copy.previous}
        testID="carousel-prev-button"
        disabled={disabled || disablePrev}
        onPress={onPrev}
        look={{ ...look, left: offset }}
      />
      <Arrow
        {...shared}
        side="right"
        label={copy.next}
        testID="carousel-next-button"
        disabled={disabled || disableNext}
        onPress={onNext}
        look={{ ...look, right: offset }}
      />
    </View>
  );
}

/** The "n of m" chip over the photo; the slides are the live region, not this. */
export function CarouselCounter({ text, position = 'top-end' }: {
  text: string;
  position?: CarouselBaseProps['counterPosition'];
}): React.JSX.Element {
  const theme = useUiTheme();
  const edge = theme.spacing(1.5);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.counter,
        {
          end: edge,
          [position === 'top-end' ? 'top' : 'bottom']: edge,
          paddingHorizontal: theme.spacing(1),
          paddingVertical: theme.spacing(0.25),
          borderRadius: theme.spacing(2),
          backgroundColor: alpha(BLACK, COUNTER_SCRIM_ALPHA),
        },
      ]}
    >
      <Text testID="carousel-counter" style={[muiTypeStyle(theme, 'caption'), styles.counterText]}>
        {text}
      </Text>
    </View>
  );
}

function Thumbnail({ item, index, isActive, side, onSelect }: {
  item: CarouselItem;
  index: number;
  isActive: boolean;
  side: number;
  onSelect: () => void;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      testID={`carousel-thumbnail-${index}`}
      role="button"
      aria-label={item.alt || item.title || String(index + 1)}
      accessibilityState={{ selected: isActive }}
      onPress={onSelect}
      {...activeData(isActive)}
      style={[
        styles.thumbnail,
        {
          width: side,
          height: side,
          borderRadius: theme.radius.md,
          borderColor: isActive ? theme.palette.primary.main : 'transparent',
          opacity: isActive ? 1 : THUMBNAIL.idleOpacity,
        },
      ]}
    >
      {item.image ? (
        <Image source={{ uri: item.image }} resizeMode="cover" accessible={false} style={styles.fill} />
      ) : (
        // No image to show, so the slide's number stands in for it.
        <View style={[styles.fill, styles.middle, { backgroundColor: theme.palette.grey[300] }]}>
          <Text style={[muiTypeStyle(theme, 'caption'), { color: theme.palette.text.primary }]}>{index + 1}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function CarouselThumbnails({ items, activeIndex, onSelect, size = 'sm', style }: CarouselThumbnailsProps): React.JSX.Element {
  const theme = useUiTheme();
  const side = thumbnailSide(size);
  return (
    <View
      testID="carousel-thumbnails"
      style={[
        styles.thumbnails,
        {
          // Hung below the frame, clear of its own height plus a gap.
          bottom: -side - THUMBNAIL.gapBelowFrame,
          gap: theme.spacing(1),
          padding: theme.spacing(1),
          borderRadius: theme.radius.md,
          backgroundColor: alpha(theme.palette.background.paper, THUMBNAIL.groundAlpha),
        },
        style,
      ]}
    >
      {items.map((item, index) => (
        <Thumbnail key={item.id} item={item} index={index} isActive={index === activeIndex} side={side} onSelect={() => onSelect(index)} />
      ))}
    </View>
  );
}
