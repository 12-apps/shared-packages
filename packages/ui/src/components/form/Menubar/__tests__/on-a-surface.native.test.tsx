import { describeMenubarOnASurface } from './on-a-surface.suite';
import { Icon } from '../../../../icons/Icon.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Box } from '../../../layout/Box/index.native';
import { Button } from '../../Button/index.native';
import { Menubar } from '../index.native';

/** React Native has no gradient: `node`, or the bar around it, paints the first stop. */
const fillsOf = (node: Element): string[] => {
  const { backgroundColor } = getComputedStyle(node);
  return backgroundColor === 'rgba(0, 0, 0, 0)' && node.parentElement ? fillsOf(node.parentElement) : [backgroundColor];
};

describeMenubarOnASurface('native', { Provider: UiProvider as never, Menubar: Menubar as never, Box: Box as never, Button: Button as never, fillsOf, icon: <Icon name="Save" /> });
