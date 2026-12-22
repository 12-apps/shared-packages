'use client';

import type { JSX } from 'react';

import { Button } from '../../form/Button';
import { sxRem } from '../../../tokens/relative';
import { DropdownMenu } from './DropdownMenu';
import type { DropdownMenuItem } from './DropdownMenu.types';

/**
 * The "⋮" trigger every row and card menu opens from.
 *
 * One component rather than a `DropdownMenu` per entity, so the kebab looks and
 * behaves identically in the card, in the list row and in the table row. The
 * entity's menu owns its own popups; this is the trigger and the item list.
 */
export function CardKebab({
  items,
  menuLabel,
  dataTestId,
  tapSize,
}: {
  items: DropdownMenuItem[];
  /**
   * The trigger's accessible name — required, and with no default.
   *
   * It is the only text this component renders, and a screen reader announces
   * it verbatim. A default here would be a word in the origin's language that
   * reads as finished to the next adopter right up until somebody using a
   * screen reader meets it.
   */
  menuLabel: string;
  dataTestId?: string;
  /**
   * The trigger as a square of this many design px (`40`: a fingertip's
   * target), with no padding and no minimum width, so a row's "⋮" takes the
   * same room on every row whatever the size's own padding. Unset, the `sm`
   * text button's own size.
   */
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
          {...(tapSize === undefined ? {} : { sx: { minWidth: 0, width: sxRem(tapSize), height: sxRem(tapSize), p: 0 } })}
        >
          ⋮
        </Button>
      }
    />
  );
}
