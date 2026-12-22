import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const MAILS = ['Welcome', 'Receipt', 'Password reset'];

/**
 * FUT-8178: a list beside its open item, through the PUBLISHED native build:
 * `Box`'s `position="sticky"` and `maxHeight`, `RowButton`'s `current` and
 * `Text`'s `preserveLines`. `list-pane.spec.ts` measures them.
 */
export function ListPaneSection(): React.JSX.Element {
  const [open, setOpen] = React.useState('Welcome');
  return (
    <Section title="List pane" testID="section-list-pane">
      <Box testID="pane-host">
        <Box position="sticky" top={40} testID="pane-sticky">
          {MAILS.map((name) => (
            <RowButton key={name} aria-label={`Open ${name}`} current={open === name} onClick={() => setOpen(name)} p={1} bg={open === name ? 'selected' : undefined}>
              <Text>{name}</Text>
            </RowButton>
          ))}
        </Box>
      </Box>
      <Box scroll maxHeight={{ viewportMinus: 500 }} testID="pane-capped">
        <Box height={2000}><Text>Longer than any window</Text></Box>
      </Box>
      <Text family="mono" preserveLines testID="pane-payload">{'{\n  "id": 1\n}'}</Text>
    </Section>
  );
}
