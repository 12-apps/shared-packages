import type { CategorySelectCopy } from "../../../copy";
import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * One category as the caller already stores it: a FLAT row carrying its parent.
 *
 * Flat-with-`parentId` rather than a nested `children` array because that is the
 * shape the API and the consuming admin lists already hold; nesting it at every
 * call site would be work the component can do once, memoised, itself.
 */
export interface CategorySelectOption {
  /** Stable identifier — what {@link CategorySelectProps.value} refers to. */
  id: string;
  /** The category's own name. Never pre-indented: the ROW draws the nesting. */
  name: string;
  /** Parent category id, or `null`/absent for a top-level category. */
  parentId?: string | null;
  /**
   * Item count for this category, shown as a muted trailing number when
   * {@link CategorySelectBaseProps.showCounts} is on.
   */
  count?: number;
}

/**
 * One node of the category tree: an option together with whatever sits under it.
 *
 * Recursive rather than "a category and its flat subcategories" because the tree
 * a caller hands over is not always two deep — a picker can file ITEMS under a
 * subcategory, and the level below still has to nest, fold and search like the
 * one above it. A node with an empty `subcategories` is the leaf.
 */
export interface CategoryGroup {
  category: CategorySelectOption;
  /** The nodes directly below it, each a group in its own right. */
  subcategories: CategoryGroup[];
}

/** One entry in the "selected" summary: a whole category, or a single leaf. */
export interface CategorySelectionChip {
  /** The id to remove when the chip's × is pressed. */
  id: string;
  /** Display label — the category name, or the subcategory name. */
  label: string;
  /** Set when the chip stands for EVERY subcategory of a category. */
  whole: boolean;
}

/** Props shared by both selection modes. */
export interface CategorySelectBaseProps {
  /** The categories to choose from, flat, in display order. */
  options: CategorySelectOption[];
  /** Field label rendered above the trigger. */
  label?: string;
  /** Text on the trigger while nothing is selected. */
  placeholder?: string;
  /** Validation message; also flags the trigger as errored. */
  error?: string;
  /** Disables the trigger. */
  disabled?: boolean;
  /** Draws skeleton rows in place of the list (catalogue still loading). */
  loading?: boolean;
  /** Stretch to the container width (default: `false` — the trigger hugs). */
  fullWidth?: boolean;
  /** Control height, matching {@link Input}'s scale (default: `md`). */
  size?: SizeValue;
  /** Show each category's `count` as a trailing muted number (default: `false`). */
  showCounts?: boolean;
  /**
   * Lets a top-level category be chosen in its own right. Off by default: the
   * prototype's leaf-only default makes the category a HEADING and the
   * subcategory the thing you pick, which is what removes the "did I select the
   * parent or the group?" ambiguity.
   */
  allowParentSelection?: boolean;
  /**
   * Whether the trigger offers its "×" to clear the selection (default: `true`).
   * `false` for a field that must always hold a value, where clearing would be
   * a control that does nothing.
   */
  clearable?: boolean;
  /**
   * Category creation, offered two ways when provided: as the empty-catalogue
   * call to action, and as a `Criar "<termo>"` row when a search matches
   * nothing — called with the typed text in that case.
   *
   * The second is what lets this replace a creatable combobox without losing
   * create-as-you-type: an admin who searches for a category that does not
   * exist yet is exactly the admin who wants to add it.
   */
  onCreateCategory?: (name?: string) => void;
  /** Base test id; the trigger is `<dataTestId>-trigger`, the panel `-panel`. */
  dataTestId?: string;
}

/**
 * Multi-select mode: the filter. Edits accumulate in a DRAFT and only reach
 * `onChange` when Apply is pressed, so the filtered list behind the panel does
 * not reload on every tick.
 */
export interface CategoryMultiSelectProps extends CategorySelectBaseProps {
  /** The words this control renders. REQUIRED — no default copy. */
  copy: CategorySelectCopy;
  mode?: 'multi';
  /** The APPLIED selection — subcategory ids. */
  value: string[];
  /** Fired with the new applied selection when Apply is pressed. */
  onChange: (next: string[]) => void;
}

/** Single-select mode: the "move to…" picker. Choosing a row commits at once. */
export interface CategorySingleSelectProps extends CategorySelectBaseProps {
  /** The words this control renders. REQUIRED — no default copy. */
  copy: CategorySelectCopy;
  mode: 'single';
  /** The chosen category or subcategory id, or `null`. */
  value: string | null;
  /** Fired with the chosen id, or `null` when cleared. */
  onChange: (next: string | null) => void;
}

export type CategorySelectProps = CategoryMultiSelectProps | CategorySingleSelectProps;
