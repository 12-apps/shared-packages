import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { MODAL_STACK_BASE_Z_INDEX, MODAL_STACK_Z_INDEX_STEP } from '../../../tokens/layers.core';
import type { ModalInfo, ModalPanelRole, ModalStackContextValue } from './StackedModal.types';

/**
 * THE MODAL STACK BOTH RENDERERS KEEP — and nothing that needs a DOM.
 *
 * The web provider (`./modal-stack`) adds the body scroll lock on top of it;
 * the native one (`./modal-stack.native`) has no body to lock. Both read and
 * write THIS context, so a `StackedModal` and a `UsableModal` built for the
 * same renderer always join the same stack.
 *
 * MUI Dialog default z-index; each panel in the stack sits 10 above the last.
 * Imported rather than declared here: anything that portals out of a panel has
 * to clear this ladder, so the numbers are shared with the token that tells it
 * how — see `tokens/layers`.
 */
const BASE_Z_INDEX = MODAL_STACK_BASE_Z_INDEX;
const Z_INDEX_STEP = MODAL_STACK_Z_INDEX_STEP;

const noop = (): void => {
  /** do nothing */
};

/** What a `StackedModal` reads with no provider above it: an empty stack nothing can push onto. */
const NO_STACK: ModalStackContextValue = {
  stack: [],
  pushModal: noop,
  popModal: noop,
  clearStack: noop,
  currentDepth: 0,
  isModalInStack: () => false,
  getModalRole: () => null,
};

export const ModalStackContext = createContext<ModalStackContextValue>(NO_STACK);

/**
 * Whether a `ModalStackProvider` is above this point. A component that opens a
 * `StackedModal` on its own (`UsableModal`) brings a provider only when the
 * host has none, so its panel still joins a stack the host already keeps.
 */
export const useInModalStack = (): boolean => useContext(ModalStackContext) !== NO_STACK;

export const useModalStack = (): ModalStackContextValue => {
  const context = useContext(ModalStackContext);
  if (!context) {
    throw new Error('useModalStack must be used within a ModalStackProvider');
  }
  return context;
};

/** Top of the stack drives the view; the one behind it recedes; the rest are hidden. */
const roleAt = (index: number, depth: number): ModalPanelRole => {
  if (index === depth - 1) return 'primary';
  if (index === depth - 2) return 'secondary';
  return 'background';
};

/** Re-derive every role from stack position — the one place roles are assigned. */
const withRoles = (stack: ModalInfo[]): ModalInfo[] =>
  stack.map((modal, index) => ({ ...modal, role: roleAt(index, stack.length) }));

/** The stack's state and its operations: what a provider hands its context. */
export const useModalStackValue = (): ModalStackContextValue => {
  const [stack, setStack] = useState<ModalInfo[]>([]);

  const pushModal = useCallback((modalId: string) => {
    setStack((prev) => {
      if (prev.some((m) => m.id === modalId)) return prev;
      const entry: ModalInfo = {
        id: modalId,
        zIndex: BASE_Z_INDEX + prev.length * Z_INDEX_STEP,
        role: 'primary',
      };
      return withRoles([...prev, entry]);
    });
  }, []);

  const popModal = useCallback((modalId?: string) => {
    setStack((prev) =>
      withRoles(modalId ? prev.filter((m) => m.id !== modalId) : prev.slice(0, -1)),
    );
  }, []);

  const clearStack = useCallback(() => setStack([]), []);

  const isModalInStack = useCallback(
    (modalId: string) => stack.some((m) => m.id === modalId),
    [stack],
  );

  const getModalRole = useCallback(
    (modalId: string) => stack.find((m) => m.id === modalId)?.role ?? null,
    [stack],
  );

  return useMemo(
    () => ({
      stack,
      pushModal,
      popModal,
      clearStack,
      currentDepth: stack.length,
      isModalInStack,
      getModalRole,
    }),
    [stack, pushModal, popModal, clearStack, isModalInStack, getModalRole],
  );
};
