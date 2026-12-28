"use client";

import { useState } from "react";
import { useTheme } from "@mui/material/styles/index.js";

import { remPx } from "../../../tokens/relative";
import { useMeasuredWidth } from "../../utility/Overflow";
import type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
import { useOverflowArrangement } from "./data-views-overflow.core";
import { isSearchOpen, type SearchOpenState } from "./data-views-search-open";
import type { RangeValue } from "./data-views-types";

// The shapes live in a base file (ADR 0459), re-exported for their callers.
export type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
// Declaring the controls lives in its own module (size gate); re-exported for its callers.
export { isQuickActive, toOverflowFields } from "./data-views-overflow-fields";

/**
 * PROGRESSIVE COLLAPSE — which filter controls fit on the toolbar, measured.
 *
 * Two rules, and both come from watching the all-or-nothing version fail:
 *
 * 1. Controls shed ONE AT A TIME into an overflow, never all at once. With four
 *    filters and room for three, hiding all four throws away the room that was
 *    there.
 * 2. An APPLIED filter is ranked first, not exempt. Applied controls take the
 *    visible slots ahead of idle ones, and go into "Mais" like anything else
 *    when even those slots run out. Exempting them outright — the earlier rule
 *    — meant four applied filters on a phone claimed more width than the row
 *    had, and the bar painted past its own edge: the pills were reachable only
 *    by scrolling the toolbar sideways. Hiding one is safe because "Mais" says
 *    how many applied filters are behind it; scrolling one off-screen says
 *    nothing at all.
 *
 * It MEASURES rather than picking a breakpoint, which is what
 * `FILTERS-CONTRACT.md` asks for: pages declare different numbers of filters
 * with different label lengths, and the same page collapses at a different
 * width in another language. A shared breakpoint is wrong for at least one
 * table by construction.
 *
 * Collapsing is presentation only — nothing here emits a query, drops a filter
 * or changes a rendered row.
 */

/** What the caller renders inline, and what goes behind "Mais", with the bar it measures. */
export interface OverflowSplit<T extends Record<string, unknown>> extends OverflowLayout<T>, SearchOpenState {
  /** Attach to the toolbar row being measured. */
  barRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Split the declared filter controls into what fits and what goes behind
 * "Mais", measured against the live toolbar width.
 *
 * The arithmetic and its signature cache are `useOverflowArrangement`
 * (`data-views-overflow.core`), which the native hook shares.
 */
export function useFilterOverflow<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
  /**
   * A filter control is open — hold the current answer until it closes.
   *
   * Applying a filter changes that control's LABEL ("Valor" becomes "Valor: ≥
   * R$ 1"), which changes its measured width, which re-runs the whole split
   * while its popover is open on top of it. Measured: setting a minimum moved
   * the trigger 192px left, took the popover with it, and pushed two other
   * controls into a newly-appeared "Mais 2" — so reaching for the second bound
   * meant chasing the control across the row. Nobody sets a range that way.
   *
   * Frozen only for the duration: closing re-measures against the new labels,
   * so the row still ends up correct, it just does not rearrange under a hand
   * that is mid-edit.
   */
  frozen = false,
  /** Whether "Exportar" is on the bar — see `rightClusterCost`. */
  hasExport = true,
  showCounter = true, // whether the "N de N" counter is on the bar — see `computeSplit`
  /** A search keyword is committed, so "Limpar" is on the bar — see `splitFilters`. */
  searchApplied = false,
): OverflowSplit<T> {
  // The measurement is `useMeasuredWidth` (`utility/Overflow`): the same
  // ResizeObserver every collapsing cluster in the design system reads, so
  // there is one loop to get right rather than one per bar. `0` until the
  // first measurement lands (and forever under SSR or jsdom), which
  // `computeSplit` reads as "degrade nothing".
  const { ref: barRef, width } = useMeasuredWidth<HTMLDivElement>();
  // The prices follow the theme's type scale, so the answer does too.
  const theme = useTheme();
  // Owned here, not by the bar: the ladder prices an open box (`SearchOpenState`).
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const layout = useOverflowArrangement(all, pills, ranges, {
    measured: width,
    scale: remPx(theme, 1),
    frozen,
    hasExport,
    showCounter,
    searchApplied,
    searchOpen: isSearchOpen({ searchOpen, searchFocused }),
  });
  const open = { searchOpen, onSearchOpenChange: setSearchOpen, searchFocused, onSearchFocusChange: setSearchFocused };
  return { ...layout, barRef, ...open };
}
