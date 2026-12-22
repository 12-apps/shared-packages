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
const focusUnlessElsewhere = (root: HTMLElement): void => {
  const { activeElement, body } = root.ownerDocument;
  if (activeElement !== body && !root.contains(activeElement)) return;
  // The panel stays where it is: a long one opens at its start (or comes back
  // where it was left), even with its first control below the fold.
  focusDialogInPlace(root);
};

/**
 * WHERE FOCUS GOES (FUT-7378). MUI's own trap cycles Tab and gives focus back to
 * the opener, but on open it focuses `.MuiDialog-container`, outside the dialog
 * (see `Dialog.focus.ts`). Its children are portalled, so no mount effect here
 * can reach them: the panel is focused from the transition's `onEntered`, and
 * again when it is back on top with the focus left outside its dialog (an
 * opener that is gone). Both back off from a focus already inside the dialog.
 */
const useDialogFocus = (
  ref: RefObject<HTMLElement | null>,
  isPrimary: boolean,
): ((node: HTMLElement) => void) => {
  const primaryNow = useRef(isPrimary);
  const wasPrimary = useRef(isPrimary);

  useEffect(() => {
    primaryNow.current = isPrimary;
    const returned = isPrimary && !wasPrimary.current;
    wasPrimary.current = isPrimary;
    if (returned && ref.current) focusUnlessElsewhere(ref.current);
  }, [ref, isPrimary]);

  // A panel already covered when its slide ends must not take the focus.
  return useCallback((node: HTMLElement) => {
    if (primaryNow.current) focusUnlessElsewhere(node);
  }, []);
};

/** The keys that press a focused control. */
const PRESS_KEYS = new Set(['Enter', ' ']);
const NOT_TYPED_INTO = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);

const isTextField = (element: EventTarget): boolean =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && !NOT_TYPED_INTO.has(element.type)) ||
  (element instanceof HTMLElement && element.isContentEditable);

/**
 * The Enter that opened the panel, still held, must not press the control the
 * panel then focuses (FUT-7378): held on Fechar it closed and reopened in a
 * loop. An auto-repeat is dropped unless its key went down inside this panel;
 * text fields keep their repeats. The release is heard on `window`: a key can
 * come up anywhere.
 */
const useOpeningKeyGuard = (): ((event: KeyboardEvent) => void) => {
  const downHere = useRef(new Set<string>());

  useEffect(() => {
    const release = (event: globalThis.KeyboardEvent) => downHere.current.delete(event.key);
    window.addEventListener('keyup', release, true);
    return () => window.removeEventListener('keyup', release, true);
  }, []);

  return useCallback((event: KeyboardEvent) => {
    if (!PRESS_KEYS.has(event.key)) return;
    if (!event.repeat) {
      downHere.current.add(event.key);
      return;
    }
    if (downHere.current.has(event.key) || isTextField(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);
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
  onClose: () => void;
}

interface PanelChrome {
  dialogRef: RefObject<HTMLDivElement | null>;
  /** For the transition's `onEntered`: moves focus into the dialog. */
  focusOnEntered: (node: HTMLElement) => void;
  /** For the dialog root: holds back the opening key's auto-repeat. */
  onKeyDownCapture: (event: KeyboardEvent) => void;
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
  const { open, modalId, loading, closeOnEsc, closeOnClickOutside, onClose } = options;

  const dialogRef = useRef<HTMLDivElement>(null);
  const { modalRole, isAnimating } = useModalRole(Boolean(open), modalId);
  const showSkeleton = useSkeleton(Boolean(loading));
  const zIndex = usePanelZIndex(modalId, FALLBACK_Z_INDEX);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isPrimary = modalRole === 'primary';
  const { canGoBack, isRoot } = usePanelPlace(modalId);

  const focusOnEntered = useDialogFocus(dialogRef, isPrimary);
  const onKeyDownCapture = useOpeningKeyGuard();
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
    onKeyDownCapture,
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
