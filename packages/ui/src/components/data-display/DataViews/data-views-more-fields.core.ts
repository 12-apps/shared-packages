/**
 * What "Mais" decides about one field, apart from how it is drawn: shared by
 * the web panel (`data-views-more-fields.tsx`) and the native one. No DOM, no
 * MUI.
 */
import type { OverflowField } from "./data-views-overflow.base";
import { isQuickActive } from "./data-views-overflow-fields";
import { isRangeSet } from "./data-views-range-values";
import type { QuickFilterConfig, RangeValue } from "./data-views-types";

/** What each field's control needs, minus the panel's own chrome. */
export interface MoreFieldProps {
  pills: Record<string, string[]>;
  ranges: Record<string, RangeValue>;
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void;
  onChangeRange: (fieldId: string, range: RangeValue) => void;
  /** Presses or releases a quick chip shed into the panel. */
  onToggleQuick?: (quick: QuickFilterConfig) => void;
  testIdPrefix: string;
}

/**
 * Above this many options a field is a DROPDOWN rather than a flat row of
 * checkboxes. Two options cost two lines and read faster laid out; a "Cliente"
 * with a dozen turns the panel into a scrolling wall and buries every field
 * under it, which is exactly what the overflow was meant to avoid.
 */
const INLINE_OPTION_LIMIT = 2;

/**
 * Whether an overflowed pill keeps the SAME control it has on the bar.
 *
 * The panel used to build its own flat dropdown for every field past two
 * options, so a field's config only held while it fitted: `control:
 * "category"` lost its tree (subcategories flattened into one list, no
 * "Marcar tudo", no count footer) and `searchEnabled` lost its search, on
 * exactly the phone widths where most filters live in here. Anything the bar
 * would render as a dropdown now renders as the bar's own {@link PillControl};
 * only a plain two-option field — one that did not ask for a dropdown, a tree
 * or a search — stays a flat checkbox row, which is a panel layout rather than
 * a different control (the filter panel draws the same line).
 */
export function sharesBarControl<T extends Record<string, unknown>>(field: OverflowField<T>): boolean {
  const pill = field.pill;
  if (!pill) return false;
  return (
    pill.control === "category" ||
    pill.control === "multiselect" ||
    pill.searchEnabled === true ||
    pill.options.length > INLINE_OPTION_LIMIT
  );
}

/**
 * Whether a field has anything applied, and how to unapply it — the two shapes
 * (a pill's selected values, a range's bounds) answered in one place so the
 * group that renders them stays a renderer.
 */
export function fieldClearing<T extends Record<string, unknown>>({
  field,
  pills,
  ranges,
  onTogglePill,
  onChangeRange,
}: {
  field: OverflowField<T>;
} & Pick<MoreFieldProps, "pills" | "ranges" | "onTogglePill" | "onChangeRange">): {
  applied: boolean;
  clear: () => void;
} {
  if (field.group === "quick" && field.quick) {
    const quick = field.quick;
    // A `default` chip lit by an empty field has nothing to clear.
    const applied = isQuickActive(quick, pills) && (pills[quick.fieldId]?.length ?? 0) > 0;
    return { applied, clear: () => onTogglePill(quick.fieldId, quick.value, false) };
  }
  if (field.group === "range") {
    return {
      applied: isRangeSet(ranges[field.id] ?? {}),
      clear: () => onChangeRange(field.id, {}),
    };
  }
  const values = pills[field.id] ?? [];
  return {
    applied: values.length > 0,
    clear: () => values.forEach((value) => onTogglePill(field.id, value, false)),
  };
}
