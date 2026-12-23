import ToggleButton from '@mui/material/ToggleButton/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import React, { forwardRef } from 'react';

import { TOGGLE_ICON_GAP_PX } from './Toggle.metrics';
import {
  baseStyles,
  effectStyles,
  getColorFromTheme,
  variantStyles,
} from './Toggle.styles';
import type { ToggleProps } from './Toggle.types';

import { useHeldRoot } from '../../../provider/PageTheme';
import { rem } from '../../../tokens/relative';

const StyledToggle = styled(ToggleButton, {
  shouldForwardProp: (prop) =>
    !['customVariant', 'customColor', 'customSize', 'glow', 'glass', 'gradient'].includes(
      prop as string,
    ),
})<{
  customVariant?: string;
  customColor?: string;
  customSize?: string;
  glow?: boolean;
  glass?: boolean;
  gradient?: boolean;
}>(({
  theme,
  customVariant,
  customColor = 'primary',
  customSize = 'md',
  glow,
  glass,
  gradient,
}) => {
  const colorPalette = getColorFromTheme(theme, customColor);
  const look = variantStyles(theme, customVariant, colorPalette);

  return {
    ...baseStyles(theme, colorPalette, customSize, typeof look.color === 'string' ? look.color : undefined),
    ...look,
    ...effectStyles(theme, colorPalette, { glass, gradient, glow }),
  };
});

export const Toggle = forwardRef<HTMLButtonElement, ToggleProps>(
  (
    {
      variant = 'default',
      color = 'primary',
      size = 'md',
      icon,
      glow = false,
      glass = false,
      gradient = false,
      dataTestId,
      children,
      ...props
    },
    ref,
  ) => {
    const theme = useTheme();
    const held = useHeldRoot();
    const testIds = {
      container: dataTestId,
      icon: dataTestId ? `${dataTestId}-icon` : undefined,
    };

    return (
      <StyledToggle
        ref={ref}
        customVariant={variant}
        customColor={color}
        customSize={size}
        glow={glow}
        glass={glass}
        gradient={gradient}
        data-testid={testIds.container}
        {...held}
        {...props}
      >
        {icon && (
          <span
            style={{ marginRight: children ? rem(theme, TOGGLE_ICON_GAP_PX) : '0' }}
            data-testid={testIds.icon}
          >
            {icon}
          </span>
        )}
        {children}
      </StyledToggle>
    );
  },
);

Toggle.displayName = 'Toggle';
