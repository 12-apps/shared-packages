// Types for CodeEditor component
import type { CodeEditorSharedProps } from './CodeEditor.base';

export type { CodeEditorSharedProps, EditorLanguage, EditorTheme } from './CodeEditor.base';

export interface CodeEditorProps extends CodeEditorSharedProps {
  /** Editor height (default: the design's 400px through the type scale — `25rem` at MUI's defaults) */
  height?: string;
  /** Show minimap navigation (default: false) */
  minimap?: boolean;
  /** Auto-format code on load (default: false) */
  autoFormat?: boolean;
  /** Callback for Ctrl+S save action */
  onSave?: (value: string) => void;
}
