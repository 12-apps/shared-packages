import Box from '@mui/material/Box/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { withDefaults } from '../../../utils/withDefaults';
import { EN_US_ANIMATED_ICON_LABELS } from '../../../copy/en-US.animated-icon';

import { ANIMATED_ICON_DEFAULTS } from './AnimatedIcon.base';
import { MovingContent } from './AnimatedIcon.content';
import { ANIMATED_ICON_SIZES as sizeConfigs } from './AnimatedIcon.metrics';
import { iconSx } from './AnimatedIcon.styles';
import type { IconStyleFlags } from './AnimatedIcon.styles';
import type { AnimatedIconProps } from './AnimatedIcon.types';

const AnimationContainer = styled(Box)<IconStyleFlags>(({ theme, ...flags }) => ({
  ...iconSx(theme, flags),
}));

const DEFAULTS = ANIMATED_ICON_DEFAULTS;

type ResolvedProps = AnimatedIconProps & Required<Pick<AnimatedIconProps, keyof typeof DEFAULTS>>;

export const AnimatedIcon: FC<AnimatedIconProps> = (props) => {
  const {
    children, variant, size, color, duration, delay, loop, glow, glass, glowColor,
    metallic, gradient, shadow, ripple, neon, holographic, className, style,
    'aria-label': ariaLabel, onClick, tabIndex, onFocus, onBlur, dataTestId,
  } = withDefaults(props, DEFAULTS) as ResolvedProps;

  if (size === 'content') {
    return (
      <MovingContent variant={variant} duration={duration} delay={delay} loop={loop} aria-label={ariaLabel} className={className} style={style} dataTestId={dataTestId}>
        {children}
      </MovingContent>
    );
  }

  const config = sizeConfigs[size] ?? sizeConfigs.md;

  return (
    <AnimationContainer
      $size={config.ring}
      $fontSize={config.glyph}
      $animationVariant={variant}
      $duration={duration}
      $delay={delay}
      $loop={loop}
      $glow={glow}
      $glass={glass}
      $glowColor={glowColor}
      $customColor={color}
      $metallic={metallic}
      $gradient={gradient}
      $shadow={shadow}
      $ripple={ripple}
      $neon={neon}
      $holographic={holographic}
      className={className}
      style={style}
      role="img"
      aria-label={ariaLabel || EN_US_ANIMATED_ICON_LABELS.name(variant)}
      onClick={onClick}
      tabIndex={tabIndex}
      onFocus={onFocus}
      onBlur={onBlur}
      data-testid={dataTestId}
    >
      {children}
    </AnimationContainer>
  );
};

export default AnimatedIcon;
