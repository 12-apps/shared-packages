import { useEffect } from 'react';

/**
 * Escape closes the detail drawn over the list, as its back button does; an
 * undefined `back` listens to nothing. It leaves alone a key an inner control
 * has already answered, and stops nobody else from hearing it, which is why
 * the browser does not use ui's `useEscapeKey`: that one takes the key for itself.
 */
export function useEscapeBack(back: (() => void) | undefined): void {
  useEffect(() => {
    if (!back) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [back]);
}
