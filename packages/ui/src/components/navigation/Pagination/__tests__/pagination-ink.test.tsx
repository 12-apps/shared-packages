/** The web `Pagination` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { paginationDraws } from './pagination-ink.cases';
import { readsEverywhere } from '../../../../test-utils/contrast-grid';
import { webShell } from '../../../../test-utils/contrast-shell';
import { Pagination } from '../Pagination';

readsEverywhere(webShell, paginationDraws(Pagination));
