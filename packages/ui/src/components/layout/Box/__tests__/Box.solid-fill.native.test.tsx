import { solidFillCases } from './Box.solid-fill.cases';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Text } from '../../../typography/Text/Text.native';
import { Box } from '../Box.native';

solidFillCases('native', (theme, role) => (
  <UiProvider theme={theme}>
    <Box bg={role} bgStep="solid" testID="box"><Text color={role} ink="onSolid" testID="word">Overdue</Text></Box>
  </UiProvider>
));
