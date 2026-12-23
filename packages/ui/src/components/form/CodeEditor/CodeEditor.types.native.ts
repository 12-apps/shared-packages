import type { CodeEditorSharedProps } from './CodeEditor.base';

export type { CodeEditorSharedProps, EditorLanguage, EditorTheme } from './CodeEditor.base';

/**
 * The native `CodeEditor`: the shared contract, a height in dp (or the web's
 * `"320px"`), and the test ids a shared screen passes.
 *
 * The web's `minimap`, `autoFormat` and `onSave` are Monaco's and have no
 * native build (see NATIVE-NOTES.md).
 */
export type CodeEditorProps = CodeEditorSharedProps & {
  /** Editor height, in dp or `"<n>px"` (default: 400). */
  height?: number | string;
  testID?: string;
  'data-testid'?: string;
};
