import { marksShow } from './step-marks.cases';
import { nativeShell } from '../../../test-utils/contrast-shell.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

marksShow(nativeShell, useUiTheme);
