import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * No MUI and no react-native here: this file is in BOTH declaration outputs,
 * and a native consumer has no `@mui/material` to resolve a type import
 * against. See `Button.base.ts`.
 */
export type SelectVariant = 'default' | 'glass' | 'gradient';

/** What a value can be. The DOM stringifies either, so the two are compared as strings. */
export type SelectValue = string | number;

export interface SelectOption {
  value: SelectValue;
  label: string;
  disabled?: boolean;
}

/**
 * The contract both renderers honour.
 *
 * `value`, `defaultValue` and `onChange` are NOT here: MUI types the value as
 * `unknown` and the change as its own `SelectChangeEvent`, while the native
 * side takes a `SelectValue` and synthesises the `{ target: { value } }` shape
 * the web handlers already read.
 */
export interface SelectBaseProps {
  /**
   * Visual variant of the select component
   * @default 'default'
   */
  variant?: SelectVariant;
  /**
   * Array of options to display in the select
   */
  options: SelectOption[];
  /**
   * Label for the select field
   */
  label?: string;
  /**
   * Helper text to display below the select
   */
  helperText?: string;
  /**
   * Whether the select should take full width
   * @default true
   */
  fullWidth?: boolean;
  /**
   * Size of the select component
   * @default 'medium'
   */
  size?: SizeValue;
  /**
   * Placeholder text when no option is selected
   */
  placeholder?: string;
  /**
   * Paints the field, the label and the helper text in the danger hue
   */
  error?: boolean;
  /**
   * Whether to show a glow effect
   * @default false
   */
  glow?: boolean;
  /**
   * Whether to show a pulse animation
   * @default false
   */
  pulse?: boolean;
  disabled?: boolean;
  testID?: string;
  dataTestId?: string;
  /**
   * Draw the field as a search box that filters the options as you type,
   * with a list of bounded height.
   *
   * Left unset, it follows the option count: a list longer than
   * five options searches (`SEARCHABLE_MIN_OPTIONS`), a shorter one opens
   * as a plain menu. `multiple` and `renderValue` always keep the menu.
   */
  searchable?: boolean;
  /**
   * What the searchable list says when nothing matches the typed text. The
   * host's sentence: this library ships no copy. Unset, the empty list shows
   * no message.
   */
  noOptionsText?: string;
  /**
   * Wrap an option longer than the field whole, over as many lines as it
   * needs, inside the field's width. Unset, an option stays on one line and the
   * menu grows past the field to hold it. The closed field keeps one line and
   * its ellipsis either way. Not for MUI's `autoWidth`, which drops the
   * field's width from the menu.
   * @default false
   */
  wrapOptions?: boolean;
}

/** What a `MenuSelect` may say of its open list. All optional: unset, the list draws as it always has. */
export interface SelectListProps {
  /** The most the open list may take, in design px. It scrolls past that, and never passes the window. */
  maxHeight?: number;
  /**
   * Which side of the field the list opens on: `'top'` for a field near the
   * bottom edge, as in a sheet.
   * @default 'bottom'
   */
  placement?: 'top' | 'bottom';
  /**
   * A tick at the end of every chosen row, so the choice is not told by the tint
   * alone. It is silent: the row already announces whether it is chosen.
   * @default false
   */
  tickChosen?: boolean;
  /**
   * Rows a finger can press, 44px at least, and an option longer than the list
   * wraps instead of being cut.
   * @default false
   */
  touchRows?: boolean;
}
