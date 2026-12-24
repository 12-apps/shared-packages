import { describeCheckedOnABox } from './checked-on-a-box.suite';
import { createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { themeOnFill } from '../../../../provider/PageTheme';
import { checkedPaint, type SwitchFlags } from '../Switch.styles';

const FLAGS = { gradient: false } as SwitchFlags;

describeCheckedOnABox('web', (ui, role, fill) => {
  const page = createTheme(muiThemeOptionsFrom(ui));
  const theme = fill ? themeOnFill(page, { fills: [fill] }) : page;
  return checkedPaint(theme, FLAGS, theme.palette[role === 'danger' ? 'error' : role]);
});
