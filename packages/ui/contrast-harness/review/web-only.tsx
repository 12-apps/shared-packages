/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { K, Sec, noop } from './cases';
import { Icon } from '../icons/Icon';
import { Pagination } from '../components/navigation/Pagination/Pagination';
import { Toggle } from '../components/form/Toggle/Toggle';
import { Command } from '../components/form/Command/Command';
import { Menubar } from '../components/form/Menubar/Menubar';
import { Slider } from '../components/form/Slider/Slider';
const COLORS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'];
const Star = () => <Icon name="Settings" size="sm" />;
const Pg = (p) => { const [n, s] = React.useState(3); return <Pagination {...p} count={9} page={n} onChange={(...a) => s(typeof a[0] === 'number' ? a[0] : a[1])} pageSizeLabel="Itens" />; };
const Tg = (p) => { const [on, s] = React.useState(!p.off); return <Toggle {...p} value="x" selected={on} onChange={() => s(!on)} icon={<Star />}>Negrito</Toggle>; };
const items = [{ id: 'a', label: 'Abrir caixa', icon: <Star />, shortcut: 'Ctrl A', description: 'Comeca o dia' }, { id: 'b', label: 'Fechar caixa', shortcut: 'Ctrl F' }, { id: 'c', label: 'Off', disabled: true }];
export const WebOnly = () => <>
  <Sec title="Pagination">{['default', 'rounded', 'minimal', 'dots'].flatMap((v) => ['primary', 'secondary', 'neutral'].map((c) => <K key={v + c} id={`Pagination/${v}/${c}`}><Pg variant={v} color={c} /></K>))}</Sec>
  <Sec title="Toggle">{['default', 'outline', 'soft'].flatMap((v) => COLORS.map((c) => <K key={v + c} id={`Toggle/${v}/${c}`}><Tg variant={v} color={c} /></K>))}
    <K id="Toggle/gradient/primary"><Tg gradient color="primary" /></K><K id="Toggle/gradient/secondary"><Tg gradient color="secondary" /></K><K id="Toggle/glass/primary"><Tg glass color="primary" /></K><K id="Toggle/default/off"><Tg off color="primary" /></K></Sec>
  <Sec title="Menubar">{['default', 'glass', 'gradient', 'elevated', 'minimal', 'bordered'].flatMap((v) => ['primary', 'secondary'].map((c) => <K key={v + c} id={`Menubar/${v}/${c}`}><Menubar ariaLabel="Principal" variant={v} color={c} items={[{ id: 'f', label: 'Arquivo', icon: <Star />, children: [{ id: 'n', label: 'Novo', shortcut: 'N', action: noop }] }, { id: 'e', label: 'Editar', action: noop }, { id: 'd', label: 'Off', disabled: true }]} /></K>))}</Sec>
  <Sec title="Fix2"><K id="MenubarFlag/gradient"><Menubar ariaLabel="Principal" variant="gradient" gradient color="primary" items={[{ id: 'f', label: 'Arquivo', action: noop }, { id: 'e', label: 'Editar', action: noop }]} /></K>
    {[['plain', {}], ['gradient', { gradient: true }], ['glass', { glass: true }]].map(([n, p]) => <K key={n} id={`Slider/${n}`}><div style={{ width: 200, paddingTop: 40 }}><Slider {...p} color="primary" value={40} showValue aria-label="Raio" /></div></K>)}</Sec>
</>;
export const Cmd = ({ variant, color }) => <Command open items={items} variant={variant} color={color} placeholder="Buscar" />;
