/**
 * The host's reporter for an unexpected error (ADR 0440): a failed read or a
 * lost write answer reaches it after the screen has set what it shows. A
 * reporter that throws is the host's defect: it never keeps a screen loading,
 * a button busy, or becomes an unhandled rejection.
 */
export type RbacErrorReporter = (error: unknown, context: string) => void;

export function reportError(onError: RbacErrorReporter | undefined, error: unknown, context: string): void {
  try {
    onError?.(error, context);
  } catch {
    // The reporter's own failure has nowhere safer to go than here.
  }
}
