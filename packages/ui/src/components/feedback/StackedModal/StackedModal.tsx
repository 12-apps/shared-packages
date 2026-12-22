import Dialog from '@mui/material/Dialog/index.js';
import Slide from '@mui/material/Slide/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { TransitionProps } from '@mui/material/transitions/index.js';
import type { FC } from 'react';
import React, { forwardRef, useId } from 'react';
import { usePanelChrome } from './StackedModal.hooks';
import { modalAriaIds, resolveModalContent, useUnnamedDialogWarning, withDefaults } from './StackedModal.content';
import { ModalPanelContents } from './StackedModal.parts';
import type { PanelStyleProps } from './StackedModal.styles';
import { dialogRootStyles, STYLE_ONLY_PROPS } from './StackedModal.styles';
import type { StackedModalProps } from './StackedModal.types';

const StyledDialog = styled(Dialog, {
  shouldForwardProp: (prop) => !STYLE_ONLY_PROPS.includes(prop as string),
})<PanelStyleProps>(({ theme, ...props }) => dialogRootStyles(theme, props));

/** Panels slide in from the right on every device. */
const SlideTransition = forwardRef<HTMLDivElement, TransitionProps>(
  function SlideTransition(props, ref) {
    return (
      <Slide direction="left" ref={ref} {...props}>
        {props.children as React.ReactElement}
      </Slide>
    );
  },
);

/** The modal's props once defaults are applied and its stack identity is settled. */
type ResolvedProps = StackedModalProps & { modalId: string };

const StackedModalPanel: FC<ResolvedProps> = (props) => {
  const {
    open, onClose, glass, navigationTitle, backLabel, closeLabel, hideClose, hideHeader, children, actions, modalId,
    closeOnClickOutside, closeOnEsc, loading, loadingText, fullScreen, maxWidth, size, panelWidth, disableBackdrop,
    disableFocusTrap, keepMounted, rtl, dataTestId,
    'aria-labelledby': ariaLabelledBy, 'aria-describedby': ariaDescribedBy, ...otherProps
  } = props;

  const {
    dialogRef, focusOnEntered, keyGuard, modalRole, isAnimating, showSkeleton, zIndex, isMobile, canGoBack, isRoot,
    handleBack, handleClose,
  } = usePanelChrome({
    open, modalId, loading, closeOnEsc, closeOnClickOutside, disableFocusTrap, onClose,
  });

  useUnnamedDialogWarning(Boolean(hideHeader) && !ariaLabelledBy);

  // A background panel (two or more panels above it) stays mounted, its paper
  // hidden by the role styles. Unmounting it made it come back on Back as a NEW
  // MUI modal, which MUI's manager then took for the top one: it hid the panel
  // drawn above it from assistive tech, pulled the focus out of it, and Escape
  // closed nothing. Kept mounted, MUI's modal order follows the stack (FUT-6992).

  const { content, modalActions, headerActions, hasMobileActions } = resolveModalContent(
    children,
    actions,
    isMobile,
  );
  const { titleId, descId } = modalAriaIds(modalId, ariaLabelledBy, ariaDescribedBy);

  return (
    <StyledDialog
      ref={dialogRef}
      open={Boolean(open)}
      onClose={handleClose}
      fullScreen={fullScreen ?? isMobile}
      modalRole={modalRole}
      isAnimating={isAnimating}
      glass={glass}
      rtl={rtl}
      customMaxWidth={maxWidth}
      panelSize={size}
      panelWidth={panelWidth}
      TransitionComponent={SlideTransition}
      TransitionProps={{ onEntered: focusOnEntered }}
      disableEnforceFocus={disableFocusTrap}
      {...keyGuard}
      maxWidth={maxWidth}
      disableEscapeKeyDown={!closeOnEsc}
      hideBackdrop={disableBackdrop}
      keepMounted={keepMounted}
      aria-labelledby={titleId}
      aria-describedby={descId}
      data-testid={dataTestId}
      sx={{ zIndex }}
      // With no header, the title `titleId` names is content, which the skeleton
      // replaces: the dialog that holds the focus is then named by the wait itself.
      PaperProps={hideHeader && isRoot && showSkeleton ? { 'aria-label': loadingText } : undefined}
      {...otherProps}
    >
      <ModalPanelContents
        backLabel={backLabel}
        closeLabel={closeLabel}
        showSkeleton={showSkeleton}
        loadingText={loadingText}
        titleId={titleId}
        descId={descId}
        navigationTitle={navigationTitle}
        hideClose={hideClose}
        hideHeader={Boolean(hideHeader) && isRoot}
        canGoBack={canGoBack}
        onBack={handleBack}
        onClose={onClose}
        headerActions={headerActions}
        content={content}
        modalActions={modalActions}
        hasMobileActions={hasMobileActions}
        rtl={rtl}
        dataTestId={dataTestId}
      />
    </StyledDialog>
  );
};

export const StackedModal: FC<StackedModalProps> = (props) => {
  // A modal with no caller-supplied id still needs a STABLE one — it keys this
  // panel's entry in the stack, so a value that changed per render (as a
  // `Math.random()` default does) would re-register it on every pass.
  const fallbackId = useId();
  const resolved = withDefaults(props);
  return <StackedModalPanel {...resolved} modalId={resolved.modalId ?? fallbackId} />;
};

// Re-exported so `./StackedModal` stays the single public entry point for the
// component and its stack primitives, as the barrel and existing imports expect.
export {
  ModalStackProvider,
  ModalStackProvider as StackedModalProvider,
  useModalStack,
  useModalStack as useStackedModal,
} from './modal-stack';
export { StackedModalActions, StackedModalContent } from './StackedModal.parts';
