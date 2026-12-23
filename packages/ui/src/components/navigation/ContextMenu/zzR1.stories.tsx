// Scratch stories of the FUT-7853 R1 UI reviewer. Never committed.
import EditIcon from '@mui/icons-material/Edit';
import * as React from 'react';

import { ContextMenu } from './ContextMenu';
import { Menubar, MenubarGroup, MenubarSeparator } from '../../form/Menubar/Menubar';

export default { title: 'ZZ/R1', parameters: { layout: 'fullscreen' } };

const log = (window as any).__log = ((window as any).__log ?? []) as string[];
const say = (s: string) => () => { log.push(s); };
const box = (extra: object = {}) => ({ position: 'absolute' as const, width: 120, height: 60, background: '#ccc', color: '#000', ...extra });

const rows = [
  { id: 'h', type: 'header', label: 'Ações do pedido' },
  { id: 'edit', label: 'Editar pedido', icon: <EditIcon />, shortcut: 'F2', onClick: say('edit') },
  { id: 'off', label: 'Reabrir pedido', icon: <EditIcon />, shortcut: 'F3', disabled: true, onClick: say('off') },
  { id: 'd1', type: 'divider', label: '' },
  ...['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'].map((color) => ({ id: color, label: `Cor ${color}`, color, icon: <EditIcon />, onClick: say(color) })),
  { id: 'del', label: 'Excluir pedido', dangerous: true, icon: <EditIcon />, shortcut: 'Del', onClick: say('del') },
] as any[];
const q = () => new URLSearchParams(window.location.search);
const cmProps = () => ({
  variant: (q().get('v') ?? 'default') as any, size: (q().get('s') ?? 'md') as any,
  onOpen: say('open'), onClose: say('close'),
});

/** Triggers at the four corners and the middle. */
export const Corners = { render: () => (
  <div style={{ position: 'relative', height: '100vh' }}>
    {([['tl', { left: 0, top: 0 }], ['tr', { right: 0, top: 0 }], ['bl', { left: 0, bottom: 0 }], ['br', { right: 0, bottom: 0 }], ['mid', { left: '30%', top: '45%' }]] as const).map(([id, at]) => (
      <ContextMenu key={id} {...cmProps()} items={rows}><div data-testid={id} tabIndex={0} onClick={say(`click-${id}`)} style={box(at)}>{id}</div></ContextMenu>
    ))}
  </div>) };

export const Busy = { render: () => (
  <div style={{ position: 'relative', height: '100vh', background: 'repeating-linear-gradient(45deg,#000 0 14px,#fff 14px 28px,#e11 28px 42px,#ff0 42px 56px)' }}>
    <ContextMenu {...cmProps()} items={rows}><div data-testid="mid" tabIndex={0} style={box({ left: 20, top: 20 })}>alvo</div></ContextMenu>
  </div>) };

export const Tall = { render: () => (
  <ContextMenu {...cmProps()} items={Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, label: `Mesa ${i + 1}`, onClick: say(`r${i}`) }))}>
    <div data-testid="mid" tabIndex={0} style={box({ left: 60, top: 200 })}>alvo</div>
  </ContextMenu>) };

export const Empty = { render: () => (<ContextMenu {...cmProps()} items={[]}><div data-testid="mid" tabIndex={0} style={box({ left: 60, top: 200 })}>alvo</div></ContextMenu>) };
export const Off = { render: () => (<ContextMenu {...cmProps()} disabled items={rows}><div data-testid="mid" tabIndex={0} style={box({ left: 60, top: 200 })}>alvo</div></ContextMenu>) };
export const Wrapped = { render: () => (<div style={{ padding: 60 }}><ContextMenu {...cmProps()} items={rows}>Só um texto</ContextMenu></div>) };
export const Field = { render: () => (<ContextMenu {...cmProps()} items={rows}><div data-testid="mid" style={box({ left: 40, top: 100, width: 220 })}><input data-testid="input" defaultValue="Observação" /></div></ContextMenu>) };
export const Scroller = { render: () => (
  <div data-testid="scroller" style={{ height: '100vh', overflow: 'auto' }}>
    {Array.from({ length: 30 }, (_, i) => (<ContextMenu key={i} {...cmProps()} items={rows}><div data-testid={`row${i}`} style={{ height: 64, borderBottom: '1px solid #999' }}>Pedido {i}</div></ContextMenu>))}
  </div>) };
export const LongText = { render: () => (
  <ContextMenu {...cmProps()} items={[{ id: 'a', label: 'Transferir o pedido e todos os seus itens para outra mesa do salão principal', icon: <EditIcon />, shortcut: 'Ctrl+Shift+T' }, { id: 'b', type: 'header', label: 'Configurações de impressão da comanda e do comprovante de entrega' }, { id: 'c', label: 'Excluir', dangerous: true }] as any}>
    <div data-testid="mid" tabIndex={0} style={box({ left: 60, top: 200 })}>alvo</div>
  </ContextMenu>) };

const menu = [
  { id: 'file', label: 'Arquivo', icon: <EditIcon />, children: [
    { id: 'new', label: 'Novo pedido', shortcut: 'Ctrl+N', icon: <EditIcon />, action: say('m-new') },
    { id: 'off', label: 'Reabrir', shortcut: 'Ctrl+R', disabled: true, action: say('m-off') },
    { id: 'dv', label: '', divider: true },
    { id: 'long', label: 'Transferir o pedido e todos os seus itens para outra mesa do salão principal', action: say('m-long') },
  ] },
  { id: 'edit', label: 'Editar', children: [{ id: 'undo', label: 'Desfazer', action: say('m-undo') }] },
  { id: 'sep', label: '', divider: true },
  { id: 'none', label: 'Indisponível', disabled: true, action: say('m-none') },
  ...['Cardápio', 'Entregas', 'Relatórios', 'Configurações da loja', 'Ajuda'].map((label) => ({ id: label, label, action: say(`m-${label}`) })),
] as any[];
const bar = () => ({
  ariaLabel: 'Menu da loja', items: q().get('n') ? menu.slice(0, Number(q().get('n'))) : menu, onClick: (i: any) => log.push(`bar-${i.id}`),
  variant: (q().get('v') ?? 'default') as any, size: (q().get('s') ?? 'md') as any, color: (q().get('c') ?? 'primary') as any,
  orientation: (q().get('o') ?? 'horizontal') as any, loading: q().has('l'), disabled: q().has('d'), transparent: q().has('t'),
  gradient: q().get('v') === 'gradient', glass: q().get('v') === 'glass',
});
export const Bar = { render: () => (<div style={{ minHeight: '100vh' }}><Menubar {...bar()} /></div>) };
export const BarSlots = { render: () => (<Menubar {...bar()} logo="Minha loja" endContent={q().has('f') ? <input data-testid="end" defaultValue="Buscar" /> : 'Sair da conta'} />) };
export const BarBusy = { render: () => (<div style={{ minHeight: '100vh', background: 'repeating-linear-gradient(45deg,#000 0 14px,#fff 14px 28px,#e11 28px 42px,#ff0 42px 56px)' }}><Menubar {...bar()} /></div>) };
export const BarColors = { render: () => (<div>{['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'].map((c) => (<div key={c} style={{ marginBottom: 8 }}><Menubar {...bar()} color={c as any} items={menu.slice(0, 4)} logo={c} endContent="Sair" /></div>))}</div>) };
export const BarSwap = { render: function Swap() { const [mode, set] = React.useState('all'); (window as any).__set = set;
  const items = mode === 'gone' ? menu.slice(1) : mode === 'off' ? menu.map((i) => (i.id === 'file' ? { ...i, disabled: true } : i)) : menu;
  return <Menubar ariaLabel="Menu" items={items} disabled={mode === 'baroff'} loading={mode === 'load'} />; } };
const Looks = ({ sets }: { sets: [string, object][] }) => (<div>{sets.map(([n, p]) => (<div key={n} data-look={n} style={{ marginBottom: 10 }}><Menubar {...bar()} items={menu.slice(0, 4)} logo={n} endContent="Sair" {...p} /></div>))}</div>);
export const BarLooks = { render: () => (<Looks sets={[['default', {}], ['glass', { variant: 'glass', glass: true }], ['gradient', { variant: 'gradient', gradient: true }], ['elevated', { variant: 'elevated', elevation: 4 }], ['minimal', { variant: 'minimal' }], ['bordered', { variant: 'bordered' }], ['transparent', { transparent: true }], ['glow', { glow: true }], ['loading', { loading: true }], ['disabled', { disabled: true }], ['hug', { fullWidth: false }]]} />) };
export const BarSizes = { render: () => (<Looks sets={['xs', 'sm', 'md', 'lg', 'xl'].map((s) => [s, { size: s }] as [string, object])} />) };
export const Groups = { render: () => (<div style={{ padding: 16, background: q().get('bg') ?? undefined }}><div style={{ display: 'flex', alignItems: 'center', height: 60 }}><MenubarGroup label="Relatórios" items={menu[0].children} onClick={(i: any) => log.push(`g-${i.id}`)} /><MenubarSeparator /><MenubarGroup label="Fechado" disabled items={menu[0].children} /></div><MenubarSeparator orientation="vertical" /></div>) };
export const Vertical = { render: () => (<Menubar {...bar()} orientation="vertical" logo="Loja" endContent="Sair" />) };
