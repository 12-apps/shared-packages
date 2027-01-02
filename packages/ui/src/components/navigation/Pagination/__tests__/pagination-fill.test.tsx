/** The web `Pagination` fills the current page with the colour the caller picks (FUT-8234). */
import { fillFollowsColour } from './pagination-fill.cases';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { Pagination } from '../Pagination';

fillFollowsColour(webShell, Pagination);
