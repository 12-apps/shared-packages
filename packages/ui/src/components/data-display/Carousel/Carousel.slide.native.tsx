import * as React from 'react';
import { Animated, Image, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import type { CarouselBaseProps, CarouselItem } from './Carousel.base';
import { PHOTO_SCRIM } from './Carousel.paint.native';
import { enteringStyle, useSlideTurn, type TrackSize } from './Carousel.transition.native';
import { webAria } from '../../../platform/aria';
import { OnPage } from '../../../platform/on-page.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { wordHere } from '../../../tokens/words-on-fill';

const IS_WEB = Platform.OS === 'web';

const styles = StyleSheet.create({
  track: { flex: 1, width: '100%' },
  hidden: { display: 'none' },
  over: { zIndex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  caption: { zIndex: 1, padding: 24, alignItems: 'center' },
  words: { alignItems: 'center' },
  centred: { textAlign: 'center' },
});

/** Text the carousel wraps itself, alone, in a fragment or among a host's own elements. */
const hasOwnText = (content: React.ReactNode): boolean =>
  React.Children.toArray(content).some((child) =>
    React.isValidElement<React.PropsWithChildren>(child)
      ? child.type === React.Fragment && hasOwnText(child.props.children)
      : child !== '',
  );

/** The ground and the inks of a slide's words: white on a scrim over a photo, the theme's text on the page, held on the fill around in a filled `Box`. */
function wordsLook(theme: UiTheme, overPhoto: boolean): { ground?: ViewStyle; primary: string; secondary: string } {
  if (!overPhoto) return { primary: wordHere(theme, 'primary'), secondary: wordHere(theme, 'secondary') };
  const ground = {
    backgroundColor: PHOTO_SCRIM,
    borderRadius: theme.spacing(2),
    paddingHorizontal: theme.spacing(2),
    paddingVertical: theme.spacing(1),
  };
  return { ground, primary: WHITE, secondary: WHITE };
}

function SlideWords({ title, description, image, children }: Omit<CarouselItem, 'content'> & { children?: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const { ground, primary, secondary } = wordsLook(theme, Boolean(image));
  // A title alone sits in the middle of its scrim.
  const alone = Boolean(ground) && !description && !children;
  return (
    <View testID="carousel-caption" style={[styles.words, ground]}>
      {title ? (
        <Text
          role="heading"
          {...webAria({ 'aria-level': 5 })}
          style={[muiTypeStyle(theme, 'h5'), styles.centred, { marginBottom: alone ? 0 : theme.spacing(1), color: primary }]}
        >
          {title}
        </Text>
      ) : null}
      {description ? <Text style={[muiTypeStyle(theme, 'body1'), styles.centred, { color: secondary }]}>{description}</Text> : null}
      {renderTextChildren(children, { ...muiTypeStyle(theme, 'body1'), textAlign: 'center', color: primary })}
    </View>
  );
}

/** What a slide says over its photo; a host's own elements stay off the scrim. */
function SlideCaption({ content, ...item }: CarouselItem): React.JSX.Element | null {
  const ownText = hasOwnText(content);
  const worded = Boolean(item.title || item.description) || ownText;
  if (!worded && !content) return null;

  return (
    <View style={styles.caption}>
      {worded ? <SlideWords {...item}>{ownText ? content : null}</SlideWords> : null}
      {ownText ? null : content}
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
      <OnPage off={card === undefined} fill={Boolean(item.image)}>
        <SlideCaption {...item} />
      </OnPage>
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
              StyleSheet.absoluteFill,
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
