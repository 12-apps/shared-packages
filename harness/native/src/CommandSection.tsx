import { Button } from '@12-apps/ui/form/Button';
import { Command, type CommandItem } from '@12-apps/ui/form/Command';
import { CommandPalette, type PaletteCommand } from '@12-apps/ui/navigation/CommandPalette';
import { PT_BR_COMMAND_PALETTE_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const ROWS: CommandItem[] = [
  { id: 'new-order', label: 'Novo pedido', description: 'Abre uma comanda vazia', shortcut: 'Ctrl+N', category: 'Pedidos' },
  { id: 'search-order', label: 'Buscar pedido', category: 'Pedidos' },
  { id: 'close-day', label: 'Fechar o caixa', category: 'Caixa' },
];

/** The two command searches, closed until asked for, and the id of the last command each ran. */
export function CommandSection(): React.JSX.Element {
  const [open, setOpen] = React.useState<'command' | 'palette' | null>(null);
  const [ran, setRan] = React.useState('nenhum');
  const close = (): void => setOpen(null);
  const commands: PaletteCommand[] = ROWS.map((row) => ({ ...row, action: () => setRan(`palette ${row.id}`) }));

  return (
    <Section title="Command and CommandPalette" testID="section-command">
      <Button testID="command-open" onPress={() => setOpen('command')}>Abrir Command</Button>
      <Button testID="palette-open" onPress={() => setOpen('palette')}>Abrir CommandPalette</Button>
      <Text testID="command-ran">{ran}</Text>
      <Command
        open={open === 'command'}
        onOpenChange={(next) => !next && close()}
        items={ROWS}
        onSelect={(item) => setRan(`command ${item.id}`)}
        placeholder="Buscar um comando"
        dataTestId="command-host"
      />
      <CommandPalette
        open={open === 'palette'}
        onClose={close}
        commands={commands}
        copy={PT_BR_COMMAND_PALETTE_COPY}
        placeholder="Buscar um comando"
        dataTestId="palette-host"
      />
    </Section>
  );
}
