/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { UiProvider } from '../provider/UiProvider.native';
import { createUiTheme } from '../tokens/theme';
import { MultiSelectDropdown } from '../components/layout/ContentToolbar/index.native';
import { opts } from './themes';
import { K } from './cases';
const O = [{ value: 'a', label: 'Caixa', count: 3 }, { value: 'b', label: 'Cozinha' }];
const D = ({ v, sel }) => { const [x, set] = React.useState(() => new Set(sel)); return <MultiSelectDropdown label="Papel" layout={v} options={O} selected={x} onToggle={(k, on) => set((n) => { const y = new Set(n); on ? y.add(k) : y.delete(k); return y; })} onClear={() => set(new Set())} allLabel="Todos" clearText="Limpar" clearLabel="Limpar papel" extraOptionsHeading="Mais" searchPlaceholder="Buscar" noResultsLabel="Nada" />; };
export default { title: 'review/msd', parameters: { layout: 'fullscreen' } };
export const msd = { name: 'msd', args: { t: 'def' }, render: (_, { globals, args }) => { const t = createUiTheme(opts(args.t, globals.theme === 'dark' ? 'dark' : 'light')); return <UiProvider theme={t}><div style={{ background: t.palette.background.default, minHeight: '100vh', padding: 20 }}>{['inline', 'stacked', 'pill'].flatMap((v) => [[], ['a']].map((s) => <K key={v + s} id={`MSD/${v}/${s.length ? 'on' : 'off'}`}><D v={v} sel={s} /></K>))}<i data-done /></div></UiProvider>; } };
