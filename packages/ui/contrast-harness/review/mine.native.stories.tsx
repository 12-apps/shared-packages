/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { UiProvider } from '../provider/UiProvider.native';
import { createUiTheme } from '../tokens/theme';
import { Mine } from './mine-shared';
import { opts } from './themes';
export default { title: 'review/minenative', parameters: { layout: 'fullscreen' } };
export const mine = { name: 'mine', args: { t: 'def' }, render: (a, { globals }) => { const t = createUiTheme(opts(a.t, globals.theme === 'dark' ? 'dark' : 'light')); return <UiProvider theme={t}><div style={{ background: t.palette.background.default, minHeight: '100vh' }}><Mine /><i data-done /></div></UiProvider>; } };
import { Nb } from './nb-native';
export const nb = { name: 'nb', args: { t: 'def' }, render: (a, { globals }) => { const t = createUiTheme(opts(a.t, globals.theme === 'dark' ? 'dark' : 'light')); return <UiProvider theme={t}><div style={{ background: t.palette.background.default, minHeight: '100vh' }}><Nb /><i data-done /></div></UiProvider>; } };
import { Fl } from './mine-shared';
export const fl = { name: 'fl', args: { t: 'def' }, render: (a, { globals }) => { const t = createUiTheme(opts(a.t, globals.theme === 'dark' ? 'dark' : 'light')); return <UiProvider theme={t}><div style={{ background: t.palette.background.default, minHeight: '100vh' }}><Fl /><i data-done /></div></UiProvider>; } };
