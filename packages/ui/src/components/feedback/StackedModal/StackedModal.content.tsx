import type { FC, ReactNode } from 'react';
import React, { createContext, useEffect } from 'react';
import { EN_US_STACKED_MODAL_LABELS } from '../../../copy/en-US.stacked-modal';
import type { StackedModalProps } from './StackedModal.types';

/**
 * WHAT A PANEL HOLDS, DECIDED THE SAME WAY BY BOTH RENDERERS.
 *
 * No MUI and no react-native: which child is the action bar, where the actions
 * go on a phone, the ARIA ids, the defaults. The web (`StackedModal.tsx`) and
 * native (`StackedModal.native.tsx`) panels draw the result.
 */

/** Sub-element test IDs derive from the modal's own, or stay off when it has none. */
export const testId = (base: string | undefined, suffix: string): string | undefined =>
  base ? `${base}-${suffix}` : undefined;

/**
 * A wrapper marking the subtree that should render as modal actions — the
 * StackedModal pulls it out of `children` and places it by device.
 */
export const StackedModalActions: FC<{ children?: ReactNode }> = ({ children }) => <>{children}</>;

/** `StackedModalContent`'s inset in spacing steps, when the panel names no `gutter`. */
const CONTENT_GUTTER = 3;

/** How a panel wants the content inside it to stand. */
export type PanelFrame = Pick<StackedModalProps, 'gutter' | 'fillContent'>;

/** Each panel sets its own, so one opened from inside another starts from the default. */
export const PanelFrameContext = createContext<PanelFrame>({});

/** The content's inset in spacing steps: all round, and at the bottom. */
export const contentInset = ({ gutter = CONTENT_GUTTER, fillContent }: PanelFrame): { all: number; bottom: number } => ({
  all: gutter,
  bottom: fillContent ? 0 : gutter,
});

/** Separates the `StackedModalActions` subtree from the rest of the content. */
const splitModalChildren = (children: ReactNode): { content: ReactNode; actions: ReactNode } => {
  let actions: ReactNode = null;

  React.Children.forEach(children, (child) => {
    if (React.isValidElement<{ children?: ReactNode }>(child) && child.type === StackedModalActions) {
      actions = child.props.children;
    }
  });

  const content = React.Children.toArray(children).filter(
    (child) => !(React.isValidElement(child) && child.type === StackedModalActions),
  );

  return { content, actions };
};

/**
 * Works out what renders where: a `StackedModalActions` child wins over the
 * `actions` prop, and on phones those actions move out of the header into a
 * pinned bottom bar.
 */
export const resolveModalContent = (
  children: ReactNode,
  actions: ReactNode,
  isMobile: boolean,
): {
  content: ReactNode;
  modalActions: ReactNode;
  headerActions: ReactNode;
  hasMobileActions: boolean;
} => {
  const { content, actions: childActions } = splitModalChildren(children);
  const modalActions = childActions ?? actions;
  return {
    content,
    modalActions,
    headerActions: isMobile ? null : modalActions,
    hasMobileActions: Boolean(isMobile && modalActions),
  };
};

/** The panel's own ARIA ids, unless the caller wired it to its own labels. */
export const modalAriaIds = (
  modalId: string,
  ariaLabelledBy?: string,
  ariaDescribedBy?: string,
): { titleId: string; descId: string } => ({
  titleId: ariaLabelledBy || `modal-title-${modalId}`,
  descId: ariaDescribedBy || `modal-desc-${modalId}`,
});

/**
 * With no header, the title the panel is labelled by is content, which the skeleton
 * replaces: the dialog that holds the focus is then named by the wait itself.
 */
export const waitingName = (unnamed: boolean, loadingText?: string) =>
  unnamed ? { 'aria-label': loadingText } : undefined;

const DEFAULTS: Partial<StackedModalProps> = {
  open: false,
  glass: false,
  navigationTitle: '',
  closeOnClickOutside: true,
  closeOnEsc: true,
  loading: false,
  loadingText: EN_US_STACKED_MODAL_LABELS.loading,
  maxWidth: false,
  disableBackdrop: false,
  disableFocusTrap: false,
  keepMounted: false,
  rtl: false,
};

/**
 * Fills in the defaults for props the caller left `undefined`. A table plus one
 * loop, rather than a default per destructured prop — each of those is a branch,
 * and fifteen of them put the component over the complexity bar on their own.
 */
export const withDefaults = (props: StackedModalProps): StackedModalProps => {
  const resolved = { ...props };
  for (const [key, value] of Object.entries(DEFAULTS)) {
    const prop = key as keyof StackedModalProps;
    if (resolved[prop] === undefined) {
      Object.assign(resolved, { [prop]: value });
    }
  }
  return resolved;
};

/**
 * `hideHeader` removes the bar that names the dialog; without an
 * `aria-labelledby` of the caller's own, the dialog has no accessible name.
 */
export const useUnnamedDialogWarning = (unnamed: boolean): void => {
  useEffect(() => {
    const development = typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';
    if (unnamed && development) {
      // eslint-disable-next-line no-console -- a config warning has no other channel.
      console.warn(
        'StackedModal: `hideHeader` without `aria-labelledby` leaves the dialog unnamed. ' +
          "Point `aria-labelledby` at your content header's title.",
      );
    }
  }, [unnamed]);
};
