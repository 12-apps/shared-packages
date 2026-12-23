import type { JSX } from 'react';

import { DropdownMenu } from './DropdownMenu.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { Button } from '../../form/Button/Button.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** The native "⋮" trigger: the same `CardKebab` the web draws, over the native menu. */
export function CardKebab({
  items,
  menuLabel,
  dataTestId,
  tapSize,
}: {
  items: DropdownMenuItem[];
  menuLabel: string;
  dataTestId?: string;
  /** The trigger as a square of this many px, with no padding: the web's `tapSize`. */
  tapSize?: number;
}): JSX.Element {
  return (
    <DropdownMenu
      size="sm"
      items={items}
      trigger={
        <Button
          variant="text"
          size="sm"
          aria-label={menuLabel}
          dataTestId={dataTestId}
          {...(tapSize === undefined
            ? {}
            : { style: { width: tapSize, height: tapSize, minWidth: 0, minHeight: 0, paddingHorizontal: 0, paddingVertical: 0 } })}
        >
          ⋮
        </Button>
      }
    />
  );
}

(CardKebab as InlineLevel).inlineLevel = true;
