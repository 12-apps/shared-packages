import { useState } from "react";

/**
 * WHETHER THE KEYWORD BOX IS OPEN, owned by the overflow hook rather than the
 * bar: the ladder prices an open box as a box, so it has to know. Kept in the
 * bar, the box opened from the magnifier was still priced as the 40 px icon,
 * and the pills it should have shed were drawn under the toolbar's controls
 * (FUT-9118).
 */
export interface SearchOpenState {
  /** The box was opened from the magnifier; it stays open until its ✕ or Escape. */
  searchOpen?: boolean;
  /** Opens or closes it. Absent on a split built by hand, where the bar keeps its own. */
  onSearchOpenChange?: (open: boolean) => void;
}

/** The open state a split carries, or the bar's own when the split does not carry one. */
export function useSearchOpen(owner: SearchOpenState): [boolean, (open: boolean) => void] {
  const [local, setLocal] = useState(false);
  if (owner.onSearchOpenChange === undefined) return [local, setLocal];
  return [owner.searchOpen === true, owner.onSearchOpenChange];
}
