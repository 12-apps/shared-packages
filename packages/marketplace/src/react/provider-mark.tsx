import type { JSX } from 'react';

import { Box } from '@12-apps/ui/layout/Box';

import { Line } from './platform';

/**
 * A marketplace's square: its name on a quiet tile. Words, not the brand's
 * logo, so no marketplace's colour lands on the store's screen and none needs
 * licensing.
 */
export function ProviderMark({ name }: { name: string }): JSX.Element {
  return (
    <Box aria-hidden width={48} height={48} shrink={0} radius="lg" bg="hover" align="center" justify="center">
      <Line variant="caption" weight="semibold" as="span">
        {name}
      </Line>
    </Box>
  );
}
