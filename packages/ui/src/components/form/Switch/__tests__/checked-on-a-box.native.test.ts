import { describeCheckedOnABox } from './checked-on-a-box.suite';
import { groundTheme } from '../../../../tokens/surface-theme';
import { checkedPaint, switchPalette } from '../Switch.look.native';

describeCheckedOnABox('native', (page, role, fill) => {
  const theme = fill ? groundTheme(page, { fills: [fill] }) : page;
  return checkedPaint(theme, {}, switchPalette(theme, role));
});
