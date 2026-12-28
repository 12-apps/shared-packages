import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A host callback with its pending flag. `run` answers whether it went through:
 * a rejection only re-enables the button, since the host already reports it.
 */
export function usePending<A extends unknown[]>(
  act: (...args: A) => Promise<void>,
): { pending: boolean; run: (...args: A) => Promise<boolean> } {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (...args: A) => {
      if (busy.current) return false;
      busy.current = true;
      setPending(true);
      try {
        await act(...args);
        return true;
      } catch {
        return false;
      } finally {
        busy.current = false;
        if (mounted.current) setPending(false);
      }
    },
    [act],
  );

  return { pending, run };
}
