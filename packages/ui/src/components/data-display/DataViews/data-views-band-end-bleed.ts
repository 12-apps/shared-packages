import type { Theme } from "@mui/material/styles/index.js";

import { appFrameEndBleed } from "../../layout/AppFrame/AppFrame.metrics";
import { TOOLBAR_BAND_INSET } from "./data-views-toolbar-band";

/**
 * The web band's END bleed (FUT-9273): out by the page's gutter, but only the
 * part of it beyond `AppFrame.Main`'s end room, so a band never reaches under
 * what the host keeps that strip for (a floating tab). With no room it is the
 * plain `compact` / `wide` inset, as before. Web only: it reads the MUI
 * theme, which a native consumer cannot resolve.
 */
export function bandEndBleed(theme: Theme): Record<string, { mr: string; pr: string }> {
  return {
    [theme.breakpoints.up("xs")]: appFrameEndBleed(theme.spacing(TOOLBAR_BAND_INSET.compact)),
    [theme.breakpoints.up("md")]: appFrameEndBleed(theme.spacing(TOOLBAR_BAND_INSET.wide)),
  };
}
