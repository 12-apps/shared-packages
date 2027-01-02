import CloseIcon from '@mui/icons-material/Close';
import Backdrop from '@mui/material/Backdrop/index.js';
import Box from '@mui/material/Box/index.js';
import MuiDialog, { type DialogProps as MuiDialogProps } from '@mui/material/Dialog/index.js';
import MuiDialogActions from '@mui/material/DialogActions/index.js';
import MuiDialogContent from '@mui/material/DialogContent/index.js';
import MuiDialogTitle from '@mui/material/DialogTitle/index.js';
import Drawer, { type DrawerProps } from '@mui/material/Drawer/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { focusDialogOnEntered } from './Dialog.focus';
import { hasSpacingSlot, withDialogDefaults } from './Dialog.helpers';
import { SheetGrip, sidePanelPaperOf, useDialogShape } from './Dialog.shape';
import {
  DIALOG_ACTIONS,
  DIALOG_BODY_PADDING_UNITS,
  DIALOG_CONTENT_PADDING_UNITS,
  DIALOG_HEADER_CHILDREN_PADDING_UNITS,
  DIALOG_TITLE,
  DIALOG_TITLED_BODY_PADDING_TOP_UNITS,
} from './Dialog.metrics';
import { mergedBackdropSlot, mergedPaperSlot, mergedTransitionSlot } from './Dialog.slots';
import type { DialogPlacement } from './Dialog.placement';
import { backdropSxOf, variantStylesOf } from './Dialog.styles';
import { onPage } from '../../../platform/on-page';
import { childTestId, resolveTestId, slotTestId, withoutTestIdProps } from '../../../platform/test-id';
import type {
  DialogActionsProps,
  DialogContentProps,
  DialogHeaderProps,
  DialogProps,
} from './Dialog.types';

/**
 * The padding a dialog gives children that are not managing their own — and the
 * rule that takes it back when it turns out they are.
 *
 * `:has()` is doing what {@link hasSpacingSlot} cannot. A slot passed through a
 * COMPONENT (`<Body />` rendering a `DialogContent`) is invisible to any check
 * on element type: React does not know what a component renders until it has
 * rendered it, and by then the wrapper is already in the tree. The selector
 * asks the question one step later, of the DOM, where the answer exists.
 *
 * `display: contents` rather than `padding: 0`, because the padding is only
 * half of what a wrapper does. The other half is standing between the paper and
 * its children: MUI's `scroll="paper"` makes the paper a flex column with
 * `overflow-y: auto`, so a `DialogContent` that is no longer its direct child
 * cannot be the thing that scrolls — the whole dialog scrolls instead and
 * carries the `DialogActions` off the bottom with it. An element with
 * `display: contents` generates no box at all: its children become the paper's
 * flex items, and its padding is never applied. Both halves, one declaration.
 *
 * A browser without `:has()` falls back to the padded box — the layout this
 * had before, not a broken one.
 */
const BODY_SX = {
  px: DIALOG_BODY_PADDING_UNITS.horizontal,
  pb: DIALOG_BODY_PADDING_UNITS.bottom,
  '&:has(> .MuiDialogContent-root), &:has(> .MuiDialogActions-root)': {
    display: 'contents',
  },
} as const;

/**
 * The dialog body. Consumers that pass raw children (no <DialogContent>) used
 * to render them flush against the paper edges — give them comfortable default
 * padding; <DialogContent>/<DialogActions> users keep managing their own
 * spacing.
 */
function bodyOf(children: React.ReactNode, hasTitle: boolean, placement?: DialogPlacement): React.ReactNode {
  // Columns are named on the paper's own children. The slots are read lazily: declared below.
  if (placement?.hasColumns || hasSpacingSlot(children, [DialogContent, DialogActions])) return children;
  const pt = hasTitle
    ? DIALOG_BODY_PADDING_UNITS.topUnderTitle
    : DIALOG_BODY_PADDING_UNITS.top;
  return <Box sx={{ ...BODY_SX, pt }} data-dialog-body={placement?.foldsFooter || undefined}>{children}</Box>;
}

/**
 * MUI's `onClose` for either renderer: a `persistent` dialog swallows the
 * backdrop press and Escape, and the caller's `onClose` is called with no
 * arguments, as `Dialog.base.ts` promises. The drawer used to get the caller's
 * raw `onClose` — so it closed when `persistent` said it must not, and was
 * handed MUI's `(event, reason)` (FUT-2673).
 */
function closeHandlerOf(persistent: boolean, onClose: (() => void) | undefined) {
  return (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
    if (persistent && (reason === 'backdropClick' || reason === 'escapeKeyDown')) {
      return;
    }
    onClose?.();
  };
}

/** The looks the Dialog lays under a caller's paper and backdrop props. */
interface DialogLooks {
  paperSx: SxProps<Theme>;
  backdropSx: SxProps<Theme>;
  testId: string | undefined;
}

/** What either renderer below takes: the looks, and the dialog's own children. */
type RendererProps = DialogLooks & { children: React.ReactNode };

/**
 * Every variant but the drawer: MUI's `Dialog`. The scrim reaches MUI through
 * `slotProps.backdrop`, not the deprecated `BackdropProps`, and a caller's
 * backdrop props from either spelling merge over it rather than replacing it
 * (FUT-2672) — as their paper props merge over the variant's look (FUT-2613).
 * `slotProps.transition` gives initial focus to the paper (FUT-2696, see
 * `Dialog.focus.ts` and `Dialog.md`) ahead of a caller's own `onEntered`.
 */
function ModalDialog({
  paperSx,
  backdropSx,
  testId,
  dialogProps,
  children,
}: RendererProps & { dialogProps: MuiDialogProps }) {
  const { PaperProps: callerPaper, BackdropProps: callerBackdrop, TransitionProps: callerTransition, slotProps, ...rest } = dialogProps;
  return onPage(
    <MuiDialog
      {...rest}
      slotProps={{
        ...slotProps,
        paper: mergedPaperSlot(paperSx, testId, callerPaper, slotProps?.paper),
        backdrop: mergedBackdropSlot(backdropSx, callerBackdrop, slotProps?.backdrop),
        transition: mergedTransitionSlot(focusDialogOnEntered, callerTransition, slotProps?.transition),
      }}
    >
      {children}
    </MuiDialog>,
  );
}

/**
 * The drawer variant: MUI's `Drawer`, with the variant's look on the Drawer's
 * OWN paper — on an inner Box it left the paper 0px wide and clipped the panel —
 * and a caller's paper props merged over it rather than replacing it. The
 * test id stays on the Drawer root, so the paper carries none of its own.
 *
 * The scrim rides the drawer's backdrop exactly as it rides the dialog's, so
 * `glass` blurs it here too; the paper does not frost (FUT-2673). MUI's
 * `Drawer` does not merge `BackdropProps` into `slotProps.backdrop` — it takes
 * one or the other — so both are folded into the one slot here.
 * `slotProps.transition` gives initial focus the same way `ModalDialog` does
 * (FUT-2696, see `Dialog.focus.ts` and `Dialog.md` for why the drawer's paper
 * differs from the modal's paper here and needed the fix less).
 */
function DrawerDialog({
  paperSx,
  backdropSx,
  testId,
  drawerProps,
  children,
  sidePanel,
}: RendererProps & {
  drawerProps: DrawerProps;
  /** `side-panel`: whether it is the bottom sheet, and the title that names it. */
  sidePanel?: { sheet: boolean; title: React.ReactNode };
}) {
  const { PaperProps: callerPaper, BackdropProps: callerBackdrop, SlideProps: callerTransition, slotProps, ...rest } = drawerProps;
  const legacyPaper = sidePanel ? { ...sidePanelPaperOf(sidePanel.title), ...callerPaper } : callerPaper;
  return onPage(
    <Drawer
      anchor={sidePanel?.sheet ? 'bottom' : 'right'}
      data-testid={testId}
      {...rest}
      slotProps={{
        ...slotProps,
        paper: mergedPaperSlot(paperSx, undefined, legacyPaper, slotProps?.paper),
        backdrop: mergedBackdropSlot(backdropSx, callerBackdrop, slotProps?.backdrop),
        transition: mergedTransitionSlot(focusDialogOnEntered, callerTransition, slotProps?.transition),
      }}
    >
      {sidePanel?.sheet ? <SheetGrip /> : null}
      {children}
    </Drawer>,
  );
}

export const Dialog: React.FC<DialogProps> = (rawProps) => {
  const {
    children, variant, size, title, description, showCloseButton, closeLabel, backdrop, persistent,
    glass, gradient, glow, pulse, borderRadius, onClose, open, placement, ...others
  } = withDialogDefaults(rawProps);
  const theme = useTheme();
  // Every spelling of the test id the shared contract allows, mapped to the one
  // the DOM reads, and stripped from what is spread — `testID` is React
  // Native's name for it and is not a DOM attribute. The native `Dialog` does
  // the same in reverse.
  const testId = resolveTestId(others, 'dialog');
  const props = withoutTestIdProps(others);
  const { shape, isDrawer, rootStyle } = useDialogShape(variant, open, props.style);
  const look = variantStylesOf(theme, { variant: shape, size, borderRadius, glass, gradient, glow, pulse });
  const placed = isDrawer ? undefined : placement;
  const looks: DialogLooks = {
    paperSx: placed ? placed(theme, look as Record<string, unknown>) : look,
    backdropSx: backdropSxOf(theme, glass),
    testId,
  };
  const handleClose = closeHandlerOf(persistent, onClose);

  const header = title ? (
    <DialogHeader
      title={title}
      subtitle={description}
      showCloseButton={showCloseButton}
      closeLabel={closeLabel}
      onClose={onClose}
      dataTestId={testId}
    />
  ) : null;
  const body = bodyOf(children, Boolean(title), placed);

  if (isDrawer) {
    return (
      <DrawerDialog
        {...looks}
        sidePanel={variant === 'side-panel' ? { sheet: shape === 'sheet', title } : undefined}
        drawerProps={{ ...props, style: rootStyle, open, onClose: handleClose }}
      >
        {header}
        {body}
      </DrawerDialog>
    );
  }

  return (
    <ModalDialog
      {...looks}
      dialogProps={{
        open,
        onClose: handleClose,
        fullScreen: variant === 'fullscreen',
        BackdropComponent: backdrop ? Backdrop : undefined,
        ...props,
        style: rootStyle,
      }}
    >
      {header}
      {body}
    </ModalDialog>
  );
};

export const DialogHeader: React.FC<DialogHeaderProps> = ({
  children,
  title,
  subtitle,
  showCloseButton = true,
  closeLabel = EN_US_COMMON_LABELS.close,
  onClose,
  ...others
}) => {
  const props = withoutTestIdProps(others);

  if (children) {
    return (
      <Box
        data-testid={slotTestId(others, 'header', 'dialog')}
        sx={{
          p: DIALOG_HEADER_CHILDREN_PADDING_UNITS,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {children}
      </Box>
    );
  }

  return (
    <MuiDialogTitle
      data-testid={slotTestId(others, 'title', 'dialog')}
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        pb: subtitle
          ? DIALOG_TITLE.paddingBottomUnits.withSubtitle
          : DIALOG_TITLE.paddingBottomUnits.plain,
      }}
      {...props}
    >
      <Box>
        <Typography variant="h6" component="div">
          {title}
        </Typography>
        {subtitle && (
          <Typography
            variant="body2"
            color="text.secondary"
            // A name that is one long word breaks here instead of leaving the dialog.
            sx={{ mt: DIALOG_TITLE.subtitleGapUnits, overflowWrap: 'anywhere' }}
          >
            {subtitle}
          </Typography>
        )}
      </Box>
      {showCloseButton && onClose && (
        <IconButton
          aria-label={closeLabel}
          onClick={onClose}
          data-testid={childTestId(others, 'close', 'dialog')}
          sx={{
            color: 'text.secondary',
            '&:hover': {
              backgroundColor: 'action.hover',
            },
          }}
        >
          <CloseIcon />
        </IconButton>
      )}
    </MuiDialogTitle>
  );
};

/**
 * Top padding for a body that sits directly under the title.
 *
 * MUI zeroes it there (`.MuiDialogTitle-root + &` on a non-`dividers` content),
 * assuming the title's own bottom padding is the whole gap. That assumption
 * breaks for a body opening with an outlined field: a filled field floats its
 * label ABOVE the input's border box, and `DialogContent` is `overflow-y: auto`
 * — a clipping box — so the label gets sliced in half (FUT-544: "Tipo" in the
 * "Novo insumo" dialog).
 *
 * Reserve the overhang rather than restore the full 24px: the title already
 * contributes its bottom padding, so a shrunk label's `translate(…, -9px)` is
 * all that is missing. 12px clears it and leaves the gap visually tight.
 */
const TITLED_BODY_PADDING_TOP = DIALOG_TITLED_BODY_PADDING_TOP_UNITS;

/**
 * `.MuiDialogTitle-root + &` is `(0,2,0)`-specific and a plain `sx` entry is
 * `(0,1,0)`, so the padding above only survives the cascade by naming the class
 * again — `(0,3,0)`. Scoped to the title-following case so an untitled dialog
 * keeps MUI's roomier default.
 */
const TITLED_BODY_SELECTOR = '.MuiDialogTitle-root + &.MuiDialogContent-root';

export const DialogContent: React.FC<DialogContentProps> = ({
  children,
  dividers = false,
  dense = false,
  ...others
}) => (
    <MuiDialogContent
      data-testid={slotTestId(others, 'content', 'dialog')}
      dividers={dividers}
      sx={{
        padding: dense ? DIALOG_CONTENT_PADDING_UNITS.dense : DIALOG_CONTENT_PADDING_UNITS.normal,
        [TITLED_BODY_SELECTOR]: { paddingTop: TITLED_BODY_PADDING_TOP },
        '&.MuiDialogContent-dividers': {
          borderTop: '1px solid',
          borderBottom: '1px solid',
          borderColor: 'divider',
        },
      }}
      {...withoutTestIdProps(others)}
    >
      {children}
    </MuiDialogContent>
  );

const ACTIONS_JUSTIFY = {
  left: 'flex-start',
  center: 'center',
  right: 'flex-end',
  'space-between': 'space-between',
} as const;

export const DialogActions: React.FC<DialogActionsProps> = ({
  children,
  alignment = 'right',
  spacing = DIALOG_ACTIONS.defaultSpacingUnits,
  ...others
}) => {
  return (
    <MuiDialogActions
      data-testid={slotTestId(others, 'actions', 'dialog')}
      sx={{
        justifyContent: ACTIONS_JUSTIFY[alignment] ?? 'flex-end',
        gap: spacing,
        p: DIALOG_ACTIONS.paddingUnits,
      }}
      {...withoutTestIdProps(others)}
    >
      {children}
    </MuiDialogActions>
  );
};