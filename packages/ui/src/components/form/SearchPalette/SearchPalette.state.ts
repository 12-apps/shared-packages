import * as React from 'react';

import type { SearchPaletteBaseProps } from './SearchPalette.base';

/**
 * THE PALETTE'S RULES, WITHOUT A RENDERER: which rows show, which one is
 * active, what committing does, and what the ghost completes. Both builds read
 * them here.
 */

const DEFAULT_MAX_ITEMS = 5;
export const PALETTE_TEST_ID = 'search-palette';

/** Compute the ghost-completion remainder of the top result for `query`. */
export function ghostRemainder(topPrimary: string | undefined, query: string): string {
  if (!query || !topPrimary) return '';
  return topPrimary.toLowerCase().startsWith(query.toLowerCase()) && topPrimary.length > query.length
    ? topPrimary.slice(query.length)
    : '';
}

export interface MatchParts {
  before: string;
  match: string;
  after: string;
}

/** `text` cut around the first case-insensitive occurrence of `query`, or null without one. */
export function splitMatch(text: string, query: string): MatchParts | null {
  const q = query.trim();
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return null;
  const end = at + q.length;
  return { before: text.slice(0, at), match: text.slice(at, end), after: text.slice(end) };
}

/** The options with their defaults filled in. */
export function resolveOpts<T>(props: SearchPaletteBaseProps<T>) {
  return {
    maxItems: props.maxItems ?? DEFAULT_MAX_ITEMS,
    filters: props.filters ?? [],
    activeFilterIds: props.activeFilterIds ?? [],
    isLoading: Boolean(props.isLoading),
    showGhostText: props.showGhostText ?? true,
    autoFocus: props.autoFocus ?? true,
  };
}

export interface PaletteState<T> {
  trimmed: string;
  hasQuery: boolean;
  visible: T[];
  showFooter: boolean;
  /** The footer's place among the rows, or -1 without one. */
  footerIndex: number;
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  /** What completes the query to the top result, or an empty string. */
  ghost: string;
  /** Moves the active row, stopping at either end. */
  move: (delta: number) => void;
  /** Selects the active row, or submits all from the footer. Nothing without a query. */
  commit: () => void;
}

export function usePaletteState<T>(props: SearchPaletteBaseProps<T>): PaletteState<T> {
  const { maxItems, showGhostText } = resolveOpts(props);
  const trimmed = props.value.trim();
  const hasQuery = trimmed.length > 0;
  const visible = props.items.slice(0, maxItems);
  const showFooter = Boolean(props.onSubmitAll) && hasQuery;
  const rowCount = visible.length + (showFooter ? 1 : 0);
  const footerIndex = showFooter ? visible.length : -1;

  const [activeIndex, setActiveIndex] = React.useState(0);
  const lastIndex = Math.max(rowCount - 1, 0);
  // Keep the active row in range as results change (typing, filtering). In the
  // render and not in an effect: an Enter that comes before the effect would
  // find no row.
  if (activeIndex > lastIndex) setActiveIndex(lastIndex);

  const top = visible[0];
  const ghost =
    showGhostText && hasQuery && top ? ghostRemainder(props.getPrimary(top), props.value) : '';

  const move = (delta: number): void =>
    setActiveIndex((i) => Math.min(Math.max(i + delta, 0), lastIndex));

  const commit = (): void => {
    if (!hasQuery) return;
    if (activeIndex === footerIndex) {
      props.onSubmitAll?.(trimmed);
      return;
    }
    const item = visible[activeIndex];
    if (item) props.onSelect(item);
  };

  return { trimmed, hasQuery, visible, showFooter, footerIndex, activeIndex, setActiveIndex, ghost, move, commit };
}
