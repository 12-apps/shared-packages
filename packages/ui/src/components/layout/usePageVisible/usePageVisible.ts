import * as React from 'react';

/** With no document (a server render) the page counts as on screen, which is how it is first seen. */
const read = (): boolean => typeof document === 'undefined' || document.visibilityState !== 'hidden';

const ON_SCREEN = (): boolean => true;

/**
 * A page brought back by the browser's back-forward cache runs on from where it
 * stopped, and need not fire `visibilitychange`: `pageshow` tells of that one.
 */
function subscribe(onChange: () => void): () => void {
  const restored = (event: PageTransitionEvent): void => {
    if (event.persisted) onChange();
  };
  document.addEventListener('visibilitychange', onChange);
  window.addEventListener('pageshow', restored);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
    window.removeEventListener('pageshow', restored);
  };
}

/** `true` while the page is on screen: not behind another tab, and its window not minimised. */
export function usePageVisible(): boolean {
  return React.useSyncExternalStore(subscribe, read, ON_SCREEN);
}
