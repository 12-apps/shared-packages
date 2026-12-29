import Paper from '@mui/material/Paper/index.js';

import { asPage } from './as-page';

/** MUI's `Paper` with the page's inks on it: the list a field opens is the page's paper, not the filled `Box` the field stands in. */
export const PagePaper = asPage(Paper);
