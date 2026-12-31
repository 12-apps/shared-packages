/**
 * The INLINE filter bar on the native renderer (the web's is
 * `data-views-inline-bar.tsx`): the keyword box, one pill per facet or range
 * that fits, "Mais N" for whatever had no room, and "Limpar".
 *
 * Same props as the web's, with the native `OverflowSplit`: the split carries
 * `measureProps` instead of a `barRef`, and like the web's `barRef` they belong
 * on the whole toolbar ROW the host draws (D12's `GridToolbar`), not on this
 * cluster, because the ladder prices the counter and Exibir/Exportar too.
 *
 * The cluster itself may shrink (`shrink` 1, `minWidth` 0, the web's CSS
 * defaults); its children never do: Yoga's own default `flexShrink` is `0`,
 * which is the web's `"& > *": { flexShrink: 0 }`, so an over-packed estimate
 * overflows and the next measure sheds a control instead of squeezing labels.
 */
import * as React from "react";

import { ClearAllControl, CloseSearchControl, useBarFrozen } from "./data-views-bar-controls.native";
import { PillControl } from "./data-views-category-pill.native";
import type { InlineFilterControlsBaseProps } from "./data-views-filter-panel.types";
import { MoreFilters } from "./data-views-more-filters.native";
import type { OverflowField, OverflowSplit } from "./data-views-overflow.native";
import { isQuickActive } from "./data-views-overflow.native";
import { hasBoundPill } from "./data-views-overflow.base";
import { QuickChip } from "./data-views-quick-chip.native";
import { RangePill } from "./data-views-range-pill.native";
import { InlineKeyword } from "./data-views-search.native";
import { useSearchOpen } from "./data-views-search-open";
import type { QuickFilterConfig, RangeValue } from "./data-views-types";
import type { InlineLevel } from "../../../platform/inline-level";
import { Box } from "../../layout/Box/Box.native";

/** Props of {@link InlineFilterControls}: the web's, with the native split. */
export type InlineFilterControlsProps<T extends Record<string, unknown>> = InlineFilterControlsBaseProps<T> & {
  /** The measured degradation state, computed once by the host's `useFilterOverflow`. */
  split: OverflowSplit<T>;
};

/** The search, in whichever of its two forms the measurement asked for. */
function SearchSlot({
  search,
  onSearchChange,
  collapsed,
  expanded,
  fill,
  onOpen,
  onEscape,
  onFocusChange,
  testIdPrefix,
  hidden,
  measureProps,
  takesOver,
}: {
  hidden?: boolean;
  /** The box holds the whole cluster: its field draws no magnifier (`InlineKeywordProps.iconless`). */
  takesOver: boolean;
  measureProps?: OverflowSplit<Record<string, unknown>>["searchMeasureProps"];
  search: string;
  onSearchChange: (value: string) => void;
  collapsed: boolean;
  expanded: boolean;
  fill: boolean;
  onOpen: () => void;
  onEscape: () => void;
  onFocusChange: (focused: boolean) => void;
  testIdPrefix: string;
}): React.JSX.Element | null {
  if (hidden) return null;
  return (
    <InlineKeyword
      collapsed={collapsed}
      onOpen={onOpen}
      value={search}
      onChange={onSearchChange}
      testId={`${testIdPrefix}-search-all`}
      autoFocus={expanded}
      onEscape={onEscape}
      onFocusChange={onFocusChange}
      fill={fill}
      measureProps={measureProps}
      iconless={takesOver}
    />
  );
}

/** One control on the bar: a quick chip, a multi-select pill or a range. */
function InlineControl<T extends Record<string, unknown>>({
  field,
  pills,
  ranges,
  onTogglePill,
  onChangeRange,
  onClearField,
  onToggleQuick,
  onOpenChange,
  holdsStill,
  testIdPrefix,
}: {
  field: OverflowField<T>;
  onToggleQuick?: (quick: QuickFilterConfig) => void;
  onOpenChange?: (open: boolean) => void;
  holdsStill: boolean;
  pills: Record<string, string[]>;
  ranges: Record<string, RangeValue>;
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onChangeRange: (fieldId: string, range: RangeValue) => void;
  onClearField: (fieldId: string) => void;
  testIdPrefix: string;
}): React.JSX.Element | null {
  if (field.group === "quick" && field.quick) {
    const quick = field.quick;
    return (
      <QuickChip
        quick={quick}
        active={isQuickActive(quick, pills)}
        onToggle={() => onToggleQuick?.(quick)}
        testIdPrefix={testIdPrefix}
      />
    );
  }
  if (field.group === "pill" && field.pill) {
    return (
      <PillControl
        fieldId={field.id}
        pill={field.pill}
        selected={pills[field.id] ?? []}
        onTogglePill={onTogglePill}
        onClearField={onClearField}
        onOpenChange={onOpenChange}
        holdsStill={holdsStill}
        testIdPrefix={testIdPrefix}
      />
    );
  }
  if (field.group === "range" && field.range) {
    return (
      <RangePill
        field={field.range}
        value={ranges[field.id] ?? {}}
        onChange={(range) => onChangeRange(field.id, range)}
        onOpenChange={onOpenChange}
        holdsStill={holdsStill}
        testIdPrefix={testIdPrefix}
      />
    );
  }
  return null;
}

/**
 * The search's three states — resting, expanded-and-sharing, and
 * expanded-and-owning-the-cluster — as on the web (`useSearchMode` there). Once
 * opened the box stays open until its ✕ (or a hardware Escape), and a focused
 * box is a box until it loses the focus, so typing is never interrupted by a
 * re-measure (`SearchOpenState`).
 */
function useSearchMode<T extends Record<string, unknown>>(
  split: OverflowSplit<T>,
): {
  showBox: boolean;
  expanded: boolean;
  fill: boolean;
  takesOver: boolean;
  open: () => void;
  close: () => void;
  onFocusChange: (focused: boolean) => void;
} {
  const search = useSearchOpen(split);
  return {
    showBox: !split.searchCollapsed || search.open,
    expanded: search.opened,
    fill: split.searchCollapsed && search.open,
    takesOver: search.open && split.searchTakeover,
    open: () => search.setOpened(true),
    close: () => {
      search.setOpened(false);
      // Where closing leaves the magnifier, the box holds no focus to keep it
      // open: it is unmounted, and the field's focus goes with it. Asked of
      // the CLOSED bar: the ladder prices an open box as a box, so the bar can
      // read uncollapsed while it is open and the focus kept the empty box
      // open after Escape (FUT-9141). Where the closed box rests (a resting
      // box, or one widened past its rung) the field keeps the caret, and the
      // focus it reports stays true.
      if (split.searchCollapsedAtRest ?? split.searchCollapsed) search.setFocused(false);
    },
    onFocusChange: search.setFocused,
  };
}

type FilterSlotsProps<T extends Record<string, unknown>> = Omit<
  InlineFilterControlsProps<T>,
  "split" | "search" | "hideSearch" | "onSearchChange"
> &
  Pick<OverflowSplit<T>, "inline" | "overflow" | "compactControls" | "clearAllHidden">;

/** Everything right of the search, in the order it sheds: the fields that fit, "Mais N", "Limpar". */
function FilterSlots<T extends Record<string, unknown>>({
  inline,
  overflow,
  pills,
  ranges,
  onTogglePill,
  onChangeRange,
  onClearField,
  onToggleQuick,
  onClearAll,
  onControlOpenChange,
  activeFilterCount,
  compactControls,
  clearAllHidden,
  testIdPrefix,
  clearKey,
}: FilterSlotsProps<T>): React.JSX.Element {
  const clear = useBarFrozen(onControlOpenChange);
  const holdsStill = hasBoundPill(...inline, ...overflow);
  return (
    <>
      {inline.map((field) => (
        <InlineControl
          key={field.id}
          field={field}
          holdsStill={holdsStill}
          onOpenChange={clear.onOpenChange}
          pills={pills}
          ranges={ranges}
          onTogglePill={onTogglePill}
          onChangeRange={onChangeRange}
          onClearField={onClearField}
          onToggleQuick={onToggleQuick}
          testIdPrefix={testIdPrefix}
        />
      ))}
      <MoreFilters
        clearKey={clearKey}
        onOpenChange={clear.onOpenChange}
        onClearAll={onClearAll}
        anyApplied={activeFilterCount > 0}
        compact={compactControls}
        fields={overflow}
        pills={pills}
        ranges={ranges}
        onTogglePill={onTogglePill}
        onChangeRange={onChangeRange}
        onToggleQuick={onToggleQuick}
        testIdPrefix={testIdPrefix}
      />
      {activeFilterCount > 0 && !clearAllHidden && (
        <ClearAllControl
          onClearAll={onClearAll}
          compact={compactControls}
          frozen={clear.frozen}
          testIdPrefix={testIdPrefix}
        />
      )}
    </>
  );
}

/**
 * The filter CONTROLS alone, with no row chrome of their own: the host draws
 * them on its toolbar line and spreads `split.measureProps` on that line.
 */
export function InlineFilterControls<T extends Record<string, unknown>>({
  search,
  hideSearch,
  onSearchChange,
  split,
  ...slots
}: InlineFilterControlsProps<T>): React.JSX.Element {
  const { inline, overflow, compactControls, clearAllHidden } = split;
  const { showBox, expanded, fill, takesOver, open, close, onFocusChange } = useSearchMode(split);
  const { testIdPrefix } = slots;
  // The measured group is mounted only around a control: an empty one is still
  // a child, and the row's gap would draw 8 px after a search-only bar's box.
  const drawsControls = inline.length > 0 || overflow.length > 0 || (slots.activeFilterCount > 0 && !clearAllHidden);
  return (
    <Box
      direction="row"
      align="center"
      wrap={false}
      // Half the gap beside "Fechar busca": the ✕'s own 40px target already sets it apart, and the text needs the room (F13).
      gap={takesOver ? 0.5 : 1}
      shrink={1}
      minWidth={0}
      // The takeover takes what the strip shows, never what the field would draw (`OverflowSplit.stripWidth`).
      // Only it: a shared `fill` box is measured and priced, and held to the strip it priced the whole strip.
      maxWidth={takesOver && split.stripWidth ? split.stripWidth : undefined}
      dataTestId={`${testIdPrefix}-inline-filters`}
    >
      <SearchSlot
        search={search}
        onSearchChange={onSearchChange}
        collapsed={!showBox}
        expanded={expanded}
        fill={fill}
        onOpen={open}
        onEscape={close}
        onFocusChange={onFocusChange}
        testIdPrefix={testIdPrefix}
        hidden={hideSearch}
        // An open box is measured too (`DrawnFurniture.openSearch`), unless it holds the whole cluster.
        measureProps={takesOver ? undefined : split.searchMeasureProps}
        takesOver={takesOver}
      />
      {takesOver ? (
        <CloseSearchControl onClose={close} testIdPrefix={testIdPrefix} />
      ) : !drawsControls ? null : (
        // One measured group, so the ladder reads what the controls drew (`OverflowSplit.controlsMeasureProps`).
        <Box direction="row" align="center" wrap={false} gap={1} shrink={0} {...split.controlsMeasureProps}>
          <FilterSlots
            {...slots}
            inline={inline}
            overflow={overflow}
            compactControls={compactControls}
            clearAllHidden={clearAllHidden}
          />
        </Box>
      )}
    </Box>
  );
}
(InlineFilterControls as InlineLevel).inlineLevel = true;
