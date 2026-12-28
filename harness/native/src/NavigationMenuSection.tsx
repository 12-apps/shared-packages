import { Box } from '@12-apps/ui/layout/Box';
import { NavigationMenu, type NavigationMenuItem } from '@12-apps/ui/navigation/NavigationMenu';
import * as React from 'react';

import { Section } from './Section';

const ROWS: NavigationMenuItem[] = Array.from({ length: 20 }, (_, index) => ({
  id: `row-${index + 1}`,
  label: `Categoria ${index + 1}`,
}));
const REPORTS: NavigationMenuItem = {
  id: 'reports',
  label: 'Relatórios',
  children: [{ id: 'sales', label: 'Vendas' }],
};
const SECTIONS: NavigationMenuItem[] = ['Loja', 'Salão', 'Contas'].map((label, index) => ({
  id: `section-${index}`,
  label,
  children: [{ id: `inside-${index}`, label: `Abrir ${label}` }],
}));

/** A column shorter than its rows, a bar with a submenu, and the sections of `mega`. */
export function NavigationMenuSection(): React.JSX.Element {
  return (
    <Section title="NavigationMenu" testID="section-navigation-menu">
      <Box height={320} testID="navigation-menu-host">
        <NavigationMenu items={ROWS} dataTestId="navigation-menu-column" />
      </Box>
      <NavigationMenu variant="horizontal" items={[REPORTS]} dataTestId="navigation-menu-bar" />
      <NavigationMenu variant="mega" items={SECTIONS} dataTestId="navigation-menu-mega" />
    </Section>
  );
}
