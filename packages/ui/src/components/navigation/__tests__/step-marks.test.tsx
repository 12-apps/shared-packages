import { useTheme } from '@mui/material/styles/index.js';

import { marksShow } from './step-marks.cases';
import { webShell } from '../../../test-utils/__tests__/contrast-shell';

marksShow(webShell, useTheme);
