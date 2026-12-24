import { type AlertEdgeParts, describeAlertEdge } from './alert-edge-on-a-box.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Box } from '../../../layout/Box/Box.native';
import { Alert } from '../Alert.native';

describeAlertEdge('native', { Provider: UiProvider, Box, Alert, id: 'testID' } as unknown as AlertEdgeParts);
