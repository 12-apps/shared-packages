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

import { OnPage } from '../../../platform/on-page';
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

  return {
    ...baseStyles(theme, colorPalette, customSize),
    ...variantStyles(theme, customVariant, colorPalette),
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
        {...props}
      >
        {/* A chosen one paints a fill, and `soft` a wash that a pointer moves past what an ink at rest can hold. */}
        <OnPage veil fill={Boolean(props.selected)}>
          {icon && (
            <span
              style={{ marginRight: children ? rem(theme, TOGGLE_ICON_GAP_PX) : '0' }}
              data-testid={testIds.icon}
            >
              {icon}
            </span>
          )}
          {children}
        </OnPage>
      </StyledToggle>
    );
  },
);

Toggle.displayName = 'Toggle';
