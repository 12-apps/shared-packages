import type { DropdownMenuBaseProps } from './DropdownMenu.base';

export type { DropdownMenuBaseProps, DropdownMenuItem } from './DropdownMenu.base';

export interface DropdownMenuProps extends DropdownMenuBaseProps {
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
