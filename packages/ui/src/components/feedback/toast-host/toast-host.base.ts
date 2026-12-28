/** Where a stack of raised toasts stands. */
export type ToastPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

/** The side a toast slides in from: its own edge, and the right for a centred stack. */
export const enterSide = (position: ToastPosition): 'left' | 'right' =>
  position.includes('left') ? 'left' : 'right';
