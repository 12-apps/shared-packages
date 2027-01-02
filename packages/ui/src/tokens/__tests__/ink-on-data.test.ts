/** The ink on a colour the data brings, asked of MUI's theme (FUT-8239). */
import { createTheme } from '@mui/material/styles/index.js';

import { inkOnDataCases } from './ink-on-data.cases';

inkOnDataCases((contrast) => createTheme({ contrast }));
