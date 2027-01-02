import * as React from 'react';
import { describe } from 'vitest';

import { disabledInkCases } from './Text.disabled-ink.cases';
import { Text } from '../Text.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';

describe('Text (native): ink="disabled" (FUT-9324)', () => {
  disabledInkCases((mode, disabled, children) => {
    const theme = createUiTheme({ mode });
    const palette = { ...theme.palette, text: { ...theme.palette.text, disabled } };
    return <UiProvider theme={{ ...theme, palette }}>{children}</UiProvider>;
  }, Text);
});
