/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { Icon } from '../icons/Icon';
import { Button } from '../components/form/Button/Button';
import { Chip } from '../components/data-display/Chip/Chip';
import { Badge } from '../components/data-display/Badge/Badge';
import { Tabs } from '../components/navigation/Tabs/Tabs';
import { Checkbox } from '../components/form/Checkbox/Checkbox';
import { Switch } from '../components/form/Switch/Switch';
import { ToggleGroup } from '../components/form/ToggleGroup/ToggleGroup';
import { RadioGroup } from '../components/form/RadioGroup/RadioGroup';
import { Card, CardHeader } from '../components/layout/Card/Card';
import { EmptyState } from '../components/data-display/EmptyState/EmptyState';
import { Stepper } from '../components/data-display/Stepper/Stepper';
import { Text } from '../components/typography/Text/Text';

export const noop = () => {};
export const C = ({ id, children }) => <div data-case={id} style={{ display: 'inline-flex', maxWidth: '100%', padding: 4 }}>{children}</div>;
export const Sec = ({ title, children }) => <section data-sec={title} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '6px 0', maxWidth: '100%' }}>{children}</section>;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'];
const Star = () => <Icon name="Settings" size="sm" />;
const Err = class extends React.Component { state = { e: null }; static getDerivedStateFromError(e) { return { e }; } render() { return this.state.e ? <pre data-err>{this.props.id + ' ' + String(this.state.e).slice(0, 160)}</pre> : this.props.children; } };
export const K = ({ id, children }) => <C id={id}><Err id={id}>{children}</Err></C>;

export const TabsCase = ({ variant, color }) => {
  const [v, setV] = React.useState('a');
  return <Tabs variant={variant} color={color} value={v} onChange={(...a) => setV(typeof a[0] === 'string' ? a[0] : a[1])} closeTabLabel={(l) => 'Fechar ' + (l?.label ?? l ?? '')} items={[
    { id: 'a', label: 'Abertos', content: null, icon: <Star />, count: { value: 12, tone: 'warning' }, closable: true, onClose: noop },
    { id: 'b', label: 'Fechados', content: null, count: { value: 3 }, closable: true, onClose: noop },
    { id: 'c', label: 'Off', content: null, disabled: true }]} />;
};
export const SwitchCase = (p) => { const [on, set] = React.useState(!!p.checked); return <Switch {...p} checked={on} onChange={(...a) => set(typeof a[0] === 'boolean' ? a[0] : typeof a[1] === 'boolean' ? a[1] : !on)} aria-label={p.label ? undefined : 'Loja'} />; };
const CheckCase = (p) => { const [on, set] = React.useState(!!p.checked); return <Checkbox {...p} checked={on} onChange={() => set(!on)} label="Aceito" />; };
const TG = (p) => { const [v, set] = React.useState('a'); return <ToggleGroup {...p} aria-label="Modo" value={v} onChange={(...a) => set(typeof a[0] === 'string' ? a[0] : a[1])} options={[{ value: 'a', label: 'Dia', icon: <Star /> }, { value: 'b', label: 'Semana' }, { value: 'c', label: 'Off', disabled: true }]} />; };
const RG = (p) => { const [v, set] = React.useState('a'); return <RadioGroup {...p} label="Entrega" value={v} onChange={(...a) => set(typeof a[0] === 'string' ? a[0] : a[1])} options={[{ value: 'a', label: 'Retirada', description: 'No balcao' }, { value: 'b', label: 'Casa', description: 'Em casa' }, { value: 'c', label: 'Off', disabled: true }]} />; };

export const Shared = () => <>
  <Sec title="Button">
    {['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'].flatMap((v) => COLORS.map((c) => <K key={v + c} id={`Button/${v}/${c}`}><Button variant={v} color={c} icon={<Star />}>Salvar</Button></K>))}
    {['solid', 'outline', 'gradient'].flatMap((v) => [<K key={v} id={`Button/${v}/primary/disabled`}><Button variant={v} color="primary" disabled>Salvar</Button></K>, <K key={v + 'l'} id={`Button/${v}/primary/loading`}><Button variant={v} color="primary" loading>Salvar</Button></K>, <K key={v + 'a'} id={`Button/${v}/primary/active`}><Button variant={v} color="primary" active>Salvar</Button></K>])}
  </Sec>
  <Sec title="Chip">
    {['filled', 'soft', 'outlined'].flatMap((v) => COLORS.map((c) => <K key={v + c} id={`Chip/${v}/${c}`}><Chip variant={v} color={c} label="Chip" onClick={noop} icon={<Star />} /></K>))}
    {['filled', 'soft', 'outlined'].flatMap((v) => ['primary', 'secondary'].flatMap((c) => [
      <K key={v + c + 'av'} id={`Chip/${v}/${c}/avatar-delete`}><Chip variant={v} color={c} label="Chip" avatar="A" deletable onDelete={noop} deleteLabel="Remover" /></K>,
      <K key={v + c + 'se'} id={`Chip/${v}/${c}/selected`}><Chip variant={v} color={c} label="Chip" selectable selected onClick={noop} /></K>,
      <K key={v + c + 'di'} id={`Chip/${v}/${c}/disabled`}><Chip variant={v} color={c} label="Chip" disabled /></K>]))}
  </Sec>
  <Sec title="Badge">
    {['default', 'gradient', 'glass', 'count', 'outline'].flatMap((v) => COLORS.map((c) => <K key={v + c} id={`Badge/${v}/${c}`}><Badge variant={v} color={c} content={v === 'count' ? 7 : 'Novo'} badgeContent={v === 'count' ? 7 : 'Novo'} /></K>))}
    {['secondary', 'destructive', 'success', 'warning'].map((v) => <K key={v} id={`Badge/${v}`}><Badge variant={v} content="Novo" badgeContent="Novo" /></K>)}
    <K id="Badge/default/primary/close"><Badge color="primary" content="Novo" badgeContent="Novo" closable onClose={noop} closeButtonLabel="Remover" icon={<Star />} /></K>
  </Sec>
  <Sec title="Tabs">
    {['pills', 'default', 'underline', 'enclosed'].flatMap((v) => ['primary', 'secondary'].map((c) => <K key={v + c} id={`Tabs/${v}/${c}`}><TabsCase variant={v} color={c} /></K>))}
  </Sec>
  <Sec title="Checkbox">
    {COLORS.map((c) => <K key={c} id={`Checkbox/on/${c}`}><CheckCase color={c} checked /></K>)}
    <K id="Checkbox/off"><CheckCase /></K><K id="Checkbox/mixed"><CheckCase indeterminate /></K><K id="Checkbox/toggle"><CheckCase variant="toggle" checked /></K><K id="Checkbox/disabled"><CheckCase checked disabled /></K>
  </Sec>
  <Sec title="Switch">
    {COLORS.flatMap((c) => [true, false].map((on) => <K key={c + on} id={`Switch/default/${c}/${on ? 'on' : 'off'}`}><SwitchCase color={c} checked={on} label="Loja aberta" /></K>))}
    {COLORS.flatMap((c) => [true, false].map((on) => <K key={c + on} id={`Switch/label/${c}/${on ? 'on' : 'off'}`}><SwitchCase variant="label" onText="ON" offText="OFF" color={c} checked={on} /></K>))}
    {['ios', 'android', 'material'].flatMap((v) => [true, false].map((on) => <K key={v + on} id={`Switch/${v}/${on ? 'on' : 'off'}`}><SwitchCase variant={v} color="primary" checked={on} /></K>))}
    <K id="Switch/label/gradient"><SwitchCase variant="label" onText="ON" offText="OFF" color="primary" gradient checked /></K>
    <K id="Switch/label/disabled"><SwitchCase variant="label" onText="ON" offText="OFF" color="primary" disabled checked /></K>
  </Sec>
  <Sec title="ToggleGroup">
    {COLORS.map((c) => <K key={c} id={`ToggleGroup/default/${c}`}><TG color={c} /></K>)}
    <K id="ToggleGroup/gradient/primary"><TG gradient color="primary" /></K><K id="ToggleGroup/gradient/secondary"><TG gradient color="secondary" /></K><K id="ToggleGroup/glass/primary"><TG glass color="primary" /></K><K id="ToggleGroup/quiet/primary"><TG selection="quiet" color="primary" /></K>
  </Sec>
  <Sec title="RadioGroup">
    {['default', 'cards', 'buttons', 'segments', 'rows'].flatMap((v) => ['primary', 'secondary'].map((c) => <K key={v + c} id={`RadioGroup/${v}/${c}`}><RG variant={v} color={c} /></K>))}
  </Sec>
  <Sec title="Card">
    {['elevated', 'outlined', 'glass', 'gradient', 'neumorphic'].map((v) => <K key={v} id={`Card/${v}`}><Card variant={v} interactive onClick={noop}><Text>Total do dia</Text></Card></K>)}
  </Sec>
  <Sec title="CardMarks">
    <K id="CardMarks/gradient"><Card variant="gradient" interactive onClick={noop}><Text>Total</Text><Icon name="Settings" size="sm" /><Button variant="solid" color="primary" icon={<Star />}>Abrir</Button></Card></K>
  </Sec>
  <Sec title="CardSub"><K id="CardSub/gradient"><Card variant="gradient"><CardHeader title="Vendas" subtitle="Hoje" /></Card></K></Sec>
  <Sec title="Stepper"><K id="Stepper/primary"><div style={{ width: 260 }}><Stepper variant="non-linear" activeId="b" completed={new Set(['a'])} onStepClick={noop} steps={[{ id: 'b', label: 'Hoje' }, { id: 'a', label: 'Conta' }, { id: 'c', label: 'Fim' }]} /></div></K></Sec>
  <Sec title="EmptyState">
    <K id="EmptyState/action"><EmptyState title="Nada aqui" description="Crie o primeiro item." primaryAction={{ label: 'Criar', onClick: noop }} secondaryAction={{ label: 'Ver ajuda', onClick: noop }} /></K>
  </Sec>
</>;
