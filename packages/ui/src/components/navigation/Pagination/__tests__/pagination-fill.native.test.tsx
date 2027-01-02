/** The native `Pagination` fills the current page with the colour the caller picks (FUT-8234). */
import { fillFollowsColour } from './pagination-fill.cases';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { Pagination } from '../Pagination.native';

fillFollowsColour(nativeShell, Pagination);
