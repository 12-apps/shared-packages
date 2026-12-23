/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { K, Sec, noop } from './cases';
import { Icon } from '../icons/Icon';
import { Button } from '../components/form/Button/Button';
import { Card } from '../components/layout/Card/Card';
import { Chip } from '../components/data-display/Chip/Chip';
const Star = () => <Icon name="Settings" size="sm" />;
export const ITEMS = [{ id: 'a', label: 'Perfil', status: 'ok', statusLabel: 'Ligado' }, { id: 'b', label: 'Horarios', status: 'off', statusLabel: 'Desligado' }, { id: 'c', label: 'Notas', status: 'new', statusLabel: 'Nao visto' }, { id: 'd', label: 'Endereco', status: 'attention', statusText: 'Pendente', statusLabel: 'Pendente: falta' }, { id: 'e', label: 'Dominio', status: 'locked', statusLabel: 'No plano Pro' }, { id: 'f', label: 'Equipe' }];
const V = ['solid', 'gradient', 'outline', 'ghost', 'text', 'glass'];
export const R3 = ({ Strip }) => <>
  <Sec title="OnCard">{V.map((v) => <K key={v} id={`OnCard/${v}`}><Card variant="gradient"><Button variant={v} color="primary" icon={<Star />}>Abrir</Button></Card></K>)}
    {['elevated', 'outlined', 'glass', 'neumorphic'].flatMap((c) => ['solid', 'gradient'].map((v) => <K key={c + v} id={`OnCard/${c}/${v}`}><Card variant={c}><Button variant={v} color="primary" icon={<Star />}>Abrir</Button></Card></K>))}</Sec>
  <Sec title="Btn">{V.flatMap((v) => ['primary', 'secondary', 'neutral'].map((c) => <K key={v + c} id={`Btn/${v}/${c}`}><Button variant={v} color={c} icon={<Star />}>Salvar</Button></K>))}</Sec>
  <Sec title="ChipText">{['filled', 'soft', 'outlined'].flatMap((v) => ['primary', 'secondary', 'success', 'neutral'].map((c) => <K key={v + c} id={`ChipText/${v}/${c}`}><Chip variant={v} color={c} label="Chip" avatar="A" /></K>))}</Sec>
  <Sec title="Strip">{ITEMS.slice(0, 5).map((i) => <K key={i.id} id={`Strip/${i.id}`}><div style={{ width: 300, maxWidth: '100%', overflow: 'hidden' }}><Strip items={ITEMS} activeItemId={i.id} onSelectItem={noop} ariaLabel="Secoes" testIdPrefix="s" /></div></K>)}</Sec>
</>;
