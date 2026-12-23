import type { ToastBaseProps, ToastContainerBaseProps } from './Toast.base';

export type { ToastContextType, ToastPosition, ToastVariant } from './Toast.base';

/** The web `Toast`: the shared contract, nothing more. */
export type ToastProps = ToastBaseProps;

export interface ToastContainerProps extends ToastContainerBaseProps {
  className?: string;
}
