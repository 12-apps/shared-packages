import type { Theme } from "@mui/material/styles/index.js";

import { appFrameEndBleed } from "../../layout/AppFrame/AppFrame.metrics";

/**
 * The toolbar band's horizontal inset, in spacing units, for BOTH renderers
 * (`data-views-toolbar.tsx`, `data-views-toolbar.native.tsx`): the band pulls
 * out over the page's own padding by this much and pads its row back in by
 * the same, so its top and bottom rules run to the page's edges while the
 * controls stay on the page's content line. The web takes `compact` below
 * `md` and `wide` from it (its page pads 24 px there). The native renderer
 * takes `compact` at every width: a native host such as a `Screen` with
 * `p={2}` pads 16 px at any width, so `wide` would draw the band off screen.
 *
 * It is also the row's width: without it the native row was 32 px narrower
 * than the web's on the same page, and at 320 that was the room "Mais" needed
 * beside the magnifier and the compact Exibir and Exportar.
 */
export const TOOLBAR_BAND_INSET = { compact: 2, wide: 3 } as const;

/**
 * The web band's END bleed (FUT-9273): out by the page's gutter, but only the
 * part of it beyond `AppFrame.Main`'s end room, so a band never reaches under
 * what the host keeps that strip for (a floating tab). With no room it is the
 * plain `compact` / `wide` inset, as before.
 */
export function bandEndBleed(theme: Theme): Record<string, { mr: string; pr: string }> {
  return {
    [theme.breakpoints.up("xs")]: appFrameEndBleed(theme.spacing(TOOLBAR_BAND_INSET.compact)),
    [theme.breakpoints.up("md")]: appFrameEndBleed(theme.spacing(TOOLBAR_BAND_INSET.wide)),
  };
}
