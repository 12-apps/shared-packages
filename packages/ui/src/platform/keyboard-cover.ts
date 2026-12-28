import * as React from 'react';

/** What moves less than this at the bottom of a window is the browser's own bar. */
const LEAST_KEYBOARD = 100;

const nothing = (): void => undefined;

/**
 * An on-screen keyboard covers the window and does not shrink it: what is
 * `fixed` to the bottom stays behind it. Only the visual viewport tells. A
 * pinch shrinks that one too, and is no keyboard.
 */
function covered(): number {
  const view = window.visualViewport;
  if (!view || view.scale > 1.01) return 0;
  const page = Math.max(window.innerHeight, document.documentElement.clientHeight);
  const hidden = Math.round(page - view.offsetTop - view.height);
  return hidden < LEAST_KEYBOARD ? 0 : hidden;
}

function onViewport(changed: () => void): () => void {
  const view = window.visualViewport;
  if (!view) return nothing;
  const events = ['resize', 'scroll'] as const;
  events.forEach((event) => view.addEventListener(event, changed));
  return () => events.forEach((event) => view.removeEventListener(event, changed));
}

/** The px an on-screen keyboard covers at the bottom of the window, 0 with none. */
export const useKeyboardCover = (): number => React.useSyncExternalStore(onViewport, covered, () => 0);
