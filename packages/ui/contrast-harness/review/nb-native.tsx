/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { View, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { K, Sec, noop } from './cases';
import { GROUPS, RAILS } from './nb-items';
import { StatusMark } from '../components/data-display/StatusMark/StatusMark.native';
import { SettingsLayout } from '../components/layout/SettingsLayout/SettingsLayout.native';
import { SonnerProvider, useSonner } from '../components/feedback/Sonner/Sonner.native';
import { Card } from '../components/layout/Card/Card';
const TONES = ['success', 'warning', 'error', 'info', 'neutral', 'inherit'];
const Raise = ({ k }) => { const api = useSonner(); React.useEffect(() => { (k === 'default' ? api.toast : api[k])('Salvo', { persistent: true, description: 'Tudo certo', action: { label: 'Desfazer', onClick: noop } }); }, [api, k]); return <Text>.</Text>; };
export const Nb = () => <>
  <Sec title="mark">{TONES.flatMap((t) => [<K key={t} id={`NB/mark/page/${t}`}><StatusMark tone={t} glyph="!" label="x" /></K>, <K key={t + 'c'} id={`NB/mark/card/${t}`}><Card variant="gradient"><StatusMark tone={t} glyph="!" label="x" /></Card></K>])}</Sec>
  <Sec title="toast">{['default', 'success', 'error', 'warning', 'info'].map((k) => <K key={k} id={`NB/toast/${k}`}><SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 0, left: 0 }}><View style={{ height: 220, width: 400 }}><SonnerProvider dismissLabel="Fechar aviso" hiddenCountLabel={(n) => `Mais ${n}`}><Raise k={k} /></SonnerProvider></View></SafeAreaInsetsContext.Provider></K>)}</Sec>
  <Sec title="rail">{RAILS.map(({ id, rail }) => <K key={id + rail} id={`NB/settings/${rail}/${id}`}><View style={{ width: 1200 }}><SettingsLayout title="Ajustes" railVariant={rail} railBreakpoint={1} groups={GROUPS} activeItemId={id} onSelectItem={noop} testIdPrefix={id + rail}><Text>Painel</Text></SettingsLayout></View></K>)}</Sec></>;
