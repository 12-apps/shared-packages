import { Box } from '@12-apps/ui/layout/Box';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from '@12-apps/ui/layout/Sidebar';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const ROWS = Array.from({ length: 30 }, (_, index) => `Categoria ${index + 1}`);

/** A parent of fixed height, and more rows than fit in it: once in the flow, once floating. */
export function SidebarSection(): React.JSX.Element {
  return (
    <Section title="Sidebar" testID="section-sidebar">
      {(['fixed', 'floating'] as const).map((variant) => (
        <Box key={variant} position="relative" height={320} testID={`sidebar-${variant}-host`}>
          <Sidebar variant={variant} dataTestId={`sidebar-${variant}`}>
            <SidebarHeader dataTestId={`sidebar-${variant}-header`}>
              <Text>Cardápio</Text>
            </SidebarHeader>
            <SidebarContent dataTestId={`sidebar-${variant}-content`}>
              {ROWS.map((row) => (
                <Text key={row}>{row}</Text>
              ))}
            </SidebarContent>
            <SidebarFooter dataTestId={`sidebar-${variant}-footer`}>
              <Text>Sair da conta</Text>
            </SidebarFooter>
          </Sidebar>
        </Box>
      ))}
    </Section>
  );
}
