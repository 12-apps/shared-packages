/* eslint-disable */
// @ts-nocheck
import React from 'react';
import CssBaseline from '@mui/material/CssBaseline/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { muiThemeOptionsFrom } from '../provider/mui-bridge';
import { createUiTheme } from '../tokens/theme';
import { K, Sec, noop } from './cases';
import { Mine } from './mine-shared';
import { opts } from './themes';
import { Icon } from '../icons/Icon';
import { Button } from '../components/form/Button/Button';
import { Card } from '../components/layout/Card/Card';
import { Menubar } from '../components/form/Menubar/Menubar';
import { Tooltip } from '../components/data-display/Tooltip/Tooltip';
import { InteractiveTooltip } from '../components/data-display/InteractiveTooltip/InteractiveTooltip';
import { ScheduleGrid } from '../components/data-display/ScheduleGrid/ScheduleGrid';
import { Slider } from '../components/form/Slider/Slider';
import { Text } from '../components/typography/Text/Text';
const Star = () => <Icon name="Settings" size="sm" />;
const App = ({ t, m, children }) => <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme(opts(t, m === 'dark' ? 'dark' : 'light'))))}><CssBaseline />{children}<i data-done /></ThemeProvider>;
const P = () => <div style={{ padding: 4 }}><Button variant="outline">outline</Button><Button variant="glass">glass</Button><Button variant="text">text</Button><Button>solid</Button><Text>palavra</Text><Text color="secondary">fraca</Text><Star /></div>;
const MI = [{ id: 'f', label: 'Arquivo', icon: <Star />, action: noop }, { id: 'e', label: 'Editar', action: noop }];
const cols = [1, 2, 3].map((n) => ({ label: 'Dia ' + n }));
const SG = () => <div style={{ width: 640, maxWidth: '100%' }}><ScheduleGrid columns={cols} groups={[{ title: 'Sala', rows: [{ id: 'a', label: 'Ana' }] }]} cell={() => ({ blocks: [] })} corner={<Text>Hoje</Text>} /></div>;
const Tip = ({ v, inter }) => { const [el, s] = React.useState(null); return inter ? <InteractiveTooltip open variant={v} hoverContent={<P />} pinnedContent={<P />} placement="bottom"><span>tip</span></InteractiveTooltip> : <Tooltip open variant={v} title={<P />} placement="bottom"><span>tip</span></Tooltip>; };
export default { title: 'review/mineweb', parameters: { layout: 'fullscreen' } };
export const mine = { name: 'mine', args: { t: 'def' }, render: (a, { globals }) => <App t={a.t} m={globals.theme}><Mine />
  <Sec title="VMenu">{['default', 'glass', 'gradient', 'elevated', 'minimal', 'bordered'].flatMap((v) => ['primary', 'secondary', 'neutral'].flatMap((c) => [false, true].flatMap((card) => ['horizontal', 'vertical'].map((o) => { const x = <Menubar ariaLabel="m" orientation={o} variant={v} color={c} items={MI} endContent={<Button variant="outline">Sair</Button>} />; return <K key={v + c + card + o} id={`VMenu/${o}/${card ? 'card' : 'page'}/${v}/${c}`}>{card ? <Card variant="gradient">{x}</Card> : x}</K>; }))))}</Sec>
  <Sec title="Sched"><K id="Sched/page"><SG /></K><K id="Sched/card"><Card variant="gradient"><SG /></Card></K></Sec>
  <Sec title="SliderC">{['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'].flatMap((c) => [['plain', {}], ['gradient', { gradient: true }], ['glass', { glass: true }]].map(([n, p]) => <K key={c + n} id={`SliderC/${n}/${c}`}><div style={{ width: 140, paddingTop: 40 }}><Slider {...p} color={c} value={40} showValue aria-label="Raio" /></div></K>))}</Sec>
</App> };
export const tip = { name: 'tip', args: { t: 'def', v: 'light', i: '0', c: '0' }, render: (a, { globals }) => { const x = <Tip v={a.v === 'none' ? undefined : a.v} inter={String(a.i) === '1'} />; return <App t={a.t} m={globals.theme}><div style={{ padding: 40 }}>{String(a.c) === '1' ? <Card variant="gradient">{x}</Card> : x}</div></App>; } };
import { MenubarGroup } from '../components/form/Menubar/Menubar';
export const mb = { name: 'mb', args: { t: 'def' }, render: (a, { globals }) => <App t={a.t} m={globals.theme}>
  {['primary', 'secondary', 'success', 'warning', 'info', 'danger'].flatMap((c) => ['default', 'gradient', 'elevated', 'minimal', 'bordered'].map((v) => <div key={c + v} data-bar={c + '/' + v} style={{ padding: 4 }}>
    <Menubar ariaLabel="m" items={[]} color={c} variant={v} gradient={v === 'gradient'} endContent={<>
      {['outline', 'ghost', 'text', 'glass'].map((b) => <Button key={b} data-b={b} variant={b} icon={<Star />}><Text>Sair</Text></Button>)}<MenubarGroup label="Mais" items={[]} />
      <Button data-k="solid">Sair</Button><Button data-k="stated" variant="outline" color="danger">Sair</Button></>} /></div>))}
</App> };
import { Nb } from './nb-web';
export const nb = { name: 'nb', args: { t: 'def' }, render: (a, { globals }) => <App t={a.t} m={globals.theme}><Nb /></App> };
import { Fl } from './mine-shared';
export const fl = { name: 'fl', args: { t: 'def' }, render: (a, { globals }) => <App t={a.t} m={globals.theme}><Fl /></App> };
