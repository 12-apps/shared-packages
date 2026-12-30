/** A press on a device takes no focus from a field, so there is nothing to keep. */
export const KEEP_FIELD_FOCUS = {};

/** An `onBlur` for the box around a field and its toggle: on a device only the field takes focus. */
export function useLeave(onLeave: (() => void) | undefined): () => void {
  return () => onLeave?.();
}
