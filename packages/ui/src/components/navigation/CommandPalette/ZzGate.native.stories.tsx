import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { CommandPalette } from './CommandPalette.native';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandLoading, CommandSeparator } from '../../form/Command/index.native';
import { Button } from '../../form/Button/index.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { PT_BR_COMMAND_PALETTE_COPY } from '../../../pt-BR';

const act = () => undefined;
const items = [
  { id: 'a', label: 'Abrir o caixa', description: 'Começa o turno', shortcut: 'Ctrl+O', category: 'Caixa', action: act },
  { id: 'b', label: 'Transferir os itens da mesa para outra comanda do mesmo salão', description: 'Move todos os pedidos ainda não pagos, com as observações e os adicionais escolhidos pelo cliente', shortcut: 'Ctrl+Shift+Alt+T', category: 'Caixa', action: act },
  { id: 'c', label: 'Pneumoultramicroscopicossilicovulcanoconióticopneumoultramicroscopicossilicovulcanoconiótico', description: 'Otorrinolaringologistaotorrinolaringologistaotorrinolaringologista', shortcut: '⌘P', category: 'Configurações avançadas de impressão da cozinha e do balcão', action: act },
  { id: 'd', label: 'Imprimir', shortcut: 'Ctrl+Shift+Alt+Impressão', category: 'Configurações avançadas de impressão da cozinha e do balcão', disabled: true, action: act },
  ...Array.from({ length: 14 }, (_, i) => ({ id: `n${i}`, label: `Mesa ${i + 1}`, description: 'Ver a conta', category: 'Mesas', action: act })),
];
type A = Record<string, unknown>;
const Pal = (p: A) => {
  const [open, setOpen] = useState(true);
  const [did, setDid] = useState('');
  return <><Button onPress={() => setOpen(true)}>{`Abrir ${did}`}</Button><CommandPalette copy={PT_BR_COMMAND_PALETTE_COPY} open={open} onClose={() => setOpen(false)} commands={items} onCommandExecute={(c) => setDid(c.id)} placeholder="Buscar comandos, mesas e clientes" {...p} /></>;
};
const Cmd = (p: A) => {
  const [open, setOpen] = useState(true);
  const [did, setDid] = useState('');
  return <><Button onPress={() => setOpen(true)}>{`Abrir ${did}`}</Button><Command open={open} onOpenChange={setOpen} items={items} onSelect={(c) => setDid(c.id)} placeholder="Buscar comandos, mesas e clientes" {...p} /></>;
};
const Ground = ({ children }: { children: ReactNode }) => <ScrollView style={{ backgroundColor: useUiTheme().palette.background.paper }}>{children}</ScrollView>;
const meta: Meta = { title: 'Zz/Gate', parameters: { layout: 'fullscreen' } };
export default meta;
export const Palette: StoryObj = { render: () => <Pal /> };
export const PaletteRecent: StoryObj = { render: () => <Pal recentCommands={['b', 'a']} /> };
export const PaletteFew: StoryObj = { render: () => <Pal commands={items.slice(0, 2)} /> };
export const Default: StoryObj = { render: () => <Cmd /> };
export const Glass: StoryObj = { render: () => <Cmd variant="glass" /> };
export const Gradient: StoryObj = { render: () => <Cmd variant="gradient" /> };
export const GradientWarning: StoryObj = { render: () => <Cmd variant="gradient" color="warning" /> };
export const Minimal: StoryObj = { render: () => <Cmd variant="minimal" /> };
export const Elevated: StoryObj = { render: () => <Cmd variant="elevated" glow pulse color="success" /> };
export const Xs: StoryObj = { render: () => <Cmd size="xs" /> };
export const Xl: StoryObj = { render: () => <Cmd size="xl" /> };
export const Loading: StoryObj = { render: () => <Cmd loading /> };
export const Disabled: StoryObj = { render: () => <Cmd disabled /> };
export const Parts: StoryObj = {
  render: () => (
    <Ground>
      <CommandInput placeholder="Buscar comandos, mesas e clientes" />
      <CommandInput value="Mesa" />
      <CommandInput value="Mesa" disabled />
      <CommandSeparator />
      <CommandGroup heading="Configurações avançadas de impressão da cozinha e do balcão" items={items.slice(0, 4)} selectedId="b" />
      <CommandList items={items.slice(0, 4)} selectedId="a" />
      <CommandEmpty message="Nenhum comando encontrado para a busca feita agora há pouco" />
      <CommandLoading message="Carregando os comandos da loja, aguarde um momento" />
    </Ground>
  ),
};
