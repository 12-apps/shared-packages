/**
 * THE BROWSER'S OWN SELECT, FOR BOTH RENDERERS.
 *
 * The web draws a real `<select>`, so a phone opens the picker of its system.
 * React Native has no such element: there it is the library's native `Select`.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

export interface NativeSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** Below `md` the field is no lower than a finger needs (40px). */
export type NativeSelectSize = 'sm' | 'md';

export interface NativeSelectBaseProps {
  /** The field's accessible name: it draws no label of its own. */
  'aria-label': string;
  options: readonly NativeSelectOption[];
  /** The chosen option's value. An "all of them" choice is an option whose value is `''`. */
  value: string;
  onChange: (value: string) => void;
  /** Default `md`. */
  size?: NativeSelectSize;
  /** Default true: as wide as its parent. False is as wide as its longest option, never wider than its parent. */
  fullWidth?: boolean;
  disabled?: boolean;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
