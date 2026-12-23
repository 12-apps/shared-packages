import { useEffect, useRef } from 'react';

import type { WebKeyEvent } from '../../../platform/web-keys';

/**
 * WHAT THE WEEK GRID'S AND THE DAY RULER'S DRAGS SHARE (FUT-3825): the window
 * listeners a running drag needs, the ways to abort one, and the click a
 * finished or aborted drag leaves behind.
 */

/** Why a drag ended without being committed. */
export type DragAbort =
  /** Escape pressed while dragging: the button may still be down. */
  | 'escape'
  /** The window lost focus (another app, a dialog): the release may never reach the page. */
  | 'blur'
  /** A move arrived with no button down: the release happened where the page could not see it. */
  | 'released'
  /** The browser took the pointer (a scroll, a system gesture). */
  | 'pointercancel';

/** The window, without the DOM lib: the native grid shares this with its mouse in a browser. No drag of a device comes here. */
interface DragWindow {
  addEventListener: <E>(type: string, listener: (event: E) => void, options?: boolean | { capture: boolean; once: boolean }) => void;
  removeEventListener: <E>(type: string, listener: (event: E) => void, capture?: boolean) => void;
}
const dragWindow = globalThis as unknown as DragWindow;

type DragKey = Pick<WebKeyEvent, 'key' | 'preventDefault' | 'stopPropagation'>;

export interface DragWindowHandlers {
  move: (event: PointerEvent) => void;
  /** The release, wherever it happens: a release outside the grid still commits. */
  up: (event: PointerEvent) => void;
  abort: (reason: DragAbort) => void;
}

/**
 * Listen on the window while `active`: moves, the release, and the four ways a
 * drag is abandoned. Escape is taken in the capture phase and stopped there,
 * so a drawer or dialog around the grid does not also close on it.
 */
export function useDragWindow(active: boolean, handlers: DragWindowHandlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;
  useEffect(() => {
    if (!active) return undefined;
    const onMove = (event: PointerEvent & { buttons: number }): void => {
      if (event.buttons === 0) latest.current.abort('released');
      else latest.current.move(event);
    };
    const onUp = (event: PointerEvent): void => latest.current.up(event);
    const onCancel = (): void => latest.current.abort('pointercancel');
    const onBlur = (): void => latest.current.abort('blur');
    const onKey = (event: DragKey): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      latest.current.abort('escape');
    };
    dragWindow.addEventListener('pointermove', onMove);
    dragWindow.addEventListener('pointerup', onUp);
    dragWindow.addEventListener('pointercancel', onCancel);
    dragWindow.addEventListener('blur', onBlur);
    dragWindow.addEventListener('keydown', onKey, true);
    return () => {
      dragWindow.removeEventListener('pointermove', onMove);
      dragWindow.removeEventListener('pointerup', onUp);
      dragWindow.removeEventListener('pointercancel', onCancel);
      dragWindow.removeEventListener('blur', onBlur);
      dragWindow.removeEventListener('keydown', onKey, true);
    };
  }, [active]);
}

export interface TrailingClick {
  /**
   * Ignore the click this gesture leaves behind. `released`: the button is
   * already up (a commit), so that click is in flight now; otherwise (an
   * abort with the button still down) it follows the coming release.
   */
  arm: (released: boolean) => void;
  /** A new drag starts: nothing to ignore. */
  reset: () => void;
  /** True once, for the click to ignore. */
  take: () => boolean;
}

/**
 * The click a drag leaves behind, and only that one: the flag lives until the
 * task after the release (the browser dispatches the release's click before
 * any task runs) and dies with the next press, so a later click on anything —
 * a block that cannot move, another cell — is never eaten.
 */
export function useTrailingClick(): TrailingClick {
  const armed = useRef(false);
  const undo = useRef<(() => void) | null>(null);

  const clear = (): void => {
    armed.current = false;
    undo.current?.();
    undo.current = null;
  };

  useEffect(() => clear, []);

  const arm = (released: boolean): void => {
    clear();
    armed.current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = (): void => {
      timer = setTimeout(clear, 0);
    };
    dragWindow.addEventListener('pointerdown', clear, true);
    if (released) later();
    else dragWindow.addEventListener('pointerup', later, { capture: true, once: true });
    undo.current = () => {
      if (timer !== undefined) clearTimeout(timer);
      dragWindow.removeEventListener('pointerdown', clear, true);
      dragWindow.removeEventListener('pointerup', later, true);
    };
  };

  const take = (): boolean => {
    const swallow = armed.current;
    if (swallow) clear();
    return swallow;
  };

  return { arm, reset: clear, take };
}
