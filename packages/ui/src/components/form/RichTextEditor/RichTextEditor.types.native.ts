import type { RichTextEditorBaseProps, ToolbarFormatsConfig } from './RichTextEditor.base';

export type { RichTextEditorBaseProps, ToolbarFormatsConfig } from './RichTextEditor.base';

/**
 * The native `RichTextEditor`: the shared contract in a web view. Left out, as
 * NATIVE-NOTES.md says: `className`, a toolbar's `customItems` (their action
 * takes the web's editing `HTMLDivElement`) and a CSS length as `height`.
 */
export interface RichTextEditorProps extends RichTextEditorBaseProps {
  /** Which format buttons the toolbar shows. */
  toolbar?: ToolbarFormatsConfig;
  /** The text area's least height, in dp; it grows with the text. */
  height?: number;
  testID?: string;
}
