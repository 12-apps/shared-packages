/** The web `Tabs` (underline, enclosed) reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { tabsDraws } from './tabs-ink.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { Tabs } from '../Tabs';

readsEverywhere(webShell, tabsDraws(Tabs, ['underline', 'enclosed']));
