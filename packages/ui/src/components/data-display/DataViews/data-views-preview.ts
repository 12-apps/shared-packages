import { storedScopes } from "./data-views-scope-picks.core";
import type {
  DataViewColumn,
  DataViewState,
  FilterFieldConfig,
} from "./data-views-types";

/**
 * Human-readable summary of a view state (FUT-89), used by the save-view modal's
 * preview and the manage dialog. Pure + label-driven so it is unit-testable and
 * shared. Returns empty arrays for sections with nothing set.
 */
interface ViewStateDescription {
  filters: string[];
  /**
   * The columns this view HIDES, not the ones it shows.
   *
   * A view that hides three of eleven columns listed eight names, which is a
   * wall of text stating the default. What the operator needs to check before
   * saving is what this view CHANGES — and for columns, the change is the
   * hiding.
   */
  columns: string[];
  sort: string[];
}

function columnLabel<T extends Record<string, unknown>>(
  columns: DataViewColumn<T>[],
  id: string,
): string {
  const col = columns.find((c) => c.id === id);
  if (col && typeof col.header === "string" && col.header) return col.header;
  return id;
}

/** A field's stored values; a pill bound to the scopes keeps its own there, not in `pills`. */
function selectedOf<T extends Record<string, unknown>>(
  field: FilterFieldConfig<T>,
  state: DataViewState,
): string[] | undefined {
  if (!field.bindsScopes) return state.pills[field.id];
  const stored = storedScopes(state);
  return field.options.map((option) => option.value).filter((value) => stored.includes(value));
}

export function describeViewState<T extends Record<string, unknown>>(
  state: DataViewState,
  fields: FilterFieldConfig<T>[],
  columns: DataViewColumn<T>[],
): ViewStateDescription {
  const filters: string[] = [];
  if (state.search.trim()) filters.push(`Busca: "${state.search.trim()}"`);
  for (const field of fields) {
    const selected = selectedOf(field, state);
    if (!selected || selected.length === 0) continue;
    const labels = selected.map(
      (value) => field.options.find((option) => option.value === value)?.label ?? value,
    );
    filters.push(`${field.label}: ${labels.join(", ")}`);
  }

  const hideable = columns.filter((col) => col.hideable !== false);
  const columnsHidden = hideable
    .filter((col) => !state.visibleColumns.includes(col.id))
    .map((col) => columnLabel(columns, col.id));

  const sort = state.sortBy
    .filter((entry) => entry.dir)
    .map((entry) => `${columnLabel(columns, entry.id)} (${entry.dir === "asc" ? "crescente" : "decrescente"})`);

  return { filters, columns: columnsHidden, sort };
}
