/** Shared by the web and native filter bars: no DOM, no MUI. */
import { useState } from "react";

/**
 * Whether a filter control's panel is open — the stretch during which the bar
 * is measured once and then FROZEN, so the field being edited is not promoted
 * out from under the hand (FUT-4144 UI review round 2).
 *
 * Wraps the controls' `onOpenChange` to count the open panels.
 */
export function useBarFrozen(report?: (open: boolean) => void): {
  frozen: boolean;
  onOpenChange: (open: boolean) => void;
} {
  const [openCount, setOpenCount] = useState(0);
  return {
    frozen: openCount > 0,
    onOpenChange: (open) => {
      setOpenCount((count) => Math.max(0, count + (open ? 1 : -1)));
      report?.(open);
    },
  };
}
