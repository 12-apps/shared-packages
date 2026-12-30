import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import type { CarouselItem, CarouselProps } from './Carousel.types';
import { onMedia, shadowInk } from '../../../tokens/ink';
import { OnPage } from '../../../platform/on-page';
import type { PartPaint } from '../../../tokens/page-around';
import { rems } from '../../../tokens/relative';
import { wordHere, wordInside } from '../../../tokens/words-on-fill';
import { PLAIN_PAPER, raisedEdge } from '../../../utils/raised-paper';

export interface CarouselSlideProps {
  item: CarouselItem;
  index: number;
  isActive: boolean;
  variant: NonNullable<CarouselProps['variant']>;
  /** What lies under the slide's words, as `slideGround` states it. */
  ground: PartPaint;
  clickable: boolean;
  onSelect: (item: CarouselItem, index: number) => void;
}

/**
 * A slide's caption. Over an image it is white with a shadow so it stays legible
 * against whatever the photograph happens to be; on a bare surface it uses the
 * ordinary text colours, held on the fill around where one shows through. `ink` is
 * for the words of `content` that name none, over a frame's wash.
 */
const SlideCaption: React.FC<Pick<CarouselItem, 'title' | 'description' | 'content' | 'image'> & { ink?: string }> = ({
  title,
  description,
  content,
  image,
  ink,
}) => (
  <Box sx={{ position: 'relative', zIndex: 1, textAlign: 'center', p: 3, ...(ink && { color: ink }) }}>
    {title && (
      <Typography
        variant="h5"
        sx={(theme) => ({
          color: image ? onMedia(theme) : wordHere(theme, 'primary'),
          textShadow: image ? `0 ${rems(theme, 2, 4)} ${shadowInk(theme, 0.5)}` : 'none',
          mb: 1,
        })}
      >
        {title}
      </Typography>
    )}

    {description && (
      <Typography
        variant="body1"
        sx={(theme) => ({
          color: image ? onMedia(theme) : wordHere(theme, 'secondary'),
          textShadow: image ? `0 ${rems(theme, 1, 2)} ${shadowInk(theme, 0.5)}` : 'none',
        })}
      >
        {description}
      </Typography>
    )}

    {content}
  </Box>
);

export const CarouselSlide: React.FC<CarouselSlideProps> = ({
  item,
  index,
  isActive,
  variant,
  ground,
  clickable,
  onSelect,
}) => {
  const theme = useTheme();

  const content = (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        cursor: clickable ? 'pointer' : 'default',
        position: 'relative',
      }}
      onClick={() => onSelect(item, index)}
    >
      {item.image && (
        <Box
          component="img"
          src={item.image}
          alt={item.alt || item.title}
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            position: 'absolute',
            top: 0,
            left: 0,
          }}
        />
      )}

      <OnPage {...ground} fill={Boolean(item.image)}>
        <SlideCaption
          title={item.title}
          description={item.description}
          content={item.content}
          image={item.image}
          ink={ground.veil && !item.image ? wordInside(theme, ground) : undefined}
        />
      </OnPage>
    </Box>
  );

  // The cards variant gives each slide its own raised surface, and lifts the
  // active one further so the stack reads as a deck rather than a strip.
  if (variant === 'cards') {
    const elevation = isActive ? 8 : 2;
    return (
      <Paper
        elevation={elevation}
        sx={{
          ...PLAIN_PAPER,
          // Inside: the carousel clips what a slide draws around itself.
          ...raisedEdge(theme, elevation, { inset: true }),
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          transform: isActive ? 'scale(1)' : 'scale(0.9)',
          transition: theme.transitions.create(['transform', 'box-shadow']),
        }}
      >
        {content}
      </Paper>
    );
  }

  return content;
};

export interface CarouselTrackProps {
  items: CarouselItem[];
  activeIndex: number;
  variant: NonNullable<CarouselProps['variant']>;
  ground: PartPaint;
  animation: NonNullable<CarouselProps['animation']>;
  transition: React.ElementType;
  /** Transition length in ms; 0 under reduced motion. */
  timeout: number;
  /** `off` while autoplay is rotating, so a screen reader is not read every slide. */
  live: 'off' | 'polite';
  /** Names slide n of m; unnamed when the host passes no wording. */
  slideLabel?: (position: number, total: number) => string;
  slideRoleDescription?: string;
  clickable: boolean;
  onSelect: (item: CarouselItem, index: number) => void;
}

/**
 * The slides themselves. Every slide stays mounted and absolutely positioned so
 * the transition has both the outgoing and incoming one to work with; `display`
 * is what actually hides the rest.
 */
export const CarouselTrack: React.FC<CarouselTrackProps> = ({
  items,
  activeIndex,
  variant,
  ground,
  animation,
  transition: Transition,
  timeout,
  live,
  slideLabel,
  slideRoleDescription,
  clickable,
  onSelect,
}) => (
  <Box
    data-testid="carousel-track"
    sx={{
      width: '100%',
      height: '100%',
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
    }}
    aria-live={live}
  >
    {items.map((item, index) => (
      <Transition
        key={item.id}
        in={index === activeIndex}
        timeout={timeout}
        {...(animation === 'flip' && { direction: 'left' as const })}
      >
        <Box
          data-testid={`carousel-slide-${index}`}
          role="group"
          aria-roledescription={slideRoleDescription}
          aria-label={slideLabel?.(index + 1, items.length)}
          data-active={index === activeIndex}
          sx={{
            position: 'absolute',
            width: '100%',
            height: '100%',
            display: index === activeIndex ? 'block' : 'none',
          }}
        >
          <CarouselSlide
            item={item}
            index={index}
            isActive={index === activeIndex}
            variant={variant}
            ground={ground}
            clickable={clickable}
            onSelect={onSelect}
          />
        </Box>
      </Transition>
    ))}
  </Box>
);
