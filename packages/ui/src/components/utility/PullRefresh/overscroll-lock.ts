/**
 * THE DOCUMENT'S OVERSCROLL, BORROWED AND GIVEN BACK.
 *
 * `overscroll-behavior-y: contain` turns the BROWSER's own pull to refresh off
 * and leaves its bounce and glow alone; `none` would take those too. WebKit
 * reads it on `html`, Chromium on `body`, so both are set.
 *
 * Holders are counted. Saving the value at mount and writing it back at unmount
 * goes wrong when two mounts overlap: the second saves the first one's
 * `contain` and writes it back last, and the document never refreshes again.
 */
const holders = new WeakMap<Element, number>();

/** The inline value found by the FIRST holder. */
const original = new WeakMap<Element, string>();

/** Takes the lock and returns what gives it back; a second call of that does nothing. */
export function acquireOverscrollLock(): () => void {
  const targets = [document.documentElement, document.body];
  targets.forEach((element) => {
    const held = holders.get(element) ?? 0;
    if (held === 0) {
      original.set(element, element.style.overscrollBehaviorY);
      element.style.overscrollBehaviorY = 'contain';
    }
    holders.set(element, held + 1);
  });

  let released = false;
  return () => {
    if (released) return;
    released = true;
    targets.forEach((element) => {
      const held = (holders.get(element) ?? 1) - 1;
      if (held > 0) {
        holders.set(element, held);
        return;
      }
      element.style.overscrollBehaviorY = original.get(element) ?? '';
      holders.delete(element);
      original.delete(element);
    });
  };
}
