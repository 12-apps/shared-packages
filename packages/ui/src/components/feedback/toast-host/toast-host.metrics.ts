/** Where raised toasts stand, in px and ms. The web's `ToastContainer` and the native host read it. */
export const TOAST_HOST = {
  /** Above every layer of the page, a modal's 1300 included. */
  zIndex: 9999,
  /** From the screen's edge to the first toast. */
  padding: 16,
  /** Between two toasts, unless the container says otherwise. */
  gap: 8,
  /** MUI's `Slide`, in. */
  slideMs: 300,
} as const;
