import type { MenuProps } from '@mui/material/Menu/index.js';

import type { DropdownMenuBaseProps } from './DropdownMenu.base';

export type { DropdownMenuItem } from './DropdownMenu.base';

export interface DropdownMenuProps
  extends Omit<MenuProps, 'open' | 'variant' | 'onClose'>,
    DropdownMenuBaseProps {}
