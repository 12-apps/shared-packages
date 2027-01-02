/** The ink on a colour the data brings, asked of `UiTheme` (FUT-8239). */
import { inkOnDataCases } from './ink-on-data.cases';
import { createUiTheme } from '../theme';

inkOnDataCases((contrast) => createUiTheme({ contrast }));
