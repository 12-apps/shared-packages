import ToggleButton from '@mui/material/ToggleButton/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import React, { forwardRef } from 'react';

import { TOGGLE_ICON_GAP_PX } from './Toggle.metrics';
import { coloursOf, toggleStyles } from './Toggle.styles';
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
}>(({ theme, customVariant, customColor, customSize = 'md', glow, glass, gradient }) =>
  toggleStyles(theme, { variant: customVariant, color: customColor, size: customSize, glow, glass, gradient }),
);

/** The icon before what the caller put inside, a gap away when there is any. */
const ToggleIcon = ({ alone, testId, children }: { alone: boolean; testId?: string; children: React.ReactNode }): React.JSX.Element => {
  const theme = useTheme();
  return (
    <span style={{ marginRight: alone ? '0' : rem(theme, TOGGLE_ICON_GAP_PX) }} data-testid={testId}>
      {children}
    </span>
  );
};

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
    const { stands } = coloursOf(useTheme(), { variant, color, glow, glass, gradient });
    const testIds = {
      container: dataTestId,
      icon: dataTestId ? `${dataTestId}-icon` : undefined,
    };

    return (
      <StyledToggle
        ref={ref}
        focusRipple={false}
        customVariant={variant}
        customColor={color}
        customSize={size}
        glow={glow}
        glass={glass}
        gradient={gradient}
        data-testid={testIds.container}
        {...props}
      >
        <OnPage own={props.selected ? stands.chosen : stands.rest}>
          {icon && (
            <ToggleIcon alone={!children} testId={testIds.icon}>
              {icon}
            </ToggleIcon>
          )}
          {children}
        </OnPage>
      </StyledToggle>
    );
  },
);

Toggle.displayName = 'Toggle';
