import type { FC, ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { ModalStackContext, useModalStackValue } from './modal-stack.core';

export { useInModalStack, useModalStack } from './modal-stack.core';

/**
 * Locks body scroll while any modal is open, restoring whatever the page had
 * before. Owned by the provider rather than each modal, so nested panels can't
 * fight over the same style.
 */
const useBodyScrollLock = (locked: boolean): void => {
  const originalOverflow = useRef<string>('');

  useEffect(() => {
    const restore = (): void => {
      if (!originalOverflow.current) return;
      document.body.style.overflow = originalOverflow.current;
      originalOverflow.current = '';
    };

    if (locked) {
      if (!originalOverflow.current) {
        originalOverflow.current = document.body.style.overflow || '';
      }
      document.body.style.overflow = 'hidden';
    } else {
      restore();
    }

    return restore;
  }, [locked]);
};

/** The web stack: the shared state (`./modal-stack.core`) plus the page's scroll lock. */
export const ModalStackProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const value = useModalStackValue();
  useBodyScrollLock(value.currentDepth > 0);
  return <ModalStackContext.Provider value={value}>{children}</ModalStackContext.Provider>;
};
