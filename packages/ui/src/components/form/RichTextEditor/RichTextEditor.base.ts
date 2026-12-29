import type { RichTextEditorLabels } from '../../../copy/labels';
import { EN_US_RICH_TEXT_EDITOR_LABELS } from '../../../copy/en-US.rich-text-editor';

/**
 * What both `RichTextEditor` renderers share. No MUI and no react-native here:
 * this file ships in both declaration outputs.
 */

/** The ten formats the toolbar can show, each switched on or off. */
export interface ToolbarFormatsConfig {
  /** Show bold button */
  bold?: boolean;
  /** Show italic button */
  italic?: boolean;
  /** Show underline button */
  underline?: boolean;
  /** Show strikethrough button */
  strikethrough?: boolean;
  /** Show ordered list button */
  orderedList?: boolean;
  /** Show unordered list button */
  unorderedList?: boolean;
  /** Show link button */
  link?: boolean;
  /** Show image button */
  image?: boolean;
  /** Show code block button */
  codeBlock?: boolean;
  /** Show quote button */
  quote?: boolean;
}

/** The buttons a toolbar shows when the caller names none. */
export const DEFAULT_TOOLBAR_FORMATS: Required<ToolbarFormatsConfig> = {
  bold: true,
  italic: true,
  underline: true,
  strikethrough: false,
  orderedList: true,
  unorderedList: true,
  link: true,
  image: false,
  codeBlock: false,
  quote: false,
};

/** The props both renderers declare the same way. */
export interface RichTextEditorBaseProps {
  /** The current value of the rich text editor content */
  value?: string;
  /** Callback when the content changes */
  onChange?: (value: string) => void;
  /** Placeholder text when empty. Defaults to `labels.placeholder`. */
  placeholder?: string;
  /**
   * The toolbar's tooltips, prompts, default placeholder and accessible name;
   * the English pack answers for any key left out.
   */
  labels?: Partial<RichTextEditorLabels>;
  /** Whether the editor is disabled */
  disabled?: boolean;
  /** Whether the editor is read-only */
  readOnly?: boolean;
  /** Maximum number of characters allowed */
  maxLength?: number;
  /** Callback when editor receives focus */
  onFocus?: () => void;
  /** Callback when editor loses focus */
  onBlur?: () => void;
  /** Test ID for testing purposes */
  'data-testid'?: string;
  /** ARIA label for accessibility */
  'aria-label'?: string;
  /** ARIA described by for accessibility */
  'aria-describedby'?: string;
}

// `limitReached` is optional in a host's pack: the en-US words answer for it.
export const limitWordsOf = (labels: RichTextEditorLabels): string =>
  labels.limitReached ?? EN_US_RICH_TEXT_EDITOR_LABELS.limitReached ?? '';

/** The counter turns red in the last fifth of the allowance. */
export const COUNTER_WARNING_RATIO = 0.8;
