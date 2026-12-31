import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { TextWeight } from '../../typography/Text/Text.base';

/**
 * What a `Textarea` is on both renderers: the props the web and the native
 * build draw and name the same way. What only one of them has — the rich
 * editor, the glass, the MUI props — stays in that renderer's own types.
 */
export interface TextareaSharedProps {
  /**
   * The color theme of the textarea
   */
  color?: ColorValue;

  /**
   * The size of the textarea
   */
  size?: SizeValue;

  /**
   * Whether the textarea has an error
   */
  error?: boolean;

  /**
   * Help text to display below the textarea
   */
  helperText?: string;

  /**
   * Label for the textarea
   */
  label?: string;

  /**
   * The weight of the label, by the names `Text`'s `weight` takes. Medium (500)
   * when unset.
   */
  labelWeight?: TextWeight;

  /**
   * How many lines of its own text the box opens at, in every variant.
   * Defaults to 4; pass it to override.
   */
  minRows?: number;

  /**
   * The most lines the `autosize` variant grows to before it scrolls.
   * The other variants ignore it.
   */
  maxRows?: number;

  /**
   * Custom test ID for testing
   */
  dataTestId?: string;

  /**
   * Data attribute for testing (HTML standard format)
   */
  'data-testid'?: string;
}
