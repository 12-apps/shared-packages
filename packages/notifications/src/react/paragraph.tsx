/** A paragraph of the preferences page: `Text` in a `<p>`. Not `@12-apps/ui`'s `Paragraph`, whose sizes and margins are a long text's. */
import type { JSX, ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

/** `label` is a card's name, `note` the line that explains it, `lead` the page's own. */
const LOOKS = {
  label: { variant: 'body', size: 'sm', weight: 'semibold' },
  note: { variant: 'caption', size: 'xs', color: 'secondary' },
  lead: { variant: 'caption', size: 'sm', color: 'secondary' },
} as const;

export function Paragraph({
  look,
  children,
  testId,
}: {
  look: keyof typeof LOOKS;
  children: ReactNode;
  testId?: string;
}): JSX.Element {
  return (
    <Box component="p" m={0} direction="column">
      <Text {...LOOKS[look]} wrapAnywhere {...(testId ? { 'data-testid': testId } : {})}>
        {children}
      </Text>
    </Box>
  );
}
