import * as React from 'react';

import { moveKeyboardFocus } from './focus.native';

/** The part of a browser read here; React Native's own types have none of it. */
interface FocusDocument {
  activeElement: unknown;
  body: unknown;
  contains: (node: unknown) => boolean;
  addEventListener: (type: string, listener: (event: { target: unknown }) => void, capture: boolean) => void;
  removeEventListener: (type: string, listener: (event: { target: unknown }) => void, capture: boolean) => void;
}

function browserDocument(): FocusDocument | null {
  const { document: page } = globalThis as { document?: Partial<FocusDocument> };
  // Some libraries put a bare `document` on a device: only one that tells of its focus counts.
  return page?.contains && page.addEventListener ? (page as FocusDocument) : null;
}

/** An overlay whose content is on the page, and where the focus goes when it leaves. */
interface StandingOverlay {
  /** The control the overlay belongs to, where the overlay knows it. */
  to?: React.RefObject<object | null>;
  /** What had the focus as it opened, then what the overlay below it would go back to. */
  openers: unknown[];
}

/** Every overlay on the page, the last opened last. One closing in the commit that opens another is still here. */
const standing: StandingOverlay[] = [];

function waysBack(overlay: StandingOverlay | undefined): unknown[] {
  if (!overlay) return [];
  return overlay.to?.current ? [overlay.to.current, ...overlay.openers] : overlay.openers;
}

function openersNow(doc: FocusDocument): unknown[] {
  return [doc.activeElement, ...waysBack(standing[standing.length - 1])].filter((node) => node && node !== doc.body);
}

/** Focuses the first of `targets` that is on the page and takes the focus. */
function focusFirstOf(doc: FocusDocument, targets: unknown[]): void {
  for (const target of targets) {
    if (typeof target !== 'object' || !doc.contains(target)) continue;
    moveKeyboardFocus(target);
    if (doc.activeElement === target) return;
  }
}

/**
 * Gives the keyboard's focus back to what opened an overlay. Render it INSIDE the
 * overlay's `Modal`: it reads the opener as the content appears and gives the focus
 * back as the content leaves.
 *
 * - The opener is read in an insertion effect: a field with `autoFocus` takes the
 *   focus in the layout phase, before any layout effect.
 * - When the opener is gone (a menu's item, a button in an overlay that closed),
 *   the focus goes to what opened that menu or that overlay.
 * - react-native-web's focus trap restores what it recorded as it unmounts, and it
 *   pulls back a focus the caller moved while the overlay was closing. The cleanup
 *   of a component inside the trap runs after the trap's own, so the caller's move
 *   is seen here and has the last word.
 * - An overlay opened over this one, or as this one closed, keeps the focus.
 *
 * A device has no `document`: nothing runs there.
 */
export function ReturnFocus({ to }: { to?: React.RefObject<object | null> }): null {
  const overlay = React.useRef<StandingOverlay>({ openers: [] });
  React.useInsertionEffect(() => {
    const doc = browserDocument();
    if (!doc) return;
    overlay.current = { to, openers: openersNow(doc) };
    standing.push(overlay.current);
  }, [to]);
  React.useEffect(() => {
    const doc = browserDocument();
    if (!doc) return undefined;
    const own = overlay.current;
    // StrictMode runs the cleanup below once on a mounted overlay.
    if (!standing.includes(own)) standing.push(own);
    // Where the focus was sent since the last key or press: one of these that is
    // still on the page once the overlay is gone is where the caller moved it.
    let sent: unknown[] = [];
    const onFocus = (event: { target: unknown }): void => {
      sent.push(event.target);
    };
    const onInput = (): void => {
      sent = [];
    };
    doc.addEventListener('focus', onFocus, true);
    doc.addEventListener('keydown', onInput, true);
    doc.addEventListener('pointerdown', onInput, true);
    return () => {
      doc.removeEventListener('focus', onFocus, true);
      doc.removeEventListener('keydown', onInput, true);
      doc.removeEventListener('pointerdown', onInput, true);
      const at = standing.indexOf(own);
      standing.splice(at, 1);
      if (at < standing.length) return;
      const back = waysBack(own);
      const now = doc.activeElement;
      if (now && now !== doc.body && now !== back[0]) return;
      const moved = sent.filter((node) => node !== back[0] && node !== doc.body && doc.contains(node));
      focusFirstOf(doc, [...moved.reverse(), ...back]);
    };
  }, [to]);
  return null;
}
