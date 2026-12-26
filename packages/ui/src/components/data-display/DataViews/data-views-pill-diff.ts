/**
 * What a filter pill hands the view state, shared by the web pill
 * (`data-views-category-pill.tsx`) and the native one: no component here, so
 * a native file can read it without reaching the web's.
 */
import type { FilterOption } from "./data-views-types";

/**
 * Diff a whole-array selection back into per-value toggles.
 *
 * The filter state's only channel is `onTogglePill(field, value, checked)`, but
 * a tree hands back the entire selection at once. Diffing here keeps that one
 * channel the single way a pill ever changes, rather than giving the
 * hierarchical control a private path into the state.
 */
export function emitPillDiff(
  fieldId: string,
  before: readonly string[],
  after: readonly string[],
  onTogglePill: (fieldId: string, value: string, checked: boolean) => void,
): void {
  const had = new Set(before);
  const wants = new Set(after);
  after.forEach((value) => {
    if (!had.has(value)) onTogglePill(fieldId, value, true);
  });
  before.forEach((value) => {
    if (!wants.has(value)) onTogglePill(fieldId, value, false);
  });
}

/** A filter option as the category tree wants it. */
export const toCategoryOption = (option: FilterOption): { id: string; name: string; parentId: string | null } => ({
  id: option.value,
  name: option.label,
  parentId: option.parentId ?? null,
});
