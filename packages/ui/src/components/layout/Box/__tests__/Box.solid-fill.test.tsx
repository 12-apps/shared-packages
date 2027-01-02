import { clearStyles, FreshStyles } from './FreshStyles';
import { solidFillCases } from './Box.solid-fill.cases';
import { afterEach } from 'vitest';
import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { Text } from '../../../typography/Text/Text';
import { Box } from '../Box';

afterEach(clearStyles);

solidFillCases('web', (theme, role) => (
  <FreshStyles>
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
      <Box bg={role} bgStep="solid" dataTestId="box"><Text color={role} ink="onSolid" dataTestId="word">Overdue</Text></Box>
    </ThemeProvider>
  </FreshStyles>
));
