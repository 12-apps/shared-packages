import { useEffect, useRef, useState } from 'react';
import { useModalStack } from './modal-stack.core';
import type { ModalPanelRole } from './StackedModal.types';

/**
 * A PANEL'S PLACE IN THE STACK, FOR BOTH RENDERERS.
 *
 * Plain React and timers only: the web's `StackedModal.hooks.ts` adds the DOM's
 * focus trap and Escape key on top, and `StackedModal.native.tsx` reads the
 * window instead of a media query.
 */

/** MUI Dialog's own default, used when the modal isn't registered in the stack yet. */
export const FALLBACK_Z_INDEX = 1300;
/** Matches the panel's slide duration, so role swaps animate rather than jump. */
export const ROLE_TRANSITION_MS = 300;
/** How long the skeleton outlives `loading`, so the swap to content isn't a flash. */
export const SKELETON_HOLD_MS = 200;

/** Holds the skeleton a beat past `loading` so the swap to content isn't a flash. */
export const useSkeleton = (loading: boolean): boolean => {
  const [showSkeleton, setShowSkeleton] = useState(loading);

  useEffect(() => {
    if (loading) {
      setShowSkeleton(true);
      return;
    }
    const timer = setTimeout(() => setShowSkeleton(false), SKELETON_HOLD_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  return showSkeleton;
};

/** Registers the modal in the stack while open, and unregisters it after it slides out. */
const useStackRegistration = (open: boolean, modalId: string): void => {
  const { pushModal, popModal, isModalInStack } = useModalStack();
  const hasRegisteredRef = useRef(false);

  useEffect(() => {
    if (open && !hasRegisteredRef.current) {
      pushModal(modalId);
      hasRegisteredRef.current = true;
    } else if (!open) {
      hasRegisteredRef.current = false;
    }
  }, [open, modalId, pushModal]);

  useEffect(() => {
    if (open || !isModalInStack(modalId)) return;
    const timer = setTimeout(() => popModal(modalId), ROLE_TRANSITION_MS);
    return () => clearTimeout(timer);
  }, [open, modalId, popModal, isModalInStack]);

  // A panel unmounted while open, or before its slide-out timer fired, still
  // leaves the stack: otherwise its entry stays `primary` and the panel below
  // is stuck as `secondary` (no Esc, no backdrop, a back arrow to nowhere).
  // `popModal(id)` filters by id, so popping one already gone is a no-op, and
  // it is a stable callback, so this runs on unmount (or an id change) only.
  // The registration flag goes with the entry: StrictMode runs this cleanup and
  // then the effects again on the SAME instance, and a flag left `true` would
  // skip the re-push and leave an open panel out of its stack.
  useEffect(
    () => () => {
      popModal(modalId);
      hasRegisteredRef.current = false;
    },
    [modalId, popModal],
  );
};

/** The z-index this panel was assigned when it joined the stack. */
export const usePanelZIndex = (modalId: string, fallback: number): number => {
  const { stack } = useModalStack();
  return stack.find((m) => m.id === modalId)?.zIndex ?? fallback;
};

/**
 * This modal's role in the stack, plus whether it is mid-transition between two
 * roles (which drives the expand/contract animation).
 */
export const useModalRole = (
  open: boolean,
  modalId: string,
): { modalRole: ModalPanelRole; isAnimating: boolean } => {
  const { stack } = useModalStack();
  const [modalRole, setModalRole] = useState<ModalPanelRole>('primary');
  const [isAnimating, setIsAnimating] = useState(false);

  useStackRegistration(open, modalId);

  useEffect(() => {
    if (!open) return;

    const newRole = stack.find((m) => m.id === modalId)?.role;
    if (!newRole || newRole === modalRole) return;

    setIsAnimating(true);
    setModalRole(newRole);
    const timer = setTimeout(() => setIsAnimating(false), ROLE_TRANSITION_MS);
    return () => clearTimeout(timer);
  }, [stack, modalId, open, modalRole]);

  return { modalRole, isAnimating };
};

/**
 * Where a panel sits: whether it can go back (deeper than one panel) and
 * whether it is the bottom of the stack. Read from ITS position, not from the
 * depth alone: once a child opens, the depth says "can go back" for every
 * panel, so the receding root would draw a Back arrow with nowhere to go back
 * to; the root keeps its ✕ instead. Not yet pushed (its first render) and
 * something already below it: NOT the root — so a child never renders a frame
 * without its back arrow.
 */
export const usePanelPlace = (modalId: string): { canGoBack: boolean; isRoot: boolean } => {
  const { currentDepth, stack } = useModalStack();
  const isRoot = (stack[0]?.id ?? modalId) === modalId;
  return { canGoBack: currentDepth > 1 && !isRoot, isRoot };
};

interface CloseHandlerOptions {
  /** Only the top panel responds to a backdrop click or Escape. */
  isPrimary: boolean;
  closeOnClickOutside?: boolean;
  closeOnEsc?: boolean;
  /** Deeper than one panel, so the leading control goes back rather than closing. */
  canGoBack: boolean;
  onClose: () => void;
}

/** The ways out a panel's dismissal takes: a backdrop press, or Escape (Back on Android). */
export type DismissReason = 'backdropClick' | 'escapeKeyDown';

/** The panel's dismissal handlers, honouring which gestures the caller allows. */
export const useCloseHandlers = ({
  isPrimary,
  closeOnClickOutside,
  closeOnEsc,
  canGoBack,
  onClose,
}: CloseHandlerOptions): {
  handleBack: () => void;
  handleClose: (event: object, reason: DismissReason) => void;
} => ({
  handleBack: () => {
    if (canGoBack) onClose();
  },
  handleClose: (_event, reason) => {
    if (!isPrimary) return;
    if (reason === 'backdropClick' && !closeOnClickOutside) return;
    if (reason === 'escapeKeyDown' && !closeOnEsc) return;
    onClose();
  },
});
