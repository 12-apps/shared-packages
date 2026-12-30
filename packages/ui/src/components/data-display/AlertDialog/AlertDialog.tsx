import Close from '@mui/icons-material/Close';
import Error from '@mui/icons-material/Error';
import Info from '@mui/icons-material/Info';
import Dialog from '@mui/material/Dialog/index.js';
import DialogContent from '@mui/material/DialogContent/index.js';
import DialogContentText from '@mui/material/DialogContentText/index.js';
import DialogTitle from '@mui/material/DialogTitle/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, keyframes, styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { useStyleAboveHeldSheets } from '../Sheet/use-style-above-held-sheets';

import { dialogCloseInk, dialogWordsInk, footStyle } from './AlertDialog.look';
import {
  ALERT_DIALOG_CLOSE,
  ALERT_DIALOG_CONTENT,
  ALERT_DIALOG_GLASS,
  ALERT_DIALOG_GLOW,
  ALERT_DIALOG_PAPER,
  ALERT_DIALOG_PULSE,
  ALERT_DIALOG_TITLE,
} from './AlertDialog.metrics';
import { ALERT_DIALOG_CONTAINER, AlertDialogFooter, narrowDialog } from './AlertDialog.parts';
import type { AlertDialogProps } from './AlertDialog.types';
import { onPage } from '../../../platform/on-page';
import { rem, rems } from '../../../tokens/relative';
import { PLAIN_PAPER } from '../../../utils/raised-paper';

// Define pulse animation
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  ${ALERT_DIALOG_PULSE.fadeAt * 100}% {
    box-shadow: 0 0 0 ${rem(theme, ALERT_DIALOG_PULSE.spreadPx)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

/** The paper's 1px edge, in a faint `color`. */
const hairline = (color: string): string =>
  `1px solid ${alpha(color, ALERT_DIALOG_PAPER.borderAlpha)}`;

const glowShadow = (theme: Theme): string =>
  `0 0 ${rems(theme, ALERT_DIALOG_GLOW.blurPx, ALERT_DIALOG_GLOW.spreadPx)} ${alpha(
    theme.palette.primary.main,
    ALERT_DIALOG_GLOW.alpha,
  )} !important`;

/**
 * The container the narrow layout answers to: the space the dialog is given
 * (the viewport, or the element a host portals it into), read with a
 * container query — never a media query (FUT-3831).
 */
const QUERY_CONTAINER = {
  '& .MuiDialog-container': { containerType: 'inline-size', containerName: ALERT_DIALOG_CONTAINER },
} as const;

const StyledDialog = styled(Dialog, {
  shouldForwardProp: (prop) => 
    !['customVariant', 'glow', 'pulse', 'foot', 'contentMaxWidth', 'held'].includes(prop as string),
})<{ 
  customVariant?: string; 
  glow?: boolean; 
  pulse?: boolean; 
  foot?: boolean;
  contentMaxWidth?: number;
  /** A `container` of its own holds the dialog and its veil. */
  held?: boolean;
}>(QUERY_CONTAINER, ({ theme, customVariant, glow, pulse }) => ({
  '& .MuiDialog-paper': {
    ...PLAIN_PAPER,
    borderRadius: theme.spacing(ALERT_DIALOG_PAPER.radiusUnits),
    transition: 'all 0.3s ease',
    position: 'relative',
    overflow: 'hidden',

    // Variant styles
    ...(customVariant === 'default' && {
      backgroundColor: theme.palette.background.paper,
      border: hairline(theme.palette.divider),
    }),

    // The error tint is LAYERED over the paper, not used as the background
    // itself: `alpha(error, 0.05)` alone leaves the panel 95% transparent, so
    // the page behind it showed straight through the question and its buttons.
    // A confirm nobody can read is the one dialog that must never be hard to
    // read. Same tint, opaque base.
    ...(customVariant === 'destructive' && {
      backgroundColor: theme.palette.background.paper,
      backgroundImage: `linear-gradient(${alpha(theme.palette.error.main, ALERT_DIALOG_PAPER.destructiveTintAlpha)}, ${alpha(
        theme.palette.error.main,
        ALERT_DIALOG_PAPER.destructiveTintAlpha,
      )})`,
      border: hairline(theme.palette.error.main),
    }),

    ...(customVariant === 'glass' && {
      backgroundColor: alpha(theme.palette.background.paper, ALERT_DIALOG_GLASS.backgroundAlpha),
      backdropFilter: `blur(${rem(theme, ALERT_DIALOG_GLASS.blurPx)})`,
      border: hairline(theme.palette.divider),
    }),

    // Glow effect
    ...(glow && !pulse && {
      boxShadow: glowShadow(theme),
      filter: 'brightness(1.05)',
    }),

    // Pulse animation
    ...(pulse && !glow && {
      '&::after': {
        content: '""',
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 'inherit',
        backgroundColor: theme.palette.primary.main,
        opacity: 0.1,
        animation: `${pulseAnimation(theme)} ${ALERT_DIALOG_PULSE.durationMs}ms infinite`,
        pointerEvents: 'none',
        zIndex: -1,
      },
    }),

    // Both glow and pulse
    ...(glow && pulse && {
      position: 'relative',
      boxShadow: glowShadow(theme),
      filter: 'brightness(1.05)',
      '&::after': {
        content: '""',
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 'inherit',
        backgroundColor: theme.palette.primary.main,
        opacity: 0.1,
        animation: `${pulseAnimation(theme)} ${ALERT_DIALOG_PULSE.durationMs}ms infinite`,
        pointerEvents: 'none',
        zIndex: -1,
      },
    }),
  },
}),
// A later style, so it wins over the paper's own at the same specificity.
({ theme, foot, held, contentMaxWidth }) => (foot ? footStyle(theme, contentMaxWidth, held) : null));

/**
 * The title row. Wide: the icon beside the title, which keeps clear of the
 * close button. Narrow (a dialog given less than `narrowBelow`, a phone): the
 * icon ABOVE the title, beside the close button, so the question takes the
 * paper's whole width — at 320 the icon column and the close button had left
 * it about two words a line (FUT-3831). Without an icon the title keeps the
 * close button's clearance at every width, and with no close button it has
 * nothing to keep clear of.
 */
const StyledDialogTitle = styled(DialogTitle, {
  shouldForwardProp: (prop) => prop !== 'withIcon' && prop !== 'withClose',
})<{ withIcon: boolean; withClose: boolean }>(({ theme, withIcon, withClose }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(ALERT_DIALOG_TITLE.gapUnits),
  paddingRight: theme.spacing(withClose ? ALERT_DIALOG_TITLE.closeClearanceUnits : ALERT_DIALOG_TITLE.endUnits),
  '& .MuiTypography-root': {
    fontWeight: ALERT_DIALOG_TITLE.fontWeight,
    fontSize: rem(theme, ALERT_DIALOG_TITLE.fontSizePx),
  },
  ...(withIcon && {
    [narrowDialog(theme)]: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      paddingRight: theme.spacing(ALERT_DIALOG_TITLE.endUnits),
      '& > [data-alert-icon]': { display: 'flex', minHeight: rem(theme, ALERT_DIALOG_TITLE.iconRowPx) },
    },
  }),
}));

const StyledDialogContent = styled(DialogContent)(({ theme }) => ({
  paddingTop: theme.spacing(ALERT_DIALOG_CONTENT.topUnits),
  paddingBottom: theme.spacing(ALERT_DIALOG_CONTENT.bottomUnits),
}));

const CloseButton = styled(IconButton, {
  shouldForwardProp: (prop) => prop !== 'dialogVariant',
})<{ dialogVariant: AlertDialogProps['variant'] }>(({ theme, dialogVariant }) => ({
  position: 'absolute',
  right: theme.spacing(ALERT_DIALOG_CLOSE.insetUnits),
  top: theme.spacing(ALERT_DIALOG_CLOSE.insetUnits),
  // 40px, not the small IconButton's 34: the floor a phone's tap needs (FUT-3269).
  width: rem(theme, ALERT_DIALOG_CLOSE.sizePx),
  height: rem(theme, ALERT_DIALOG_CLOSE.sizePx),
  color: dialogCloseInk(theme, dialogVariant),
}));

/**
 * Per-variant lookups, hoisted out of the render function. They depend on
 * nothing but their arguments, so keeping them at module scope means they are
 * not rebuilt on every render — and it keeps the component's own branch count
 * inside the repo's complexity budget.
 */
const variantIcon = (
  variant: AlertDialogProps['variant'],
  icon: AlertDialogProps['icon'],
): React.ReactNode => {
  if (icon) return icon;
  return variant === 'destructive' ? <Error color="error" /> : <Info color="primary" />;
};

/**
 * Ids for the two elements that give the dialog its accessible name and
 * description. Derived from the test id so they are stable and unique per
 * dialog without a generated id that would change on every render.
 */
const titleId = (dataTestId: string): string => `${dataTestId}-title`;
const descriptionId = (dataTestId: string): string => `${dataTestId}-description`;

/**
 * `alertdialog`, not `dialog`.
 *
 * This component interrupts what the operator was doing and will not go away
 * until they answer — which is exactly the distinction the two roles draw, and
 * it is what makes a screen reader announce the message itself on open rather
 * than just the dialog's name. MUI hardcodes `role="dialog"` on the paper, so
 * it has to be overridden through the paper slot.
 */
const ALERT_ROLE = 'alertdialog';

/**
 * The paper slot's a11y props: the role, plus the name and description wired to
 * the elements that actually carry them, so the announcement is the QUESTION
 * rather than the word "dialog".
 *
 * Both references are conditional — pointing `aria-labelledby` at an element
 * that was never rendered leaves a dangling id, which screen readers treat as
 * no name at all, i.e. worse than omitting it.
 */
function ariaSlotProps(
  dataTestId: string,
  title: AlertDialogProps['title'],
  description: AlertDialogProps['description'],
): { paper: Record<string, string> } {
  return {
    paper: {
      role: ALERT_ROLE,
      ...(title ? { 'aria-labelledby': titleId(dataTestId) } : {}),
      ...(description ? { 'aria-describedby': descriptionId(dataTestId) } : {}),
    },
  };
}

/** Title row: the variant icon (unless explicitly suppressed with `null`) + the title. */
function AlertDialogHeader({
  title,
  icon,
  variant,
  withClose,
  dataTestId,
}: {
  title: AlertDialogProps['title'];
  icon: AlertDialogProps['icon'];
  variant: AlertDialogProps['variant'];
  withClose: boolean;
  dataTestId: string;
}): React.ReactElement | null {
  if (!title) return null;
  return (
    <StyledDialogTitle id={titleId(dataTestId)} data-testid={`${dataTestId}-title`} withIcon={icon !== null} withClose={withClose}>
      {icon !== null && (
        <span data-testid={`${dataTestId}-icon`} data-alert-icon="">
          {variantIcon(variant, icon)}
        </span>
      )}
      <Typography variant="h6" component="span">
        {title}
      </Typography>
    </StyledDialogTitle>
  );
}

function AlertDialogQuestion({
  variant,
  description,
  children,
  dataTestId,
}: Pick<AlertDialogProps, 'variant' | 'description' | 'children'> & { dataTestId: string }): React.ReactElement {
  return (
    <StyledDialogContent data-testid={`${dataTestId}-content`}>
      {description && (
        <DialogContentText
          id={descriptionId(dataTestId)}
          data-testid={`${dataTestId}-description`}
          sx={{ color: (theme) => dialogWordsInk(theme, variant) }}
        >
          {description}
        </DialogContentText>
      )}
      {children}
    </StyledDialogContent>
  );
}

export const AlertDialog = React.forwardRef<HTMLDivElement, AlertDialogProps>(
  ({
    variant = 'default',
    glow = false,
    pulse = false,
    title,
    description,
    icon,
    cancelText,
    confirmText,
    closeLabel = EN_US_COMMON_LABELS.close,
    showCloseButton = true,
    onCancel,
    onConfirm,
    showCancel,
    loading,
    confirmDisabled,
    initialFocus,
    emphasis,
    children,
    onClose,
    'data-testid': dataTestId = 'alert-dialog',
    placement, contentMaxWidth,
    style,
    ...props
  }, ref) => {
    const rootStyle = useStyleAboveHeldSheets(props.open, style);
    const handleCancel = () => {
      onCancel?.();
      onClose?.({}, 'backdropClick');
    };

    return onPage(
      <StyledDialog
        ref={ref}
        customVariant={variant}
        glow={glow}
        pulse={pulse}
        foot={placement === 'foot'}
        contentMaxWidth={contentMaxWidth}
        held={Boolean(props.container)}
        onClose={onClose}
        data-testid={dataTestId}
        slotProps={ariaSlotProps(dataTestId, title, description)}
        {...props}
        style={rootStyle}
      >
        {showCloseButton && (
          <CloseButton
            dialogVariant={variant}
            aria-label={closeLabel}
            onClick={handleCancel}
            size="small"
            data-testid={`${dataTestId}-close-button`}
          >
            <Close />
          </CloseButton>
        )}

        <AlertDialogHeader title={title} icon={icon} variant={variant} withClose={showCloseButton} dataTestId={dataTestId} />

        <AlertDialogQuestion variant={variant} description={description} dataTestId={dataTestId}>
          {children}
        </AlertDialogQuestion>

        <AlertDialogFooter
          variant={variant}
          cancelText={cancelText}
          confirmText={confirmText}
          showCancel={showCancel}
          loading={loading}
          confirmDisabled={confirmDisabled}
          initialFocus={initialFocus}
          emphasis={emphasis}
          onCancel={handleCancel}
          onConfirm={() => onConfirm?.()}
          dataTestId={dataTestId}
        />
      </StyledDialog>,
    );
  }
);

AlertDialog.displayName = 'AlertDialog';
