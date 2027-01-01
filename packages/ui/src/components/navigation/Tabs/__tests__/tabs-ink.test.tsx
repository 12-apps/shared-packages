/** The web `Tabs` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { tabsDraws } from './tabs-ink.cases';
import { readsEverywhere } from '../../../../test-utils/contrast-grid';
import { webShell } from '../../../../test-utils/contrast-shell';
import { Tabs } from '../Tabs';

readsEverywhere(webShell, tabsDraws(Tabs));
