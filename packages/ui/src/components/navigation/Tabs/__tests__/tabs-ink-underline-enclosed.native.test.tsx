/** The native `Tabs` (underline, enclosed) reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { tabsDraws } from './tabs-ink.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { Tabs } from '../Tabs.native';

readsEverywhere(nativeShell, tabsDraws(Tabs, ['underline', 'enclosed']));
