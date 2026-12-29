import Close from '@mui/icons-material/Close';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import Box from '@mui/material/Box/index.js';
import MuiDrawer from '@mui/material/Drawer/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { resolveDrawerAnchor, type DrawerAnchor, type DrawerPaperStyle } from './Drawer.base';
import { DRAWER_CONTENT_PADDING_UNITS, DRAWER_GLASS, DRAWER_HEADER, DRAWER_WIDTH } from './Drawer.metrics';
import type { DrawerContentProps,DrawerHeaderProps, DrawerProps } from './Drawer.types';
import { EN_US_DRAWER_LABELS } from '../../../copy/en-US/drawer';
import { onPage } from '../../../platform/on-page';
import { shadowInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { DRAWER_ELEVATION, PLAIN_PAPER, raisedEdge } from '../../../utils/raised-paper';

/**
 * A `width`/`height` prop as CSS. `sx` reads a number of 1 or less as a
 * fraction of the parent, and that stays so; any other number is design px,
 * through the type scale; a string is as given.
 */
const drawerLength = (theme: Theme, value: number | string | undefined): string | undefined => {
  if (typeof value !== 'number') return value;
  return value <= 1 && value !== 0 ? `${value * 100}%` : rem(theme, value);
};

/**
 * `paperStyle` as CSS: a number is design px, through the type scale, and a
 * limit never passes the window. A capped `top`/`bottom` paper is centred,
 * which MUI leaves at the left edge.
 */
const paperStyleCss = (theme: Theme, anchor: DrawerAnchor, paperStyle: DrawerPaperStyle | undefined) => {
  if (!paperStyle) return undefined;
  const css: Record<string, string> = {};
  for (const [key, value] of Object.entries(paperStyle) as [string, number | string | undefined][]) {
    if (value === undefined) continue;
    const length = typeof value === 'number' ? rem(theme, value) : value;
    css[key] = key.startsWith('max') ? `min(100%, ${length})` : length;
  }
  const centred = css.maxWidth !== undefined && ['top', 'bottom'].includes(anchor);
  return centred ? { ...css, marginInline: 'auto' } : css;
};

/** The drawer's plain paper, and its edge by night: none on a persistent one, which MUI docks with a border. */
const drawerGround = (theme: Theme, persistent: boolean): CSSObject => ({
  ...PLAIN_PAPER,
  ...raisedEdge(theme, persistent ? 0 : DRAWER_ELEVATION),
});

const buildDrawerStyles = (
  theme: Theme,
  anchor: DrawerAnchor,
  variant: DrawerProps['variant'],
  width: DrawerProps['width'],
  height: DrawerProps['height'],
  paperStyle: DrawerPaperStyle | undefined,
  // Merged LAST into the surface's own rules, so a caller can shape the sliding
  // surface itself (rounded corners on a bottom sheet, a docked panel's offset)
  // without reaching for the MUI paper class from outside. Undefined by default:
  // omit it and the drawer styles exactly as it always has.
  paperSx?: DrawerProps['paperSx'],
  ground?: CSSObject,
) => {
  const widthCss = drawerLength(theme, width);
  const heightCss = drawerLength(theme, height);
  const paperCss = paperStyleCss(theme, anchor, paperStyle);
  const baseStyles = {
    width: ['left', 'right'].includes(anchor) ? widthCss : '100%',
    height: ['top', 'bottom'].includes(anchor) ? heightCss : '100%',
    flexShrink: 0,
  };

  if (variant === 'glass') {
    const { shadow } = DRAWER_GLASS;
    return {
      ...baseStyles,
      '& .MuiDrawer-paper': {
        ...ground,
        width: widthCss,
        height: '100%',
        backgroundColor: alpha(theme.palette.background.paper, DRAWER_GLASS.backgroundAlpha),
        backdropFilter: `blur(${rem(theme, DRAWER_GLASS.blurPx)})`,
        border: `1px solid ${alpha(theme.palette.primary.main, DRAWER_GLASS.borderAlpha)}`,
        boxShadow: `${rems(theme, 0, shadow.offsetY, shadow.blurRadius)} ${shadowInk(theme, shadow.alpha)}`,
        ...paperCss,
        ...paperSx,
      },
    };
  }

  return {
    ...baseStyles,
    '& .MuiDrawer-paper': {
      ...ground,
      width: ['left', 'right'].includes(anchor) ? widthCss : '100%',
      height: ['top', 'bottom'].includes(anchor) ? heightCss : '100%',
      boxSizing: 'border-box',
      ...paperCss,
      ...paperSx,
    },
  };
};

export const Drawer: React.FC<DrawerProps> = ({
  children,
  open,
  onClose,
  variant = 'left',
  anchor,
  width,
  height = '100%',
  persistent = false,
  backdrop = true,
  hideBackdrop = false,
  keepMounted = false,
  paperStyle,
  paperSx,
  className,
  dataTestId,
  ...rest
}) => {
  const theme = useTheme();
  const drawerAnchor = resolveDrawerAnchor(anchor, variant);

  return onPage(
    <MuiDrawer
      anchor={drawerAnchor}
      open={open}
      onClose={onClose}
      variant={persistent ? 'persistent' : 'temporary'}
      ModalProps={{
        keepMounted,
        hideBackdrop,
        BackdropProps: {
          invisible: !backdrop,
        },
      }}
      sx={buildDrawerStyles(theme, drawerAnchor, variant, width ?? DRAWER_WIDTH, height, paperStyle, paperSx, drawerGround(theme, persistent))}
      className={className}
      data-testid={dataTestId || 'drawer'}
      {...rest}
    >
      {children}
    </MuiDrawer>,
  );
};

export const DrawerHeader: React.FC<DrawerHeaderProps> = ({
  children,
  onClose,
  showCloseButton = true,
  closeLabel,
  dataTestId,
}) => {
  const theme = useTheme();

  return (
    <Box
      data-testid={dataTestId || 'drawer-header'}
      sx={{
        display: 'flex',
        alignItems: 'center',
        padding: theme.spacing(DRAWER_HEADER.paddingUnits.vertical, DRAWER_HEADER.paddingUnits.horizontal),
        borderBottom: `1px solid ${theme.palette.divider}`,
        minHeight: rem(theme, DRAWER_HEADER.minHeight),
        justifyContent: 'space-between',
      }}
    >
      <Box sx={{ flex: 1 }} data-testid={dataTestId ? `${dataTestId}-title` : 'drawer-title'}>
        {typeof children === 'string' ? <Typography variant="h6">{children}</Typography> : children}
      </Box>
      {showCloseButton && onClose && (
        <IconButton
          onClick={onClose}
          edge="end"
          aria-label={closeLabel ?? EN_US_DRAWER_LABELS.close}
          data-testid={dataTestId ? `${dataTestId}-close` : 'drawer-close'}
        >
          <Close />
        </IconButton>
      )}
    </Box>
  );
};

export const DrawerContent: React.FC<DrawerContentProps> = ({ children, padding = true, dataTestId }) => {
  const theme = useTheme();

  return (
    <Box
      data-testid={dataTestId || 'drawer-content'}
      sx={{
        flex: 1,
        overflow: 'auto',
        padding: padding ? theme.spacing(DRAWER_CONTENT_PADDING_UNITS) : 0,
      }}
    >
      {children}
    </Box>
  );
};
