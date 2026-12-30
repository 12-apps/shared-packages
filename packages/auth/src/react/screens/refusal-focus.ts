import { useCallback, useEffect, useRef, type RefObject } from "react";

import { useTheme } from "@12-apps/ui/mui/styles";

/**
 * The web's half of the floating refusal (`FailureBanner`, `./shared`): what
 * has the keyboard's focus stays clear of it. A device's layer covers no
 * keyboard focus of its own, so its half is empty (`./refusal-focus.native`).
 */

/** The room above the refusal (below the header) and below it (above a focused control). */
const GAP_UNITS = 1.5;

/**
 * Keep the control a keyboard user moves to clear of the refusal (WCAG 2.4.11).
 *
 * The browser scrolls a focused control into view, and a control under the
 * refusal counts as in view: the refusal is not the window's edge. The root's
 * `scroll-padding-top` is what says where the view starts, so while the refusal
 * is up it is the refusal's bottom edge plus the gap. The host's own value comes
 * back when the refusal goes. The pinned sign-up block reserves its room at the
 * bottom the same way (`useReserveFocusRoom`, `../pages/signup-pin.ts`).
 *
 * Measured before this, sign-up at 320×568 after a weak password: Shift+Tab
 * from "Criar conta" put focus on the password field with none of it visible,
 * under the refusal.
 */
function useReserveFocusRoomBelow(ref: RefObject<HTMLElement | null>): void {
  const theme = useTheme();
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const root = document.documentElement;
    const before = root.style.scrollPaddingTop;
    const gap = theme.spacing(GAP_UNITS);
    const publish = (): void => {
      root.style.scrollPaddingTop = `calc(${el.getBoundingClientRect().bottom}px + ${gap})`;
    };
    publish();
    // jsdom has no ResizeObserver; losing it costs the resize case only.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(publish);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      root.style.scrollPaddingTop = before;
    };
  }, [ref, theme]);
}

/**
 * Whether the refusal hides `control`: whether it is what shows at the
 * control's middle, where the control's label is. A sliver showing past the
 * refusal's edge does not show what has focus.
 *
 * `elementFromPoint` settles it where the boxes overlap, so a layer opened OVER
 * the refusal (the account menu, still scaled mid-animation when it takes
 * focus) is not counted as under it. jsdom has no `elementFromPoint`; there the
 * boxes alone decide.
 */
function hidesMiddleOf(layer: HTMLElement, control: HTMLElement): boolean {
  const box = control.getBoundingClientRect();
  const over = layer.getBoundingClientRect();
  const x = (box.left + box.right) / 2;
  const y = (box.top + box.bottom) / 2;
  if (x < over.left || x > over.right || y < over.top || y > over.bottom) return false;
  if (typeof document.elementFromPoint !== "function") return true;
  const top = document.elementFromPoint(x, y);
  return top !== null && layer.contains(top);
}

/** The control that holds focus, unless it is in the refusal or nowhere. */
function focusedOutside(layer: HTMLElement): HTMLElement | null {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement) || focused === document.body) return null;
  return layer.contains(focused) ? null : focused;
}

/**
 * Keep the control with focus in sight while the refusal is up — the half the
 * scroll padding cannot do on its own (WCAG 2.4.11).
 *
 * The padding clears every control the page can scroll to below the refusal.
 * It does nothing at the top of the page, where a scroll of 0 leaves no room
 * above: the sign-up name field at 320×568 and 360×640, and the Google button
 * of a login with no header (at 1280×800 all of it but its bottom 10px). And it
 * only steers focus that MOVES. So, each a frame late, after the browser's own
 * scrolling:
 *
 * - **Focus moves onto a control the refusal hides.** Whoever went back up to
 *   fix the form is past the refusal's message, so it closes, as if they had
 *   closed it.
 * - **The refusal opens (or grows) over the control that has focus** — Enter
 *   pressed in the name field. The control is scrolled clear if the page can.
 *   Where it cannot, focus goes to the refusal, which is what there is to read,
 *   and comes back to the control when the refusal closes.
 */
function useKeepFocusInSight(ref: RefObject<HTMLElement | null>, onClose: () => void): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const layer = ref.current;
    if (!layer) return undefined;
    let moved = 0;
    let opened = 0;
    let returnTo: HTMLElement | null = null;
    const onFocusIn = (): void => {
      // Focus went somewhere else by itself: nothing is owed back.
      if (!layer.contains(document.activeElement)) returnTo = null;
      cancelAnimationFrame(moved);
      moved = requestAnimationFrame(() => {
        const focused = focusedOutside(layer);
        if (focused && hidesMiddleOf(layer, focused)) close.current();
      });
    };
    // The control that held focus as the refusal opened. Only that one, and only
    // while it still holds focus: once focus moves, the rule above decides.
    const heldAtOpen = focusedOutside(layer);
    const onOpen = (): void => {
      cancelAnimationFrame(opened);
      opened = requestAnimationFrame(() => {
        const held = heldAtOpen;
        if (!held || document.activeElement !== held || !hidesMiddleOf(layer, held)) return;
        // jsdom has no `scrollIntoView`; there is no page to scroll there.
        if (typeof held.scrollIntoView === "function") held.scrollIntoView({ block: "nearest" });
        if (!hidesMiddleOf(layer, held)) return;
        // The Alert is focusable (`tabIndex=0`) and is the layer's first stop.
        const refusal = layer.querySelector<HTMLElement>('[tabindex="0"]');
        if (!refusal) return;
        refusal.focus({ preventScroll: true });
        returnTo = held;
      });
    };
    document.addEventListener("focusin", onFocusIn);
    // It opens by growing (the Alert's collapse), so its size is what to watch.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onOpen);
    observer?.observe(layer);
    onOpen();
    return () => {
      cancelAnimationFrame(moved);
      cancelAnimationFrame(opened);
      observer?.disconnect();
      document.removeEventListener("focusin", onFocusIn);
      // Closed while holding the focus it took: give focus back where it was.
      const lost = document.activeElement === null || document.activeElement === document.body;
      if (returnTo?.isConnected && lost) returnTo.focus();
    };
  }, [ref]);
}

/** Whether there is a window to float the refusal in: a server has no document to put it in. */
export function canFloat(): boolean {
  return typeof document !== "undefined";
}

/** Keeps the focus in sight of the refusal around `node`, the box this is attached to, until it goes. */
export function useRefusalFocus(onClose: () => void): (node: unknown) => void {
  const layer = useRef<HTMLElement | null>(null);
  const attach = useCallback((node: unknown) => {
    layer.current = node instanceof Element ? node.closest<HTMLElement>("[data-fixed-layer-edge]") : null;
  }, []);
  useReserveFocusRoomBelow(layer);
  useKeepFocusInSight(layer, onClose);
  return attach;
}
