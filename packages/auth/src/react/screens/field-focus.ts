/** What a blur says of where the focus was and where it goes. */
interface Blur {
  currentTarget: unknown;
  relatedTarget?: unknown;
}

/** Spread on a field's toggle: pressing it leaves the caret, and a phone's keyboard, where they are. */
export const KEEP_FIELD_FOCUS = {
  onMouseDown: (event: { preventDefault: () => void }): void => event.preventDefault(),
};

/**
 * An `onBlur` for the box around a field and its toggle: `onLeave` runs when
 * the focus goes out of the box, and not when it moves inside it.
 */
export function useLeave(onLeave: (() => void) | undefined): (event: Blur) => void {
  return ({ currentTarget, relatedTarget }) => {
    const inside =
      relatedTarget instanceof Node && currentTarget instanceof Node && currentTarget.contains(relatedTarget);
    if (!inside) onLeave?.();
  };
}
