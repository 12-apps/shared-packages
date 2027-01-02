import * as React from 'react';
import { describe } from 'vitest';

import { deepInkCases, deepTexts } from './Text.deep-ink.cases';
import { Text } from '../Text.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

describe('Text (native): ink="deep" (FUT-9324)', () => {
  deepInkCases(
    (mode, warning) => createUiTheme({ mode, palette: { warning } }),
    (theme, text) => <UiProvider theme={theme as UiTheme}>{deepTexts(text)}</UiProvider>,
    Text,
  );
});
