/** The web `Breadcrumbs` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { breadcrumbsDraws } from './breadcrumbs-ink.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { Breadcrumbs } from '../Breadcrumbs';

readsEverywhere(webShell, breadcrumbsDraws(Breadcrumbs));
