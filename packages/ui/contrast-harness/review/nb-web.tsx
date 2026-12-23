/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { K, Sec, noop } from './cases';
import { GROUPS, RAILS } from './nb-items';
import Box from '@mui/material/Box/index.js';
import { StatusMark } from '../components/data-display/StatusMark/StatusMark';
import { ScheduleGrid } from '../components/data-display/ScheduleGrid/ScheduleGrid';
import { SettingsLayout } from '../components/layout/SettingsLayout/SettingsLayout';
import { countBadgeSx } from '../components/feedback/SequenceResolver/SequenceResolver.styles';
import { Card } from '../components/layout/Card/Card';
const TONES = ['success', 'warning', 'error', 'info', 'neutral', 'inherit'];
const B = ['plan', 'late', 'away', 'uncovered', 'onduty'];
const SG = () => <div style={{ width: 900, maxWidth: '100%' }}><ScheduleGrid columns={B.map((label) => ({ label }))} groups={[{ title: 'Sala', rows: [{ id: 'a', label: 'Ana' }] }]} cell={(r, c) => { const n = typeof c === 'number' ? c : 0; return { blocks: [false, true].map((selected) => ({ id: B[n] + selected, label: '18:00', note: 'Falta', tone: B[n], selected, movable: true })) }; }} corner="Hoje" /></div>;
export const Nb = () => <>
  <Sec title="mark">{TONES.flatMap((t) => [<K key={t} id={`NB/mark/page/${t}`}><StatusMark tone={t} glyph="!" label="x" /></K>, <K key={t + 'c'} id={`NB/mark/card/${t}`}><Card variant="gradient"><StatusMark tone={t} glyph="!" label="x" /></Card></K>])}</Sec>
  <Sec title="seq"><K id="NB/seq"><Box component="span" sx={countBadgeSx}>3</Box></K></Sec>
  <Sec title="grid"><K id="NB/grid"><SG /></K></Sec>
  <Sec title="rail">{RAILS.map(({ id, rail }) => <K key={id + rail} id={`NB/settings/${rail}/${id}`}><div style={{ width: 1240 }}><SettingsLayout title="Ajustes" railVariant={rail} groups={GROUPS} activeItemId={id} onSelectItem={noop} testIdPrefix={id + rail}><div>Painel</div></SettingsLayout></div></K>)}</Sec></>;
