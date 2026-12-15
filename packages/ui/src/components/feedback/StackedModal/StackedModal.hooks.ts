import { useTheme } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import type { RefObject } from 'react';
import { useEffect, useRef } from 'react';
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

const FOCUSABLE = 'a[href], button, textarea, input, select, [tabindex]:not([tabindex="-1"])';

/** Keeps Tab cycling inside the open panel instead of escaping to the page behind. */
const useFocusTrap = (
  ref: RefObject<HTMLElement | null>,
  isActive: boolean,
  disabled?: boolean,
): void => {
  useEffect(() => {
    if (!isActive || disabled || !ref.current) return;

    const element = ref.current;
    const focusable = element.querySelectorAll(FOCUSABLE);
    const first = focusable[0] as HTMLElement | undefined;
    const last = focusable[focusable.length - 1] as HTMLElement | undefined;

    window.setTimeout(() => first?.focus(), 100);

    const handleTabKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key !== 'Tab') return;
      const atEdge = e.shiftKey ? first : last;
      if (document.activeElement !== atEdge) return;
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    };

    element.addEventListener('keydown', handleTabKey);
    return () => element.removeEventListener('keydown', handleTabKey);
  }, [ref, isActive, disabled]);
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
  const { open, modalId, loading, closeOnEsc, closeOnClickOutside, disableFocusTrap, onClose } =
    options;

  const dialogRef = useRef<HTMLDivElement>(null);
  const { modalRole, isAnimating } = useModalRole(Boolean(open), modalId);
  const showSkeleton = useSkeleton(Boolean(loading));
  const zIndex = usePanelZIndex(modalId, FALLBACK_Z_INDEX);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isPrimary = modalRole === 'primary';
  const { canGoBack, isRoot } = usePanelPlace(modalId);

  useFocusTrap(dialogRef, Boolean(open) && isPrimary, disableFocusTrap);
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
