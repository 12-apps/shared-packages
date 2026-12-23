/* eslint-disable */
// @ts-nocheck
import React from 'react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { createTheme } from '@mui/material/styles';
import MuiAvatar from '@mui/material/Avatar';
import MuiChip from '@mui/material/Chip';
import { createUiTheme } from '../tokens/theme';
import { muiThemeOptionsFrom } from '../provider/mui-bridge';

import { opts } from './themes';
import { Chip } from '../components/data-display/Chip/Chip';
import { Avatar } from '../components/data-display/Avatar/Avatar';
import { Icon } from '../icons/Icon';
import { K } from './cases';
const COLORS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'];
const AV = { lib: () => <Avatar fallback="AB" size="xs" />, mui: () => <MuiAvatar>AB</MuiAvatar>, letter: () => <span>A</span>, icon: () => <Icon name="Settings" size="sm" /> };
export default { title: 'review/av', parameters: { layout: 'fullscreen' } };
export const av = { name: 'av', args: { t: 'def' }, render: (a, { globals }) => <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme(opts(a.t, globals.theme === 'dark' ? 'dark' : 'light'))))}><CssBaseline />
 {['lib', 'mui', 'letter', 'icon', 'src'].map((k) => <div key={k}>{['filled', 'soft', 'outlined'].map((v) => <div key={v} style={{ display: 'flex', gap: 6, padding: 3 }}>{COLORS.map((c) => { const X = AV[k]; return <K key={c} id={`ChipAv/${k}/${v}/${c}`}><Chip variant={v} color={c} label="Chip" {...(k === 'src' ? { avatarSrc: '/missing.png' } : { avatar: X() })} /></K>; })}</div>)}</div>)}<i data-done /></ThemeProvider> };
