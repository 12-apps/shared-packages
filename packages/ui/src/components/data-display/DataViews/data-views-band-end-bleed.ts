import type { Theme } from "@mui/material/styles/index.js";

import { appFrameEndBleedUnder } from "../../layout/AppFrame/AppFrame.metrics";
import { TOOLBAR_BAND_INSET } from "./data-views-toolbar-band";

/**
 * The web band's END bleed (FUT-9273): out to `AppFrame.Main`'s very edge, by
 * the page's gutter or Main's end room when that is larger, so the band's
 * ground reaches the edge under what the host floats there (a tab) while its
 * controls are padded back clear of it. With no room it is the plain
 * `compact` / `wide` inset, as before. Web only: it reads the MUI theme, which
 * a native consumer cannot resolve.
 */
export function bandEndBleed(theme: Theme): Record<string, { mr: string; pr: string }> {
  return {
    [theme.breakpoints.up("xs")]: appFrameEndBleedUnder(theme.spacing(TOOLBAR_BAND_INSET.compact)),
    [theme.breakpoints.up("md")]: appFrameEndBleedUnder(theme.spacing(TOOLBAR_BAND_INSET.wide)),
  };
}
