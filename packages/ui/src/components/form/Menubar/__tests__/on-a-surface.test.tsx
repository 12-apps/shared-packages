import Star from '@mui/icons-material/Star';

import { describeMenubarOnASurface } from './on-a-surface.suite';
import { UiProvider } from '../../../../provider/UiProvider';
import { Box } from '../../../layout/Box';
import { Menubar } from '../Menubar';

describeMenubarOnASurface('web', { Provider: UiProvider as never, Menubar: Menubar as never, Box: Box as never, icon: <Star /> });
