import * as React from 'react';
import { Animated, Image, Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import type { CarouselBaseProps, CarouselItem } from './Carousel.base';
import { enteringStyle, useSlideTurn, type TrackSize } from './Carousel.transition.native';
import { webAria } from '../../../platform/aria';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK, WHITE } from '../../../tokens/shadow';

const IS_WEB = Platform.OS === 'web';

const styles = StyleSheet.create({
  track: { flex: 1, width: '100%' },
  slide: { ...StyleSheet.absoluteFillObject },
  hidden: { display: 'none' },
  over: { zIndex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  caption: { zIndex: 1, padding: 24, alignItems: 'center' },
  centred: { textAlign: 'center' },
});

/** White over a photo, with a shadow so it reads on any picture. */
const onPhoto = (offset: number, blur: number): TextStyle => ({
  color: WHITE,
  textShadowColor: alpha(BLACK, 0.5),
  textShadowOffset: { width: 0, height: offset },
  textShadowRadius: blur,
});

function SlideCaption({ title, description, content, image }: CarouselItem): React.JSX.Element | null {
  const theme = useUiTheme();
  const { primary, secondary } = theme.palette.text;
  if (!title && !description && (content === null || content === undefined || content === '')) return null;

  return (
    <View style={styles.caption}>
      {title ? (
        <Text
          role="heading"
          {...webAria({ 'aria-level': 5 })}
          style={[muiTypeStyle(theme, 'h5'), styles.centred, { marginBottom: theme.spacing(1) }, image ? onPhoto(2, 4) : { color: primary }]}
        >
          {title}
        </Text>
      ) : null}
      {description ? (
        <Text style={[muiTypeStyle(theme, 'body1'), styles.centred, image ? onPhoto(1, 2) : { color: secondary }]}>{description}</Text>
      ) : null}
      {renderTextChildren(content, { ...muiTypeStyle(theme, 'body1'), textAlign: 'center', color: primary })}
    </View>
  );
}

const isWords = (content: React.ReactNode): boolean => content === null || content === undefined || typeof content !== 'object';

/** What a screen reader says for a slide that is one button. */
const spokenName = ({ alt, title, description, content }: CarouselItem): string =>
  [...new Set([alt, title, description, typeof content === 'string' ? content : undefined].filter(Boolean))].join(', ');

/**
 * On a device a slide that answers a tap is a button, unless it holds elements
 * of its own, which a button would hide from the screen reader. In a browser
 * the frame is the tab stop and Enter is the tap, as on the web.
 */
const pressableA11y = (item: CarouselItem): object => {
  if (IS_WEB) return { focusable: false };
  return isWords(item.content) ? { role: 'button', 'aria-label': spokenName(item) } : { accessible: false };
};

interface CarouselSlideProps {
  item: CarouselItem;
  index: number;
  variant: NonNullable<CarouselBaseProps['variant']>;
  clickable: boolean;
  onSelect: (item: CarouselItem, index: number) => void;
}

function CarouselSlide({ item, index, variant, clickable, onSelect }: CarouselSlideProps): React.JSX.Element {
  const theme = useUiTheme();
  const name = item.alt || item.title;
  const card =
    variant === 'cards'
      ? {
          backgroundColor: theme.palette.background.paper,
          borderRadius: theme.radius.md,
          boxShadow: ELEVATION_SHADOWS[8],
          overflow: 'hidden' as const,
        }
      : undefined;
  const inside = (
    <>
      {item.image ? (
        <Image
          source={{ uri: item.image }}
          resizeMode="cover"
          alt={name}
          aria-label={name}
          accessible={Boolean(name)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <SlideCaption {...item} />
    </>
  );

  if (!clickable) return <View style={[styles.body, card]}>{inside}</View>;
  return (
    <Pressable onPress={() => onSelect(item, index)} {...pressableA11y(item)} style={[styles.body, card]}>
      {inside}
    </Pressable>
  );
}

export interface CarouselTrackProps extends Omit<CarouselSlideProps, 'item' | 'index'> {
  items: CarouselItem[];
  activeIndex: number;
  animation: NonNullable<CarouselBaseProps['animation']>;
  /** Transition length in ms; 0 under reduced motion. */
  duration: number;
  /** `off` while autoplay is rotating, so a screen reader is not read every slide. */
  live: 'off' | 'polite';
  /** Names slide n of m; unnamed when the host passes no wording. */
  slideLabel?: (position: number, total: number) => string;
  slideRoleDescription?: string;
}

/** The slides. All stay mounted; only the current one is drawn, and the one it replaces while it comes in. */
export function CarouselTrack({
  items,
  activeIndex,
  animation,
  duration,
  live,
  slideLabel,
  slideRoleDescription,
  ...slide
}: CarouselTrackProps): React.JSX.Element {
  const [size, setSize] = React.useState<TrackSize>({ width: 0, height: 0 });
  const { leaving, progress } = useSlideTurn(activeIndex, duration);
  // Only a photo covers what is under it; without one the old slide goes at once, as on the web.
  const covered = items[activeIndex]?.image ? leaving : null;

  return (
    <View
      testID="carousel-track"
      aria-live={live}
      style={styles.track}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
    >
      {items.map((item, index) => {
        const isActive = index === activeIndex;
        const attrs: object = { 'aria-roledescription': slideRoleDescription, dataSet: { active: isActive } };
        return (
          <Animated.View
            key={item.id}
            testID={`carousel-slide-${index}`}
            role="group"
            aria-label={slideLabel?.(index + 1, items.length)}
            aria-hidden={!isActive}
            pointerEvents={isActive ? 'auto' : 'none'}
            {...attrs}
            style={[
              styles.slide,
              isActive && [styles.over, enteringStyle(animation, progress, size)],
              !isActive && index !== covered && styles.hidden,
            ]}
          >
            <CarouselSlide item={item} index={index} {...slide} />
          </Animated.View>
        );
      })}
    </View>
  );
}
