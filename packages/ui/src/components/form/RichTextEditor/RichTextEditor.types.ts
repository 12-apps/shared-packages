import type { RichTextEditorBaseProps, ToolbarFormatsConfig } from './RichTextEditor.base';
import type { ReactNode } from 'react';

export interface RichTextEditorProps extends RichTextEditorBaseProps {
  /** Configuration for toolbar buttons and features */
  toolbar?: ToolbarConfig;
  /** Height of the editor */
  height?: number | string;
  /** Additional CSS classes */
  className?: string;
}

export interface ToolbarConfig extends ToolbarFormatsConfig {
  /** Custom toolbar items */
  customItems?: ToolbarItem[];
}

export interface ToolbarItem {
  /** Unique identifier */
  id: string;
  /** Display label */
  label: string;
  /** Icon to display */
  icon: ReactNode;
  /** Action when clicked */
  action: (editor: HTMLDivElement | null) => void;
  /** Whether item is active */
  isActive?: (editor: HTMLDivElement | null) => boolean;
  /** Whether item is disabled */
  disabled?: boolean;
}