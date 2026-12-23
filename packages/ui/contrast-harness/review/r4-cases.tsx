/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { K, Sec, noop } from './cases';
import { Icon } from '../icons/Icon';
import { Button } from '../components/form/Button/Button';
import { Card } from '../components/layout/Card/Card';
import { ShareBar } from '../components/data-display/ShareBar/ShareBar';
import { ToggleGroup } from '../components/form/ToggleGroup/ToggleGroup';
import { FormHoldProvider, useFormHold } from '../components/form/FormHold/FormHold';
const Star = () => <Icon name="Settings" size="sm" />;
const V = ['solid', 'gradient', 'outline', 'ghost', 'text', 'glass'];
const C = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'];
const Hold = () => { useFormHold('x', true); return null; };
const ST = { idle: { icon: <Star />, children: 'Salvar' }, bar: { progress: { fraction: 1, label: 'Enviando' } }, half: { progress: { fraction: 0.5, label: 'Enviando' } }, spin: { progress: { fraction: null, label: 'Enviando' } }, held: { type: 'submit', icon: <Star />, children: 'Salvar' }, load: { loading: true, children: 'Salvar' }, off: { disabled: true, icon: <Star />, children: 'Salvar' } };
const B = ({ s, ...p }) => s === 'held' ? <FormHoldProvider><Hold /><Button {...p} {...ST[s]} /></FormHoldProvider> : <Button {...p} {...ST[s]} />;
const OPT = [{ value: 'a', label: 'Dia' }, { value: 'b', label: 'Semana' }, { value: 'c', label: 'Mes', disabled: true }];
const TG = (p) => { const [v, set] = React.useState(p.start ?? 'a'); return <ToggleGroup {...p} aria-label="Modo" value={v} onChange={(...a) => set(typeof a[0] === 'string' ? a[0] : a[1])} options={OPT} />; };
export const R4 = () => <>
  {Object.keys(ST).map((s) => <Sec key={s} title={'BtnS' + s}>{V.flatMap((v) => C.map((c) => <K key={v + c} id={`BtnS/${s}/${v}/${c}`}><B s={s} variant={v} color={c} /></K>))}</Sec>)}
  <Sec title="CardS">{Object.keys(ST).flatMap((s) => V.map((v) => <K key={s + v} id={`CardS/${s}/${v}`}><Card variant="gradient"><B s={s} variant={v} color="primary" /></Card></K>))}</Sec>
  <Sec title="TGroup">{C.map((c) => <K key={c} id={`TGroup/grouped/${c}`}><TG color={c} /></K>)}{['segmented', 'fit'].flatMap((l) => ['field', undefined].flatMap((t) => ['primary', 'secondary'].map((c) => <K key={l + t + c} id={`TGroup/${l}/${t || 'std'}/${c}`}><TG look={l} {...(t ? { tone: t } : {})} color={c} /></K>)))}<K id="TGroup/invalid"><TG look="segmented" tone="field" aria-invalid start={null} /></K><K id="TGroup/quiet"><TG selection="quiet" color="primary" /></K></Sec>
  <Sec title="Share"><K id="Share/bar"><div style={{ width: 300 }}><ShareBar label="Vendas" segments={['Pix', 'Credito', 'Debito', 'Dinheiro', 'Vale', 'Outro'].map((l, i) => ({ key: 'k' + i, label: l, value: 10 }))} formatValue={(v) => 'R$ ' + v} /></div></K></Sec>
</>;
