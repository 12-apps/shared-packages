import Star from '@mui/icons-material/Star';

import { describeMenubarOnASurface } from './on-a-surface.suite';
import { UiProvider } from '../../../../provider/UiProvider';
import { Box } from '../../../layout/Box';
import { Button } from '../../Button';
import { Menubar } from '../Menubar';

const fillsOf = (node: Element): string[] => getComputedStyle(node).backgroundImage.match(/rgba?\([^)]*\)|#[0-9a-f]+/gi) ?? [];

describeMenubarOnASurface('web', { Provider: UiProvider as never, Menubar: Menubar as never, Box: Box as never, Button: Button as never, fillsOf, icon: <Star /> });
