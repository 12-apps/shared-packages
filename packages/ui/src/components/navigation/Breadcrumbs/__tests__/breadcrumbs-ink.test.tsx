/** The web `Breadcrumbs` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { breadcrumbsDraws } from './breadcrumbs-ink.cases';
import { readsEverywhere } from '../../../../test-utils/contrast-grid';
import { webShell } from '../../../../test-utils/contrast-shell';
import { Breadcrumbs } from '../Breadcrumbs';

readsEverywhere(webShell, breadcrumbsDraws(Breadcrumbs));
