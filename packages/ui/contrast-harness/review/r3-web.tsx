/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { K, Sec, noop } from './cases';
import { R3, ITEMS } from './r3-cases';
import { Icon } from '../icons/Icon';
import { SettingsLayout } from '../components/layout/SettingsLayout/SettingsLayout';
import { SettingsSectionChips } from '../components/layout/SettingsLayout/SettingsSectionChips';
import { CategorySelect } from '../components/form/CategorySelect/CategorySelect';
import { PT_BR_CATEGORY_SELECT_COPY } from '../pt-BR';
const I = ITEMS.map((i) => ({ ...i, icon: <Icon name="Settings" size="sm" /> }));
const G = [{ id: 'g', label: 'Conta', description: 'Da loja', items: I.slice(0, 3) }, { id: 'h', label: 'Outros', items: I.slice(3) }];
const SL = ({ start = 'a', ...p }) => { const [a, s] = React.useState(start); return <SettingsLayout {...p} title="Ajustes" groups={G} activeItemId={a} onSelectItem={s} testIdPrefix="sl"><div>Painel</div></SettingsLayout>; };
const O = [{ id: 'p', name: 'Pizzas', count: 9 }, { id: 'p1', name: 'Doces', parentId: 'p', count: 4 }, { id: 'p2', name: 'Salgadas', parentId: 'p', count: 5 }, { id: 'q', name: 'Bebidas', count: 3 }, { id: 'q1', name: 'Sucos', parentId: 'q', count: 2 }, { id: 'q2', name: 'Vinhos', parentId: 'q', count: 1 }];
export const R3Web = () => <><R3 Strip={SettingsSectionChips} />
  <Sec title="Category"><K id="Cat/multi"><CategorySelect copy={PT_BR_CATEGORY_SELECT_COPY} options={O} value={['p1', 'p2', 'q1']} onChange={noop} label="Categorias" showCounts dataTestId="cm" /></K>
    <K id="Cat/single"><CategorySelect copy={PT_BR_CATEGORY_SELECT_COPY} mode="single" options={O} value="q1" onChange={noop} label="Categoria" showCounts dataTestId="cs" /></K>
    <K id="Cat/empty"><CategorySelect copy={PT_BR_CATEGORY_SELECT_COPY} options={O} value={[]} onChange={noop} dataTestId="ce" /></K></Sec></>;
export const Layout = ({ v }) => <K id="SL"><div style={{ width: 'calc(100vw - 8px)' }}><SL railVariant={v === 'card' ? 'card' : 'divided'} navVariant={v === 'drill' ? 'drilldown' : 'switcher'} start={v === 'card' ? 'd' : 'a'} /></div></K>;
