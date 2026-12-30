import { Portal } from "@12-apps/ui/utility/Portal";

/**
 * Where the refusal's layer is written: a device pins a layer to the view it is
 * in, so inside the form it would scroll with it and be cut by a short window.
 * With no `PortalHost` above, it is drawn in place.
 */
export const OverPage = Portal;

/**
 * The refusal's ceiling, scrolled past: the window less the room over it (76),
 * a small phone's status bar (20) and the gap under it (16).
 */
export const REFUSAL_ROOM = { scroll: true, maxHeight: { viewportMinus: 112 } } as const;
