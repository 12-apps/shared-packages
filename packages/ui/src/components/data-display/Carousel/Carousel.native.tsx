import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { CarouselCounter } from './Carousel.counter.native';
import { useCarouselNavigation, useItemClick } from './Carousel.hooks';
import { carouselKeyAction } from './Carousel.keys';
import { CAROUSEL_DEFAULTS, DEFAULT_FRAME_HEIGHT, FRAME_HEIGHTS, SWIPE, TRANSITION_MS } from './Carousel.metrics';
import { CarouselArrows, CarouselIndicators, CarouselThumbnails } from './Carousel.parts.native';
import { CarouselTrack } from './Carousel.slide.native';
import type { CarouselProps } from './Carousel.types.native';
import { EN_US_CAROUSEL_COPY } from '../../../en-US.data-display';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { useSwipe } from '../../../platform/use-swipe.native';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';
import { withDefaults } from '../../../utils/withDefaults';

export { CarouselArrows, CarouselIndicators, CarouselThumbnails } from './Carousel.parts.native';

type ResolvedCarouselProps = CarouselProps & Required<Pick<CarouselProps, keyof typeof CAROUSEL_DEFAULTS>>;

const IS_WEB = Platform.OS === 'web';

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  loading: { alignItems: 'center', justifyContent: 'center' },
});

/** A number is taken literally, unset is 400, and any string falls back to the size preset. */
const frameHeight = ({ height, size }: ResolvedCarouselProps): number => {
  if (typeof height === 'number') return height;
  return height === undefined ? DEFAULT_FRAME_HEIGHT : FRAME_HEIGHTS[size] ?? FRAME_HEIGHTS.md;
};

const frameStyle = (theme: UiTheme, props: ResolvedCarouselProps): ViewStyle => ({
  width: props.width as DimensionValue,
  height: frameHeight(props),
  borderRadius: theme.spacing(1),
  ...(props.variant === 'elevated' && { boxShadow: ELEVATION_SHADOWS[8] }),
  ...(props.variant === 'cards' && { padding: theme.spacing(2) }),
});

/** A named region; a tab stop only where there is a keyboard to reach it. */
const frameA11y = ({ copy }: ResolvedCarouselProps, focusable: boolean): object => ({
  role: 'region',
  'aria-label': copy.region,
  'aria-roledescription': copy.roleDescription,
  ...(IS_WEB && focusable && { tabIndex: 0 }),
});

type Navigation = ReturnType<typeof useCarouselNavigation>;

/** Everything drawn over the slides: the arrows, the indicators, the counter and the thumbnails. */
function Chrome({ props, nav }: { props: ResolvedCarouselProps; nav: Navigation }): React.JSX.Element {
  const { items, copy, color, loop, indicatorPosition } = props;
  const { activeIndex, handleNext, handlePrev, handleSelect } = nav;
  const position = copy.position ?? EN_US_CAROUSEL_COPY.position;

  return (
    <>
      {props.showArrows && !props.disabled ? (
        <CarouselArrows
          copy={copy}
          onPrev={handlePrev}
          onNext={handleNext}
          position={props.arrowPosition}
          color={color}
          disablePrev={!loop && activeIndex === 0}
          disableNext={!loop && activeIndex === items.length - 1}
          hideOnTouch={props.hideArrowsOnTouch}
          variant={props.arrowVariant}
        />
      ) : null}
      {props.showIndicators && indicatorPosition !== 'below' ? <Indicators props={props} nav={nav} /> : null}
      {props.showCounter ? (
        <CarouselCounter text={position(activeIndex + 1, items.length)} position={props.counterPosition} />
      ) : null}
      {props.showThumbnails ? (
        <CarouselThumbnails items={items} activeIndex={activeIndex} onSelect={handleSelect} size={props.size} />
      ) : null}
    </>
  );
}

function Indicators({ props, nav }: { props: ResolvedCarouselProps; nav: Navigation }): React.JSX.Element {
  return (
    <CarouselIndicators
      copy={props.copy}
      count={props.items.length}
      activeIndex={nav.activeIndex}
      onSelect={nav.handleSelect}
      position={props.indicatorPosition}
      color={props.color}
      variant={props.indicatorVariant}
    />
  );
}

function LoadingFrame({ color, style }: { color: ResolvedCarouselProps['color']; style: StyleProp<ViewStyle> }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={[styles.frame, styles.loading, style]}>
      <ActivityIndicator size={Platform.OS === 'ios' ? 'large' : 40} color={theme.palette[color].main} />
    </View>
  );
}

/** The indicators take a row under the frame, outside it. */
const hasRowBelow = ({ items, showIndicators, indicatorPosition }: ResolvedCarouselProps): boolean =>
  items.length > 1 && showIndicators && indicatorPosition === 'below';

/**
 * The native carousel: the web's contract on React Native primitives. A swipe
 * is read when the finger lifts and then turns the page; the slides do not
 * follow the finger, and a vertical drag stays the page's.
 */
export function Carousel(props: CarouselProps): React.JSX.Element {
  const resolved = withDefaults(props, CAROUSEL_DEFAULTS) as ResolvedCarouselProps;
  const { items, copy, color, disabled, loading, onClick, onFocus, onBlur, style } = resolved;

  const theme = useUiTheme();
  const reducedMotion = useReducedMotion();
  const nav = useCarouselNavigation({ ...resolved, count: items.length });
  const { activeIndex, handleNext, handlePrev, hoverProps } = nav;
  const { handleItemClick, onActivate } = useItemClick(disabled, items, activeIndex, onClick);

  const many = items.length > 1;
  const swipeable = many && !disabled;
  const swipe = useSwipe({
    ...SWIPE,
    axis: 'x',
    enabled: swipeable,
    onSwipe: (direction) => (direction === 'left' ? handleNext : handlePrev)(),
  });
  const keys = webKeyDown((event) => {
    const action = carouselKeyAction(event, { enabled: swipeable, onPrev: handlePrev, onNext: handleNext, onActivate });
    if (!action) return;
    event.preventDefault();
    action();
  });

  const frame = frameStyle(theme, resolved);

  if (loading) return <LoadingFrame color={color} style={[frame, style]} />;

  const below = hasRowBelow(resolved);
  const body = (
    <View
      testID="carousel-container"
      {...frameA11y(resolved, swipeable || Boolean(onActivate))}
      {...keys}
      {...(hoverProps as object)}
      {...swipe.swipeProps}
      onFocus={onFocus}
      onBlur={onBlur}
      style={[styles.frame, frame, below && { width: '100%' }, swipe.swipeStyle, style]}
    >
      <CarouselTrack
        items={items}
        activeIndex={activeIndex}
        variant={resolved.variant}
        animation={resolved.animation}
        duration={reducedMotion ? 0 : TRANSITION_MS}
        live={nav.rotating ? 'off' : 'polite'}
        slideLabel={copy.slideLabel}
        slideRoleDescription={copy.slideRoleDescription}
        clickable={Boolean(onClick)}
        onSelect={(item, index) => {
          if (!swipe.isDrag()) handleItemClick(item, index);
        }}
      />
      {many ? <Chrome props={resolved} nav={nav} /> : null}
    </View>
  );

  if (!below) return body;
  return (
    <View style={{ width: frame.width }}>
      {body}
      <Indicators props={resolved} nav={nav} />
    </View>
  );
}

/** Loading, it draws a spinner in place of the slides, and with no items none: there is nothing to press. */
(Carousel as NoPressRuled<CarouselProps>).takesNoPressWith = ({ items, loading, onClick }) => Boolean(onClick && (loading || !items?.length));
(Carousel as InlineLevel).inlineLevel = false;
