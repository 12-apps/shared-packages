import { __unsafe_useEmotionCache as useEmotionCache } from '@emotion/react';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import * as React from 'react';

import { describeQuietOnFill, type QuietParts } from './quiet-on-fill.suite';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import type { UiTheme } from '../../../../tokens/theme';
import { Chip } from '../../../data-display/Chip/Chip';
import { Button } from '../../../form/Button/Button';
import { Toggle } from '../../../form/Toggle/Toggle';
import { Box } from '../Box';

/** The styles go with each mount: jsdom reads every rule on the page at each reading, and left there they add up over the cases. */
const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => {
  const cache = useEmotionCache();
  React.useEffect(() => () => {
    if (!cache) return;
    cache.sheet.flush();
    cache.inserted = {};
  }, [cache]);
  return <ThemeProvider theme={React.useMemo(() => createTheme(muiThemeOptionsFrom(theme)), [theme])}>{children}</ThemeProvider>;
};

describeQuietOnFill('web', { id: 'dataTestId', Box, Button, Chip, Toggle, Provider } as unknown as QuietParts);
