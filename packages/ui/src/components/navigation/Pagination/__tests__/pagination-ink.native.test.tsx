/** The native `Pagination` (default, rounded) reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { paginationDraws } from './pagination-ink.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { Pagination } from '../Pagination.native';

readsEverywhere(nativeShell, paginationDraws(Pagination, ['default', 'rounded']));
