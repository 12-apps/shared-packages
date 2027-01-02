/** The native `Breadcrumbs` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { breadcrumbsDraws } from './breadcrumbs-ink.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { Breadcrumbs } from '../Breadcrumbs.native';

readsEverywhere(nativeShell, breadcrumbsDraws(Breadcrumbs));
