/** The bell, as a glyph of this package's own (no icon library). */
import type { JSX } from 'react';

import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';
import { Box } from '@12-apps/ui/layout/Box';

const BELL = {
  name: 'notifications-bell',
  paths: ['M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6', 'M10 20a2 2 0 0 0 4 0'],
  strokeWidth: 1.8,
} as const;

export function BellIcon({
  size = 28,
  dim = false,
}: {
  size?: number;
  dim?: boolean;
}): JSX.Element {
  const icon = <GlyphIcon glyph={BELL} size={`px(${size})`} color="inherit" />;
  return dim ? (
    <Box direction="row" opacity={0.4}>
      {icon}
    </Box>
  ) : (
    icon
  );
}
