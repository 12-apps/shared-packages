import { Button } from '@12-apps/ui/form/Button';
import { Menubar, type MenubarItem } from '@12-apps/ui/form/Menubar';
import { ContextMenu, type ContextMenuItem } from '@12-apps/ui/navigation/ContextMenu';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/** A button that runs its own press, and holds a menu for a long one. */
export function ContextMenuSection(): React.JSX.Element {
  const [done, setDone] = React.useState('nada');
  const items: ContextMenuItem[] = [
    { id: 'edit', label: 'Editar pedido', onClick: () => setDone('editar') },
    { id: 'line', label: '', type: 'divider' },
    { id: 'delete', label: 'Excluir pedido', dangerous: true, onClick: () => setDone('excluir') },
  ];
  return (
    <Section title="ContextMenu" testID="section-context-menu">
      <ContextMenu items={items} testID="context-menu">
        <Button onClick={() => setDone('abrir')} testID="context-menu-trigger">
          Pedido 1042
        </Button>
      </ContextMenu>
      <Text testID="context-menu-done">{`Feito: ${done}`}</Text>
    </Section>
  );
}

/** More items than a phone's width holds, the first with a menu. */
export function MenubarSection(): React.JSX.Element {
  const [done, setDone] = React.useState('nada');
  const items: MenubarItem[] = [
    { id: 'file', label: 'Arquivo', children: [{ id: 'new', label: 'Novo pedido', shortcut: 'Ctrl+N' }] },
    ...['Pedidos', 'Cardápio', 'Mesas', 'Entregas', 'Relatórios', 'Ajuda'].map((label) => ({ id: label, label })),
  ];
  return (
    <Section title="Menubar" testID="section-menubar">
      <Menubar ariaLabel="Menu da loja" items={items} onClick={({ label }) => setDone(label)} testID="menubar" />
      <Text testID="menubar-done">{`Feito: ${done}`}</Text>
    </Section>
  );
}
