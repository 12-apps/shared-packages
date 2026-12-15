import type { FC, ReactNode } from 'react';
import { ModalStackContext, useModalStackValue } from './modal-stack.core';

export { useInModalStack, useModalStack } from './modal-stack.core';

/**
 * The native stack: the same state the web keeps (`./modal-stack.core`). There
 * is no page behind a React Native `Modal` to lock, so there is no scroll lock.
 */
export const ModalStackProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const value = useModalStackValue();
  return <ModalStackContext.Provider value={value}>{children}</ModalStackContext.Provider>;
};
