import { useTheme } from '@mui/material/styles/index.js';

import { marksShow } from './step-marks.cases';
import { webShell } from '../../../test-utils/contrast-shell';

marksShow(webShell, useTheme);
