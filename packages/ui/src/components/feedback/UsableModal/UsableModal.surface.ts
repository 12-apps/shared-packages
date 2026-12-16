import { useEffect, useState } from 'react';

import type { UsableModalLayout } from './UsableModal.types';

/** The two surfaces a `UsableModal` draws: a stacked panel, or a bottom sheet. */
export type UsableModalSurface = 'modal' | 'sheet';

/**
 * How long a closed surface stays mounted: longer than its own way out — the
 * drawer's slide-down (225 ms) and the stacked modal's leaving its stack
 * (300 ms) — so neither is cut off.
 */
export const SURFACE_EXIT_MS = 400;

/** The surface a layout asks for, given whether the screen is a phone's. */
export function surfaceFor(layout: UsableModalLayout, phone: boolean): UsableModalSurface {
  if (layout !== 'auto') return layout;
  return phone ? 'sheet' : 'modal';
}

/**
 * The surface is chosen when the modal OPENS and kept until it closes: a phone
 * turned to landscape, or a window narrowed past `sm`, mid-task, does not swap
 * the surface and throw away what the person typed. The next opening asks the
 * viewport again.
 *
 * Once closed, and its way out run, the surface is let go of: every opening
 * starts with a fresh body on both surfaces (the sheet would otherwise keep its
 * content mounted, and the last half-written form, while the stacked modal
 * drops its own), and a closed sheet leaves nothing on the page — not even the
 * drawer's edge strip that swallows taps and swipes the sheet open.
 *
 * An open modal never has no surface: if the exit timer of a just-closed modal
 * fires as it reopens, the next render draws it again.
 *
 * Each renderer answers `viewport` its own way — a media query on the web, the
 * window on native — and both hold it the same way here.
 */
export function useOpenedSurface(open: boolean, viewport: UsableModalSurface): UsableModalSurface | null {
  const [surface, setSurface] = useState<UsableModalSurface | null>(open ? viewport : null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSurface(viewport);
  } else if (open && surface === null) {
    setSurface(viewport);
  }
  useEffect(() => {
    if (open || surface === null) return;
    const timer = setTimeout(() => setSurface(null), SURFACE_EXIT_MS);
    return () => clearTimeout(timer);
  }, [open, surface]);
  return surface;
}
