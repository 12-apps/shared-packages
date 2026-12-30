import { useCallback, useEffect, useRef } from "react";

/** Puts a drawn box where a hook can read it, whatever the renderer's own type for it is. */
type Attach = (node: unknown) => void;

/**
 * Brings what is drawn between two marks into view when it appears, if it
 * appeared off screen. Two marks and not one, so a notice that draws nothing
 * is told from the block after it.
 */
export function useReveal(): { before: Attach; after: Attach } {
  const first = useRef<Element | null>(null);
  const last = useRef<Element | null>(null);
  useEffect(() => {
    const target = first.current?.nextElementSibling;
    if (!(target instanceof HTMLElement) || target === last.current) return;
    // jsdom has no `scrollIntoView`; there is no screen to bring it onto there.
    if (typeof target.scrollIntoView !== "function") return;
    const { top, bottom } = target.getBoundingClientRect();
    if (top >= 0 && bottom <= window.innerHeight) return;
    target.scrollIntoView({ block: "center" });
  }, []);
  const before = useCallback((node: unknown) => {
    first.current = node instanceof Element ? node : null;
  }, []);
  const after = useCallback((node: unknown) => {
    last.current = node instanceof Element ? node : null;
  }, []);
  return { before, after };
}
