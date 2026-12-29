import CloseIcon from '@mui/icons-material/Close';
import Backdrop from '@mui/material/Backdrop/index.js';
import Box from '@mui/material/Box/index.js';
import Divider from '@mui/material/Divider/index.js';
import Fade from '@mui/material/Fade/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { EN_US_COMMON_LABELS } from '../../../copy/en-US/common';
import { scrim, sheen } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { withDefaults } from '../../../utils/withDefaults';

import { shimmerAnimation } from './Sheet.animations';
import { SHEET_FOOTER, SHEET_HANDLE, SHEET_HEADER } from './Sheet.metrics';
import type {
  SheetContentProps,
  SheetFooterProps,
  SheetHeaderProps,
  SheetOverlayProps,
} from './Sheet.types';

/**
 * The grab handle's own styling. A draggable handle is deliberately larger and
 * tinted, so the affordance reads as draggable before the user tries it; a
 * decorative one stays a neutral bar.
 */
const handleSx = (theme: Theme, isDraggable: boolean) => ({
  width: rem(theme, isDraggable ? 48 : SHEET_HANDLE.width),
  height: rem(theme, isDraggable ? 6 : SHEET_HANDLE.height),
  backgroundColor: alpha(theme.palette.text.primary, SHEET_HANDLE.alpha),
  borderRadius: 3,
  transition: theme.transitions.create(['all'], {
    duration: theme.transitions.duration.short,
    easing: theme.transitions.easing.easeInOut,
  }),
  position: 'relative',
  overflow: 'hidden',
  '&::after': {
    content: '""',
    position: 'absolute',
    top: 0,
    left: '-100%',
    width: '100%',
    height: '100%',
    background: `linear-gradient(
      90deg,
      transparent,
      ${sheen(theme, 0.3)},
      transparent
    )`,
    animation: isDraggable ? `${shimmerAnimation(theme)} 2s infinite` : 'none',
  },
  ...(isDraggable && {
    backgroundColor: alpha(theme.palette.primary.main, 0.4),
    boxShadow: `${rems(theme, 0, 2, 4)} ${alpha(theme.palette.primary.main, 0.2)}`,
    '&:hover': {
      backgroundColor: theme.palette.primary.main,
      transform: 'scaleX(1.15) scaleY(1.2)',
      boxShadow: `${rems(theme, 0, 3, 6)} ${alpha(theme.palette.primary.main, 0.3)}`,
    },
  }),
});

const SheetHandle: React.FC<{ isDraggable: boolean }> = ({ isDraggable }) => {
  const theme = useTheme();

  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'center',
        mb: SHEET_HANDLE.marginBottomUnits,
        // The handle is decoration on a draggable header: the drag listeners sit
        // on the header itself, so letting the bar swallow the press would open
        // a dead zone in the middle of the grab target.
        pointerEvents: isDraggable ? 'none' : 'auto',
      }}
    >
      <Box sx={handleSx(theme, isDraggable)} />
    </Box>
  );
};

const HEADER_DEFAULTS: Partial<SheetHeaderProps> = {
  closeLabel: EN_US_COMMON_LABELS.close,
  isDraggable: false,
  dataTestId: 'sheet-header',
};

export const SheetHeader: React.FC<SheetHeaderProps> = (props) => {
  const {
    title,
    description,
    showCloseButton,
    closeLabel,
    onClose,
    showHandle,
    isDraggable,
    onDragStart,
    className,
    style,
    children,
    titleId,
    dataTestId,
  } = withDefaults(props, HEADER_DEFAULTS);

  return (
    <Box
      className={className}
      data-testid={dataTestId}
      sx={{
        p: SHEET_HEADER.paddingUnits,
        pb: showHandle ? SHEET_HEADER.paddingBottomWithHandleUnits : SHEET_HEADER.paddingUnits,
        cursor: isDraggable ? 'grab' : 'auto',
        '&:active': isDraggable ? { cursor: 'grabbing' } : {},
        ...style,
      }}
      onMouseDown={isDraggable ? onDragStart : undefined}
      onTouchStart={isDraggable ? onDragStart : undefined}
    >
      {showHandle && <SheetHandle isDraggable={Boolean(isDraggable)} />}

      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Box sx={{ flex: 1 }}>
          {title && (
            <Typography id={titleId} variant="h6" sx={{ fontWeight: 600 }} data-testid={`${dataTestId}-title`}>
              {title}
            </Typography>
          )}
          {description && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: SHEET_HEADER.descriptionMarginTopUnits }}>
              {description}
            </Typography>
          )}
          {children}
        </Box>

        {/* MUI's medium IconButton: 40px, the tap floor. `small` was 34px (FUT-4394). */}
        {showCloseButton && (
          <IconButton
            onClick={onClose}
            aria-label={closeLabel}
            size="medium"
            sx={{ ml: 1, mt: -1, mr: -1 }}
            data-testid={`${dataTestId}-close-button`}
          >
            <CloseIcon data-testid={`${dataTestId}-close-icon`} />
          </IconButton>
        )}
      </Box>
    </Box>
  );
};

const CONTENT_DEFAULTS: Partial<SheetContentProps> = {
  padded: true,
  dataTestId: 'sheet-content',
};

export const SheetContent: React.FC<SheetContentProps> = (props) => {
  const { children, className, style, padded, dataTestId } = withDefaults(props, CONTENT_DEFAULTS);

  return (
    <Box
      className={className}
      data-testid={dataTestId}
      // No `minHeight: 0` here, deliberately: a flex item's automatic minimum
      // size only applies while its main-axis `overflow` is `visible`, and this
      // one is `auto`, so it already shrinks. `SheetBody` above is the item that
      // needs it stated.
      sx={{ flex: 1, overflow: 'auto', p: padded ? 2 : 0, ...style }}
    >
      {children}
    </Box>
  );
};

const FOOTER_DEFAULTS: Partial<SheetFooterProps> = {
  sticky: false,
  divider: false,
  dataTestId: 'sheet-footer',
};

export const SheetFooter: React.FC<SheetFooterProps> = (props) => {
  const { children, className, style, sticky, divider, dataTestId } = withDefaults(
    props,
    FOOTER_DEFAULTS,
  );

  return (
    <>
      {divider && <Divider />}
      <Box
        className={className}
        data-testid={dataTestId}
        sx={{
          p: SHEET_FOOTER.paddingUnits,
          position: sticky ? 'sticky' : 'relative',
          bottom: sticky ? 0 : 'auto',
          backgroundColor: 'background.paper',
          borderTop: sticky ? '1px solid' : 'none',
          borderColor: 'divider',
          ...style,
        }}
      >
        {children}
      </Box>
    </>
  );
};

const OVERLAY_DEFAULTS: Partial<SheetOverlayProps> = {
  open: false,
  blur: false,
};

export const SheetOverlay: React.FC<SheetOverlayProps> = (props) => {
  const { open, onClick, className, style, blur, animated } = withDefaults(props, OVERLAY_DEFAULTS);
  const theme = useTheme();
  const timeout = animated === false ? 0 : 300;

  return (
    <Fade in={open} timeout={timeout}>
      <Backdrop
        open={Boolean(open)}
        transitionDuration={timeout}
        onClick={onClick}
        className={className}
        sx={{
          // One below the drawer, under the panel. Inside a Sheet this veil is
          // VISUAL only: the drawer's invisible backdrop above it catches the
          // tap (`ClickCatcher` in Sheet.tsx). The onClick keeps it usable alone.
          zIndex: theme.zIndex.drawer - 1,
          backgroundColor: scrim(theme, blur ? 0.6 : 0.5),
          backdropFilter: blur ? `blur(${rem(theme, 8)}) saturate(180%)` : 'none',
          WebkitBackdropFilter: blur ? `blur(${rem(theme, 8)}) saturate(180%)` : 'none',
          ...style,
        }}
      />
    </Fade>
  );
};
