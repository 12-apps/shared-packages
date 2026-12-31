import Box from '@mui/material/Box/index.js';
import { alpha, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { GLASS_PAPER, isFraction, SIDEBAR_FLOATING, SIDEBAR_GLASS, SIDEBAR_PADDING, sidebarWidth } from './Sidebar.metrics';
import type {
  SidebarContentProps,
  SidebarFooterProps,
  SidebarHeaderProps,
  SidebarProps,
} from './Sidebar.types';
import { shadowInk } from '../../../tokens/ink';
import { OnPage } from '../../../platform/on-page';
import { rem, rems } from '../../../tokens/relative';
import { ownPaper } from '../../../tokens/own-paper';
import { wordHere } from '../../../tokens/words-on-fill';

/**
 * A width prop as CSS. `sx` reads a number of 1 or less as a fraction of the
 * parent, and that stays so; any other number is design px, through the type scale.
 */
const widthCss = (theme: Theme, value: number): string =>
  isFraction(value) ? `${value * 100}%` : rem(theme, value);

export const Sidebar: React.FC<SidebarProps> = ({
  children,
  variant = 'fixed',
  open = true,
  onToggle: _onToggle,
  width,
  collapsedWidth,
  position = 'left',
  className,
  dataTestId = 'sidebar',
  ...rest
}) => {
  // Prevent unused variable warning for onToggle
  void _onToggle;
  const theme = useTheme();

  const currentWidth = sidebarWidth(variant, open, width, collapsedWidth);

  const glass = alpha(theme.palette.background.paper, SIDEBAR_GLASS.backgroundAlpha);

  const getVariantStyles = () => {
    switch (variant) {
      case 'floating':
        return {
          position: 'fixed' as const,
          top: theme.spacing(SIDEBAR_FLOATING.inset),
          bottom: theme.spacing(SIDEBAR_FLOATING.inset),
          [position]: theme.spacing(SIDEBAR_FLOATING.inset),
          borderRadius: theme.spacing(SIDEBAR_FLOATING.radius),
          boxShadow: theme.shadows[8],
          zIndex: theme.zIndex.drawer,
        };
      case 'glass':
        return {
          backgroundColor: glass,
          color: wordHere(theme, 'primary', glass),
          backdropFilter: `blur(${rem(theme, SIDEBAR_GLASS.blur)})`,
          border: `1px solid ${alpha(theme.palette.primary.main, SIDEBAR_GLASS.borderAlpha)}`,
          boxShadow: `${rems(theme, 0, SIDEBAR_GLASS.shadow.offsetY, SIDEBAR_GLASS.shadow.blurRadius)} ${shadowInk(theme, SIDEBAR_GLASS.shadow.alpha)}`,
        };
      case 'collapsible':
        return {
          transition: theme.transitions.create('width', {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.leavingScreen,
          }),
        };
      default:
        return {
          ...ownPaper(theme),
          borderRight: `1px solid ${theme.palette.divider}`,
        };
    }
  };

  return (
    <OnPage off={variant !== 'fixed'} paper={variant === 'glass' ? GLASS_PAPER : undefined}>
      <Box
        className={className}
        data-testid={dataTestId}
        {...rest}
        sx={{
          width: widthCss(theme, currentWidth),
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          ...getVariantStyles(),
        }}
      >
        {children}
      </Box>
    </OnPage>
  );
};

export const SidebarHeader: React.FC<SidebarHeaderProps> = ({ children, dataTestId = 'sidebar-header', ...rest }) => {
  const theme = useTheme();

  return (
    <Box
      data-testid={dataTestId}
      {...rest}
      sx={{
        padding: theme.spacing(SIDEBAR_PADDING),
        borderBottom: `1px solid ${theme.palette.divider}`,
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      {children}
    </Box>
  );
};

export const SidebarContent: React.FC<SidebarContentProps> = ({ children, dataTestId = 'sidebar-content', ...rest }) => (
    <Box
      data-testid={dataTestId}
      {...rest}
      sx={{
        flex: 1,
        overflow: 'auto',
      }}
    >
      {children}
    </Box>
  );

export const SidebarFooter: React.FC<SidebarFooterProps> = ({ children, dataTestId = 'sidebar-footer', ...rest }) => {
  const theme = useTheme();

  return (
    <Box
      data-testid={dataTestId}
      {...rest}
      sx={{
        padding: theme.spacing(SIDEBAR_PADDING),
        borderTop: `1px solid ${theme.palette.divider}`,
        flexShrink: 0,
      }}
    >
      {children}
    </Box>
  );
};
