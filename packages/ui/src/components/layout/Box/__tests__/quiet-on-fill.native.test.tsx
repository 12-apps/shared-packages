import { describeQuietOnFill, type QuietParts } from './quiet-on-fill.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Chip } from '../../../data-display/Chip/Chip.native';
import { Button } from '../../../form/Button/Button.native';
import { Toggle } from '../../../form/Toggle/Toggle.native';
import { Box } from '../Box.native';

describeQuietOnFill('native', { id: 'testID', Box, Button, Chip, Toggle, Provider: UiProvider } as unknown as QuietParts);
