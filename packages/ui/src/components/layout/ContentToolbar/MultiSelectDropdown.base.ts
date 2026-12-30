/**
 * THE CONTRACT AND THE RULES BOTH RENDERERS OF `MultiSelectDropdown` HONOUR.
 *
 * No MUI and no react-native here: both builds read this file, and it is in both
 * declaration outputs.
 */

/** A selectable option with an optional item count. */
export interface MultiSelectOption<TValue extends string = string> {
  value: TValue;
  label: string;
  count?: number;
}

/** A toggle in the optional "Options" section below the main list. */
export interface MultiSelectExtraOption {
  id: string;
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

/** Props for {@link MultiSelectDropdown}. */
export interface MultiSelectDropdownProps<TValue extends string = string> {
  /** The extra-options section heading, and the clear-selection action. */
  extraOptionsHeading: string;
  clearText: string;
  /** Label before the trigger (e.g. "Content Type"). */
  label: string;
  options: MultiSelectOption<TValue>[];
  /** Selected values. Empty or full set both display `allLabel`. */
  selected: ReadonlySet<TValue>;
  onToggle: (value: TValue, checked: boolean) => void;
  onClear: () => void;
  /** Text when nothing or everything is selected. @default "All" */
  allLabel?: string;
  /**
   * The clear affordance's accessible name. The pill's own label is already on
   * screen, so this is all a screen reader gets for the little cross.
   * REQUIRED: this package ships no default copy.
   */
  clearLabel: string;
  /** Extra toggles under a labelled "Options" section. */
  extraOptions?: MultiSelectExtraOption[];
  /**
   * Show a search box that filters options by label (case-insensitive). Useful
   * for long lists (e.g. many categories). @default `options.length > 8`
   */
  searchable?: boolean;
  /** Placeholder for the search box (when `searchable`). @default "Search…" */
  searchPlaceholder?: string;
  /** Shown when the search matches no options. @default "No results" */
  noResultsLabel?: string;
  /**
   * Trigger layout. `inline` (default) renders a compact `Label:` text button for
   * a horizontal toolbar. `stacked` renders the label on its own line above a
   * full-width, outlined select-style control (a filter panel). `pill` renders a
   * rounded outlined chip (`Label ▾`, with a count when a selection is active) —
   * for a horizontal filter row.
   * @default "inline"
   */
  layout?: 'inline' | 'stacked' | 'pill';
  /**
   * Name the selected options on the trigger instead of counting them:
   * `Label: A, B` on a `pill` (`Label: A, B (+N)` past two), every name on the
   * `stacked` field. For a selection another control on the page also shows, where
   * a bare number would leave the reader to work out which ones are on.
   * @default false
   */
  namesSelection?: boolean;
  /**
   * A `pill` that keeps, while its menu is open, the text, the count and the
   * clear cross it opened with, and draws the new ones on close; its accessible
   * name follows each pick. For a row that is not measured while a menu is open.
   * @default `namesSelection`
   */
  holdsStill?: boolean;
  'data-testid'?: string;
  /**
   * Notified when the menu opens and closes.
   *
   * For a toolbar whose LAYOUT is measured: applying a filter changes this
   * control's label and therefore its width, and re-measuring mid-interaction
   * moves the row under the operator's cursor. A caller that measures uses this
   * to hold still while the menu is open.
   */
  onOpenChange?: (open: boolean) => void;
}

/**
 * Trigger label from the current selection: `allLabel` when none/all are
 * selected, the single label when one, else "first (+N)". Uses Set iteration
 * order so the label reflects the first-clicked option.
 */
export function buildTriggerLabel<TValue extends string>(
  selected: ReadonlySet<TValue>,
  options: MultiSelectOption<TValue>[],
  allLabel: string,
): string {
  const size = selected.size;
  if (size === 0 || size === options.length) return allLabel;
  const labelMap = new Map(options.map((option) => [option.value, option.label]));
  const firstValue = selected.values().next().value as TValue;
  const firstLabel = labelMap.get(firstValue) ?? allLabel;
  if (size === 1) return firstLabel;
  return `${firstLabel} (+${size - 1})`;
}

/** How many names a pill draws before it counts the rest: it shares its row with the others. */
const PILL_NAMES = 2;

/** The selected options' labels, comma-separated; past `limit`, the rest as `(+N)`. */
function selectionNames(
  selected: Iterable<string>,
  options: MultiSelectOption[],
  limit = Number.POSITIVE_INFINITY,
): string {
  const labels = new Map(options.map((option) => [option.value, option.label]));
  const names = [...selected].map((value) => labels.get(value) ?? value);
  const rest = names.length - limit;
  const shown = names.slice(0, limit).join(', ');
  return rest > 0 ? `${shown} (+${rest})` : shown;
}

/** A pill's drawn text, and its full accessible name when the text is cut. */
export interface PillNames {
  text: string;
  fullName: string | undefined;
}

/**
 * What a `pill` that names its selection draws, and the name a screen reader
 * gets when the drawn text leaves some out.
 */
export function pillNames(label: string, selected: Iterable<string>, options: MultiSelectOption[]): PillNames {
  const picked = [...selected];
  return {
    text: `${label}: ${selectionNames(picked, options, PILL_NAMES)}`,
    fullName: picked.length > PILL_NAMES ? `${label}: ${selectionNames(picked, options)}` : undefined,
  };
}

/** What the closed control says: `names` only for one that names a selection it has. */
export function triggerText<TValue extends string>({
  label,
  options,
  selected,
  allLabel,
  namesSelection,
}: Pick<MultiSelectDropdownProps<TValue>, 'label' | 'options' | 'selected' | 'namesSelection'> & { allLabel: string }): {
  triggerLabel: string;
  names: PillNames | undefined;
} {
  if (!namesSelection || selected.size === 0) {
    return { triggerLabel: buildTriggerLabel(selected, options, allLabel), names: undefined };
  }
  return { triggerLabel: selectionNames(selected, options), names: pillNames(label, selected, options) };
}

/** What a pill draws of its selection: how many, and their names when it names them. */
export interface PillFace {
  selectedCount: number;
  names: PillNames | undefined;
}

/** What a pill reads: its names, or its label and how many are on. */
const faceText = (label: string, { selectedCount, names }: PillFace): string =>
  names?.text ?? (selectedCount > 0 ? `${label} (${selectedCount})` : label);

/**
 * The face of a pill that holds still while its menu is open: the one it
 * `opened` with. Its names, or its count and its cross, grow with a pick, and the
 * row around it is not measured again until the menu closes, so a pill that
 * followed would push its neighbours out of the row (FUT-8412). The accessible name takes no room, so it
 * says the picks at once.
 */
export function heldPillFace(label: string, opened: PillFace | null, now: PillFace): PillFace {
  if (opened === null) return now;
  const text = faceText(label, opened);
  const spoken = now.names?.fullName ?? faceText(label, now);
  return { selectedCount: opened.selectedCount, names: { text, fullName: spoken === text ? undefined : spoken } };
}

/** The options a search query leaves: its label contains it, in any case. */
export function filterOptions<TValue extends string>(
  options: MultiSelectOption<TValue>[],
  query: string,
): MultiSelectOption<TValue>[] {
  const trimmed = query.trim().toLowerCase();
  return trimmed ? options.filter((option) => option.label.toLowerCase().includes(trimmed)) : options;
}

/** Whether there is nothing for "Clear" to clear: no option and no extra toggle. */
export function isClearDisabled(
  selected: ReadonlySet<string>,
  extraOptions: MultiSelectExtraOption[] | undefined,
): boolean {
  return selected.size === 0 && !(extraOptions?.some((option) => option.checked) ?? false);
}
