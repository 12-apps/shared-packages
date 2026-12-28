import type { MenuProps } from '@mui/material/Menu/index.js';

import type { ContextMenuBaseProps } from './ContextMenu.base';

export type { ContextMenuItem } from './ContextMenu.base';

export interface ContextMenuProps
  extends Omit<MenuProps, 'open' | 'anchorEl' | 'variant' | 'children' | 'onClose'>,
    ContextMenuBaseProps {
  /**
   * Callback when menu opens
   */
  onOpen?: (event: React.MouseEvent) => void;
  
  /**
   * Custom className for the trigger element
   */
  triggerClassName?: string;
  
  /**
   * Custom styles for the trigger element
   */
  triggerStyle?: React.CSSProperties;
}
