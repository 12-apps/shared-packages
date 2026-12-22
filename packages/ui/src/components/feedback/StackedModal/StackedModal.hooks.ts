import { useTheme } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import type { KeyboardEvent, RefObject } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { focusDialogInPlace } from '../Dialog/Dialog.focus';
import {
  FALLBACK_Z_INDEX,
  useCloseHandlers,
  useModalRole,
  usePanelPlace,
  usePanelZIndex,
  useSkeleton,
  type DismissReason,
} from './StackedModal.stack';
import type { ModalPanelRole } from './StackedModal.types';

/** Focus on something else on the page (an overlay above the panel) is left alone. */
const focusUnlessElsewhere = (root: HTMLElement, state: { trapped: boolean; loading: boolean }): void => {
  const { activeElement, body } = root.ownerDocument;
  if (activeElement !== body && !root.contains(activeElement)) return;
  // The panel stays where it is: a long one opens at its start (or comes back
  // where it was left).
  focusDialogInPlace(root, state);
};

/**
 * WHERE FOCUS GOES (FUT-7378). MUI's own trap cycles Tab and gives focus back to
 * the opener, but on open it focuses `.MuiDialog-container`, outside the dialog
 * (see `Dialog.focus.ts`). Its children are portalled, so no mount effect here
 * can reach them: the panel is focused from the transition's `onEntered`, and
 * again when it is back on top with the focus left outside its dialog (an
 * opener that is gone). Both back off from a focus already inside the dialog.
 *
 * While `loading` the dialog holds it (FUT-8199): at the open, and when a later
 * load takes the focused control away. When the loading veil leaves, the first
 * focus is decided again only if the dialog still holds it: a control the person
 * moved to is never left.
 */
const useDialogFocus = (
  ref: RefObject<HTMLElement | null>,
  isPrimary: boolean,
  trapped: boolean,
  loading: boolean,
): ((node: HTMLElement) => void) => {
  const primaryNow = useRef(isPrimary);
  const wasPrimary = useRef(isPrimary);
  const loadingNow = useRef(loading);

  useEffect(() => {
    primaryNow.current = isPrimary;
    const returned = isPrimary && !wasPrimary.current;
    wasPrimary.current = isPrimary;
    if (returned && ref.current) focusUnlessElsewhere(ref.current, { trapped, loading: loadingNow.current });
  }, [ref, isPrimary, trapped]);

  useEffect(() => {
    const changed = loadingNow.current !== loading;
    loadingNow.current = loading;
    const dialog = ref.current?.querySelector<HTMLElement>('[role="dialog"]');
    if (!changed || !primaryNow.current || !dialog) return;
    // Loading took the focused control away, or it ended with the dialog still holding the focus.
    const { activeElement } = dialog.ownerDocument;
    const decide = loading ? !dialog.contains(activeElement) : activeElement === dialog;
    if (decide && ref.current) focusUnlessElsewhere(ref.current, { trapped, loading });
  }, [ref, loading, trapped]);

  // A panel already covered when its slide ends must not take the focus.
  return useCallback(
    (node: HTMLElement) => {
      if (primaryNow.current) focusUnlessElsewhere(node, { trapped, loading: loadingNow.current });
    },
    [trapped],
  );
};

/** The keys that press a focused control. */
const PRESS_KEYS = new Set(['Enter', ' ']);
const swallow = (event: KeyboardEvent): void => {
  event.preventDefault();
  event.stopPropagation();
};

/** Whether a key is aimed at the panel: not at the container, backdrop or sentinels around its dialog. */
const inPanel = ({ currentTarget, target }: KeyboardEvent): boolean => {
  const node = target as Element;
  // What portals out of the panel (a menu, a popover) is its own too.
  return !currentTarget.contains(node) || node.closest('[role="dialog"]') !== null;
};

type KeyHandler = (event: KeyboardEvent) => void;
type KeyGuard = { onKeyDownCapture: KeyHandler; onKeyUpCapture: KeyHandler };

/**
 * The Enter or Space that opened the panel, still held, must reach nothing in it
 * (FUT-7378): held on Fechar it closed and reopened in a loop. A key is the
 * panel's own once it goes down, not repeating, inside its dialog since this
 * opening. Until then its repeats and its release are swallowed. A press that
 * starts elsewhere (the container, while the panel slides in), or the window
 * losing focus, takes the key back: a release can be lost.
 */
const useOpeningKeyGuard = (open: boolean, loading: boolean): KeyGuard => {
  const pressedHere = useRef(new Set<string>());

  // A key still held as the veil leaves is taken back too: focus moves under it.
  useEffect(() => {
    if (open) pressedHere.current.clear();
  }, [open, loading]);

  useEffect(() => {
    const keys = pressedHere.current;
    // Runs before the panel's own handler, which takes the key back if the press is inside.
    const pressed = (event: globalThis.KeyboardEvent) => {
      if (!event.repeat) keys.delete(event.key);
    };
    const left = () => keys.clear();
    window.addEventListener('keydown', pressed, true);
    window.addEventListener('blur', left);
    return () => {
      window.removeEventListener('keydown', pressed, true);
      window.removeEventListener('blur', left);
    };
  }, []);

  const onKeyDownCapture = useCallback((event: KeyboardEvent) => {
    if (!PRESS_KEYS.has(event.key)) return;
    if (event.repeat) {
      if (!pressedHere.current.has(event.key)) swallow(event);
    } else if (inPanel(event)) pressedHere.current.add(event.key);
  }, []);
  const onKeyUpCapture = useCallback((event: KeyboardEvent) => {
    if (PRESS_KEYS.has(event.key) && !pressedHere.current.has(event.key)) swallow(event);
  }, []);

  return { onKeyDownCapture, onKeyUpCapture };
};

/** Closes the panel on Escape — only while it is the top one. */
const useEscapeToClose = (active: boolean, onClose: () => void): void => {
  useEffect(() => {
    if (!active) return;

    const handleEsc = (e: globalThis.KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onClose();
    };

    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [active, onClose]);
};

interface PanelChromeOptions {
  open?: boolean;
  modalId: string;
  loading?: boolean;
  closeOnEsc?: boolean;
  closeOnClickOutside?: boolean;
  disableFocusTrap?: boolean;
  onClose: () => void;
}

interface PanelChrome {
  dialogRef: RefObject<HTMLDivElement | null>;
  /** For the transition's `onEntered`: moves focus into the dialog. */
  focusOnEntered: (node: HTMLElement) => void;
  /** For the dialog root: hold back the key that opened the panel. */
  keyGuard: KeyGuard;
  modalRole: ModalPanelRole;
  isAnimating: boolean;
  showSkeleton: boolean;
  zIndex: number;
  isMobile: boolean;
  canGoBack: boolean;
  /**
   * This panel is the bottom of the stack. Read from ITS position, not from the
   * depth: once a child opens, the depth says "can go back" for every panel,
   * the receding root included.
   */
  isRoot: boolean;
  handleBack: () => void;
  handleClose: (event: object, reason: DismissReason) => void;
}

/**
 * Everything the panel needs to render itself: its place in the stack, the
 * viewport it is on, and the handlers that dismiss it. Bundled into one hook so
 * the component stays a description of the markup.
 */
export const usePanelChrome = (options: PanelChromeOptions): PanelChrome => {
  const { open, modalId, loading, closeOnEsc, closeOnClickOutside, disableFocusTrap, onClose } = options;

  const dialogRef = useRef<HTMLDivElement>(null);
  const { modalRole, isAnimating } = useModalRole(Boolean(open), modalId);
  const showSkeleton = useSkeleton(Boolean(loading));
  const zIndex = usePanelZIndex(modalId, FALLBACK_Z_INDEX);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isPrimary = modalRole === 'primary';
  const { canGoBack, isRoot } = usePanelPlace(modalId);

  const focusOnEntered = useDialogFocus(dialogRef, isPrimary, !disableFocusTrap, showSkeleton);
  const keyGuard = useOpeningKeyGuard(Boolean(open), showSkeleton);
  useEscapeToClose(Boolean(open && closeOnEsc) && isPrimary, onClose);

  const { handleBack, handleClose } = useCloseHandlers({
    isPrimary,
    closeOnClickOutside,
    closeOnEsc,
    canGoBack,
    onClose,
  });

  return {
    dialogRef,
    focusOnEntered,
    keyGuard,
    modalRole,
    isAnimating,
    showSkeleton,
    zIndex,
    isMobile,
    canGoBack,
    isRoot,
    handleBack,
    handleClose,
  };
};
