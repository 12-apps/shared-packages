import Box from '@mui/material/Box/index.js';
import React from 'react';

import { sxRem } from '../../../tokens/relative';

import { testIdFor } from './Alert.helpers';
import { ICON_SLOT } from './Alert.metrics';
import type { AlertIconPlacement } from './Alert.placement';

/**
 * The size of the alert's OWN glyph in the gutter: MUI draws one of no stated
 * size at 24px. An icon the caller passes is left as the caller drew it, and so
 * the selector is a weak one: a host's own rule for the slot's svg wins over it.
 */
const OWN_GLYPH = { '& > svg': { fontSize: sxRem(ICON_SLOT.size) } } as const;

/**
 * Where the icon goes: MUI's own slot (`slot`), or the title's row
 * (`titleIcon`) — never both. On the title's row only when there IS a title
 * and an icon to put on it (`Alert.placement.ts`).
 */
export function placeIcon({
  icon,
  own,
  dataTestId,
  hasTitle,
  placement,
}: {
  icon: React.ReactNode;
  own: boolean;
  dataTestId: string | undefined;
  hasTitle: boolean;
  placement: AlertIconPlacement;
}): { slot: React.ReactNode; titleIcon?: React.ReactNode } {
  if (icon === null) return { slot: false };
  const onTitle = placement === 'title' && hasTitle;
  const glyph = (
    <Box component="span" data-testid={testIdFor(dataTestId, 'icon')} sx={own && !onTitle ? OWN_GLYPH : undefined}>
      {icon}
    </Box>
  );
  return onTitle ? { slot: false, titleIcon: glyph } : { slot: glyph };
}
