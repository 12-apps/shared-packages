import { useEffect, useRef } from 'react';

/**
 * Focuses an action once when its `autoFocus` turns from false (or absent) to
 * true, and only then: a mount with it already true, a redraw that keeps it
 * true, or a move to another step moves nothing (FUT-9600). The host sets it in
 * answer to the person's own act (a refused write that swaps the primary for
 * another), so the focus follows their action and Enter takes the new one.
 * While the button is disabled (the resolver busy) the focus waits for it.
 */
export function useFocusOnRise(autoFocus: boolean | undefined, disabled: boolean, focus: () => void): void {
  const was = useRef(autoFocus === true);
  const pending = useRef(false);
  const on = autoFocus === true;
  useEffect(() => {
    if (on && !was.current) pending.current = true;
    if (!on) pending.current = false;
    was.current = on;
    if (pending.current && !disabled) {
      pending.current = false;
      focus();
    }
  });
}
