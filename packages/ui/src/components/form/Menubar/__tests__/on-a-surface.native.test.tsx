import { describeMenubarOnASurface } from './on-a-surface.suite';
import { Icon } from '../../../../icons/Icon.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Box } from '../../../layout/Box/index.native';
import { Menubar } from '../index.native';

describeMenubarOnASurface('native', { Provider: UiProvider as never, Menubar: Menubar as never, Box: Box as never, icon: <Icon name="Save" /> });
