/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { UiProvider } from '../provider/UiProvider.native';
import { createUiTheme } from '../tokens/theme';
import { Button } from '../components/form/Button/Button.native';
import { FormHoldProvider, useFormHold } from '../components/form/FormHold';
import { Text } from '../components/typography/Text/Text.native';
import { Card } from '../components/layout/Card/Card.native';
import { Badge } from '../components/data-display/Badge/Badge.native';
import { Chip } from '../components/data-display/Chip/Chip.native';
import { opts } from './themes';
const V = ['ghost', 'text', 'outline', 'solid', 'glass'];
const B = () => <div data-probe style={{ padding: 8 }}>{V.map((v) => <div key={v} data-case={v} style={{ display: 'inline-block', margin: 6 }}><Button variant={v}>{v}</Button></div>)}<div data-case="neutral" style={{ display: 'inline-block' }}><Button variant="outline" color="neutral">neutral</Button></div><div data-case="Text"><Text>palavra</Text></div></div>;
const Hold = ({ on }) => { useFormHold('x', on); return null; };
const Flash = () => { const [p, setP] = React.useState(false); const [h, setH] = React.useState(false);
  return <div style={{ padding: 40 }}><button data-p onClick={() => setP(!p)}>p</button><button data-h onClick={() => setH(!h)}>h</button><FormHoldProvider><Hold on={h} />
    {['solid', 'gradient'].map((v) => <div key={v} data-case={v} style={{ padding: 30 }}><Button type="submit" variant={v} progress={p ? { fraction: 0.3, label: 'Salvar' } : undefined}>Salvar</Button></div>)}</FormHoldProvider></div>; };
const C = (k, n) => <div key={k} data-case={k} style={{ display: 'inline-block', margin: 10 }}>{n}</div>;
const Fill = () => <div style={{ padding: 20 }}>{['solid', 'gradient'].map((v) => C('btn-' + v, <Button variant={v}><Text>Salvar</Text></Button>))}
  {['default', 'count', 'gradient', 'destructive', 'success', 'warning'].flatMap((v) => [C('badgeText-' + v, <Badge variant={v} content={<Text>9</Text>} badgeContent={<Text>9</Text>} />), C('badgeLabel-' + v, <Badge variant={v} content="9" badgeContent="9" />)])}
  {['primary', 'secondary', 'success', 'warning', 'danger', 'info'].map((c) => C('chip-' + c, <Chip label="Etiqueta" color={c} avatar="A" onClick={() => {}} />))}<div data-case="ghost" /></div>;
const Xs = { fill: () => <Fill />, card: () => <Card variant="gradient"><B /></Card>, flash: () => <Flash />, page: () => <B /> };
export default { title: 'review/leak', parameters: { layout: 'fullscreen' } };
export const leak = { name: 'leak', args: { s: 'card', t: 'def' }, render: (_, { globals, args }) => {
  const X = Xs[args.s]; const t = createUiTheme(opts(args.t, globals.theme === 'dark' ? 'dark' : 'light')); return <UiProvider theme={t}><div style={{ background: t.palette.background.default, minHeight: '100vh' }}><X /><i data-done /></div></UiProvider>; } };
