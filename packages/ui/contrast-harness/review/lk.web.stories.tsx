/* eslint-disable */
// @ts-nocheck
import React from 'react';
import CssBaseline from '@mui/material/CssBaseline/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { muiThemeOptionsFrom } from '../provider/mui-bridge';
import { createUiTheme } from '../tokens/theme';
import { Button } from '../components/form/Button/Button';
import { Text } from '../components/typography/Text/Text';
import { Icon } from '../icons/Icon';
import { Card } from '../components/layout/Card/Card';
import { StatCard } from '../components/data-display/StatCard/StatCard';
import { TableFilter } from '../components/layout/TableFilter/TableFilter';
import { PT_BR_TABLE_FILTER_COPY as TC } from '../pt-BR';
import { opts } from './themes';
const B = () => <><Button variant="outline">outline</Button><Button variant="ghost">ghost</Button><Text>palavra</Text><Icon name="Settings" size="sm" /></>;
export default { title: 'review/lk', parameters: { layout: 'fullscreen' } };
export const lk = { name: 'lk', args: { t: 'def' }, render: (_, { globals, args }) => <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme(opts(args.t, globals.theme === 'dark' ? 'dark' : 'light'))))}><CssBaseline />
  <Card variant="gradient"><div data-case="stat"><StatCard label="Vendas" value={<B />} /></div>
  <div data-case="panel" style={{ height: 260, display: 'flex' }}><TableFilter open onOpenChange={() => 0} copy={TC}><TableFilter.Layout><TableFilter.Main><Text>lista</Text></TableFilter.Main><TableFilter.Panel onClearAll={() => 0}><B /></TableFilter.Panel></TableFilter.Layout></TableFilter></div></Card><i data-done /></ThemeProvider> };
