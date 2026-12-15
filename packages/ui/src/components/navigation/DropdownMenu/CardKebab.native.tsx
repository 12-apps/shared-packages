import type { JSX } from 'react';

import { DropdownMenu } from './DropdownMenu.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { Button } from '../../form/Button/Button.native';

/** The native "⋮" trigger: the same `CardKebab` the web draws, over the native menu. */
export function CardKebab({
  items,
  menuLabel,
  dataTestId,
}: {
  items: DropdownMenuItem[];
  menuLabel: string;
  dataTestId?: string;
}): JSX.Element {
  return (
    <DropdownMenu
      size="sm"
      items={items}
      trigger={
        <Button variant="text" size="sm" aria-label={menuLabel} dataTestId={dataTestId}>
          ⋮
        </Button>
      }
    />
  );
}
