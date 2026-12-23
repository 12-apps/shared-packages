/**
 * One record's wrapper in a native card, board or list body. Not pinned, it is
 * a plain Box; pinned, the web's two signals (`data-views-pinned-slot.tsx`)
 * are laid OVER the entity's own render, since a card paints its own surface
 * and would hide anything behind it: the faint primary wash (light mode only)
 * and the leading accent bar. The veil takes no touches, so the card stays
 * interactive, and the host's label is read just before the record.
 */
import type React from 'react';

import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Box } from '../../layout/Box/Box.native';
import { PinnedAccent, PinnedLabel, pinnedRowWash } from '../DataGrid/DataGrid.pinned.native';

export { pinnedMarkOf, type PinnedMark } from './data-views-pinned-mark';

/** Props of {@link PinnedSlot}: the web's, and the test id its parts are named from. */
export interface PinnedSlotProps {
  pinned: boolean;
  label?: string;
  children: React.ReactNode;
  testID?: string;
}

export function PinnedSlot({ pinned, label, children, testID }: PinnedSlotProps): React.JSX.Element {
  const theme = useUiTheme();
  if (!pinned) return <Box testID={testID}>{children}</Box>;
  const id = testID ?? 'pinned-slot';
  return (
    <Box testID={testID} position="relative">
      <PinnedLabel label={label} testID={`${id}-pinned-label`} />
      {children}
      <Box
        testID={`${id}-pinned-veil`}
        position="absolute"
        top={0}
        bottom={0}
        left={0}
        right={0}
        radius="md"
        overflow="hidden"
        tint={pinnedRowWash(theme)}
        pointerEvents="none"
      >
        <PinnedAccent theme={theme} testID={`${id}-pinned-accent`} />
      </Box>
    </Box>
  );
}
(PinnedSlot as InlineLevel).inlineLevel = false;
