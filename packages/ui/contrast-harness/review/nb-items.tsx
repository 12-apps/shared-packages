/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { Icon } from '../icons/Icon';
const I = () => <Icon name="Settings" size="sm" />;
export const GROUPS = [
  { id: 'g', label: 'Conta', description: 'Da loja', items: [{ id: 'a', label: 'Perfil', icon: <I />, status: 'ok', statusLabel: 'Ligado' }, { id: 'b', label: 'Endereco', icon: <I />, status: 'attention', statusText: 'Pendente', statusLabel: 'Pendente: falta' }, { id: 'c', label: 'Horarios', status: 'new', statusLabel: 'Novo' }] },
  { id: 'h', label: 'Vendas', items: [{ id: 'd', label: 'Pagamentos', status: 'off', statusLabel: 'Desligado' }, { id: 'e', label: 'Dominio', icon: <I />, status: 'locked', statusLabel: 'No plano Pro' }] }];
export const RAILS = ['a', 'b', 'e'].flatMap((id) => ['divided', 'card'].map((rail) => ({ id, rail })));
