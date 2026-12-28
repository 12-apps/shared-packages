import type { CodeEditorCopy } from '../../../copy/form';

export type EditorLanguage = 'json' | 'javascript' | 'typescript' | 'css' | 'html' | 'yaml' | 'markdown' | 'sql' | 'python';

export type EditorTheme = 'light' | 'dark' | 'auto';

/**
 * What a `CodeEditor` is on both renderers: the props the web's Monaco editor
 * and the native text editor draw and name the same way. What only the web has
 * (the minimap, auto-format, Ctrl+S, a CSS height) stays in its own types.
 */
export interface CodeEditorSharedProps {
  /**
   * The editor's chrome — the loading line, the read-only badge and the four
   * toolbar tooltips, which are also those buttons' accessible names.
   * REQUIRED: this package ships no default copy.
   */
  copy: CodeEditorCopy;
  /** Programming language for syntax highlighting */
  language: EditorLanguage;
  /** Editor color theme (default: 'auto') */
  theme?: EditorTheme;
  /** Current code content */
  value: string;
  /** Callback when content changes */
  onChange?: (value: string) => void;
  /** Read-only mode (default: false) */
  readOnly?: boolean;
  /** Show line numbers (default: true) */
  lineNumbers?: boolean;
  /** Font size for the editor (default: 14) */
  fontSize?: number;
  /** Enable word wrapping (default: false) */
  wordWrap?: boolean;
  /** Display toolbar with actions (default: true) */
  showToolbar?: boolean;
  /** Placeholder text when empty */
  placeholder?: string;
  /** Test ID for testing purposes (default: 'code-editor') */
  dataTestId?: string;
}

// Every element repeated the same conditional test id; this is that ternary once.
export const makeTestId =
  (dataTestId?: string) =>
  (suffix: string): string =>
    dataTestId ? `${dataTestId}-${suffix}` : `code-editor-${suffix}`;

/** The editor's scheme: `auto` follows the theme's mode, as the web's does. */
export const resolveEditorScheme = (theme: EditorTheme, mode: 'light' | 'dark'): 'light' | 'dark' =>
  theme === 'auto' ? mode : theme;
