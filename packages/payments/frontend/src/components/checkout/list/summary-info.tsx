import { Box } from "@mui/material";
import { Suspense, type JSX, type ReactNode } from "react";

/**
 * Draws a host's `info` node (a control that explains the summary, such as an
 * (i) button) as a SIBLING of `children` (the toggle button), never inside it:
 * a control in a button is invalid and a screen reader reads it as one. The two
 * share a `position: relative` box, so the host positions its node (absolute)
 * over the words it explains. `info` may be lazy: it renders in a `Suspense` boundary. Absent `info` the children render as they are.
 */
export function BesideSummary({ info, children }: { info?: ReactNode; children: ReactNode }): JSX.Element {
  if (!info) return <>{children}</>;
  return <Box sx={{ position: "relative" }}>{children}<Suspense fallback={null}>{info}</Suspense></Box>;
}
