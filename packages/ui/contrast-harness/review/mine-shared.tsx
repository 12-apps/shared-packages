/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { K, Sec, noop } from './cases';
import { Icon } from '../icons/Icon';
import { Button } from '../components/form/Button/Button';
import { Card, CardHeader } from '../components/layout/Card/Card';
import { Chip } from '../components/data-display/Chip/Chip';
import { Badge } from '../components/data-display/Badge/Badge';
import { Text } from '../components/typography/Text/Text';
import { Heading } from '../components/typography/Heading/Heading';
import { Paragraph } from '../components/typography/Paragraph/Paragraph';
import { Input } from '../components/form/Input/Input';
import { Tabs } from '../components/navigation/Tabs/Tabs';
import { Switch } from '../components/form/Switch/Switch';
import { Checkbox } from '../components/form/Checkbox/Checkbox';
import { RadioGroup } from '../components/form/RadioGroup/RadioGroup';
import { ToggleGroup } from '../components/form/ToggleGroup/ToggleGroup';
import { EmptyState } from '../components/data-display/EmptyState/EmptyState';
import { FactList } from '../components/data-display/FactList/FactList';
import { StatCard } from '../components/data-display/StatCard/StatCard';
import { ShareBar } from '../components/data-display/ShareBar/ShareBar';
import { LoadingState } from '../components/data-display/LoadingState/LoadingState';
import { Progress } from '../components/data-display/Progress/Progress';
import { Banner } from '../components/data-display/Banner/Banner';
import { Breadcrumbs } from '../components/navigation/Breadcrumbs/Breadcrumbs';
import { Link } from '../components/navigation/Link/Link';
import { NavigationProvider } from '../components/navigation/Link/navigation-context';
import type { NavigationBinding } from '../components/navigation/Link/Link.base';
import { Stepper } from '../components/data-display/Stepper/Stepper';
const host = { useNavigate: () => noop, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useParams: () => ({}), useHref: (to: string) => to, openExternal: noop } as unknown as NavigationBinding;
const Star = () => <Icon name="Settings" size="sm" />;
const FAM = [undefined, 'mono', 'heading', 'body'];
const inner = {
  text: () => <Text>palavra</Text>, secondary: () => <Text color="secondary">palavra</Text>, muted: () => <Text ink="muted">palavra</Text>, inkSecondary: () => <Text ink="secondary">palavra</Text>,
  small: () => <Text size="xs">palavra</Text>, heading: () => <Heading level={3}>Titulo</Heading>, paragraph: () => <Paragraph>Texto longo</Paragraph>, paragraphMuted: () => <Paragraph color="secondary">Texto longo</Paragraph>,
  icon: () => <Star />, iconPrimary: () => <Icon name="Settings" color="primary" />, header: () => <CardHeader title="Vendas" subtitle="Hoje" />,
  input: () => <Input label="Nome" placeholder="Digite" helperText="Ajuda" />, inputValue: () => <Input label="Nome" value="Ana" onChange={noop} />,
  tabs: () => <Tabs value="a" onChange={noop} items={[{ id: 'a', label: 'Um', content: null }, { id: 'b', label: 'Dois', content: null }]} />,
  switch: () => <Switch checked label="Loja" description="Aberta agora" onChange={noop} />, checkbox: () => <Checkbox label="Aceito" checked onChange={noop} />,
  radio: () => <RadioGroup label="Entrega" value="a" onChange={noop} options={[{ value: 'a', label: 'Retirada', description: 'No balcao' }, { value: 'b', label: 'Casa', description: 'Em casa' }]} />,
  tgroup: () => <ToggleGroup aria-label="Modo" value="a" onChange={noop} options={[{ value: 'a', label: 'Dia' }, { value: 'b', label: 'Semana' }]} />,
  empty: () => <EmptyState title="Nada aqui" description="Crie o primeiro item." />,
  facts: () => <FactList facts={[{ key: "a", label: "Total", value: "R$ 10" }, { key: "b", label: 'Taxa', value: 'R$ 1' }]} />,
  share: () => <div style={{ width: 240 }}><ShareBar label="Vendas" segments={[{ key: 'a', label: 'Pix', value: 3 }, { key: 'b', label: 'Dinheiro', value: 5 }]} formatValue={(v) => 'R$ ' + v} /></div>,
  loading: () => <LoadingState label="Carregando" />, progress: () => <div style={{ width: 200 }}><Progress value={40} showLabel label="Envio" /></div>,
  banner: () => <Banner title="Aviso" message="Loja fechada" description="Loja fechada" />,
  crumbs: () => <Breadcrumbs items={[{ label: 'Inicio', href: '#' }, { label: 'Loja', href: '#' }, { label: 'Aqui' }]} />, link: () => <NavigationProvider binding={host}><Link to="/">ligacao</Link></NavigationProvider>,
  stepper: () => <div style={{ width: 260 }}><Stepper variant="non-linear" activeId="b" completed={new Set(['a'])} onStepClick={noop} steps={[{ id: 'b', label: 'Hoje', description: 'x' }, { id: 'a', label: 'Conta' }, { id: 'c', label: 'Fim' }]} /></div>,
  chipSoft: () => <Chip variant="soft" color="primary" label="Chip" />, chipOut: () => <Chip variant="outlined" color="primary" label="Chip" />, badgeOut: () => <Badge variant="outline" color="primary" content="Novo" badgeContent="Novo" />,
  nested: () => <Card variant="outlined"><Text>palavra</Text><Text color="secondary">fraca</Text><Button variant="outline">Abrir</Button><Star /></Card>, nestedGlass: () => <Card variant="glass"><Text>palavra</Text><Button variant="outline">Abrir</Button></Card>,
};
const SAVE = { fraction: 0.4, label: 'Enviando' };
export const Live = () => { const [s, set] = React.useState(false); return <>{['solid', 'gradient', 'outline', 'glass'].flatMap((v) => [false, true].map((c) => { const b = <Button variant={v} color="primary" icon={<Star />} progress={s ? SAVE : undefined}>Salvar</Button>; return <K key={v + c} id={`Live/${c ? 'card' : 'page'}/${v}`}>{c ? <Card variant="gradient">{b}</Card> : b}</K>; }))}{['gradient', 'solid'].map((v) => <K key={v} id={`LiveLoad/${v}`}><Button variant={v} loading={s} icon={<Star />}>Salvar</Button></K>)}<button data-live onClick={() => set(!s)}>toggle</button></>; };
export const Mine = () => <>
  {Object.keys(inner).map((k) => <Sec key={k} title={'In' + k}>{['page', 'gradient', 'elevated', 'glass'].map((c) => { const X = inner[k]; return <K key={c} id={`In/${c}/${k}`}>{c === 'page' ? <X /> : <Card variant={c}><X /></Card>}</K>; })}</Sec>)}
  <Sec title="Family">{FAM.flatMap((f) => [
    <K key={'p' + f} id={`Fam/page/${f}`}><Text family={f}>Total 12</Text></K>, <K key={'c' + f} id={`Fam/card/${f}`}><Card variant="gradient"><Text family={f}>Total 12</Text></Card></K>,
    <K key={'b' + f} id={`Fam/button/${f}`}><Button variant="solid"><Text family={f}>Total 12</Text></Button></K>, <K key={'g' + f} id={`Fam/buttonGradient/${f}`}><Button variant="gradient"><Text family={f}>Total 12</Text></Button></K>,
    <K key={'o' + f} id={`Fam/buttonOutline/${f}`}><Button variant="outline"><Text family={f}>Total 12</Text></Button></K>,
    <K key={'d' + f} id={`Fam/badge/${f}`}><Badge color="primary" content={<Text family={f}>12</Text>} badgeContent={<Text family={f}>12</Text>} /></K>])}</Sec>
  <Sec title="Avatar">{['filled', 'soft', 'outlined'].flatMap((v) => ['primary', 'warning', 'neutral'].flatMap((c) => [['txt', 'A'], ['node', <Text>A</Text>]].map(([n, a]) => <K key={v + c + n} id={`Av/${v}/${c}/${n}`}><Chip variant={v} color={c} label="Chip" avatar={a} /></K>)))}</Sec>
  <Sec title="Live"><Live /></Sec>
</>;
export const Fl = () => <>{['facts', 'link'].map((k) => <Sec key={k} title={'Fl' + k}>{['page', 'gradient', 'elevated', 'glass'].map((c) => { const X = inner[k]; return <K key={c} id={`In/${c}/${k}`}>{c === 'page' ? <X /> : <Card variant={c}><X /></Card>}</K>; })}</Sec>)}</>;
